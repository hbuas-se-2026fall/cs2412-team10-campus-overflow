package com.campusoverflow.discovery.application;

import com.campusoverflow.discovery.domain.notification.Notification;
import com.campusoverflow.discovery.domain.notification.NotificationRepository;
import com.campusoverflow.discovery.domain.notification.NotificationType;
import com.campusoverflow.qa.api.event.AnswerAcceptedEvent;
import com.campusoverflow.qa.api.event.CommentPostedEvent;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class NotificationProjectorTest {

    @Mock
    private NotificationRepository notifications;

    @Mock
    private com.campusoverflow.identity.api.IdentityApi identity;

    @Mock
    private com.campusoverflow.qa.api.QaQueryApi qa;

    @InjectMocks
    private NotificationProjector projector;

    @Test
    void shouldSaveNotificationWhenAnswerAccepted() {
        // 1. 准备 Mock 事件（不需要去查构造参数，直接 Mock）
        AnswerAcceptedEvent event = mock(AnswerAcceptedEvent.class);
        when(event.answerAuthorId()).thenReturn(100L);
        when(event.questionTitle()).thenReturn("如何学Java");
        when(event.questionId()).thenReturn(1L);
        when(event.eventId()).thenReturn("event-accept-1");
        when(event.occurredAt()).thenReturn(Instant.now());

        // 2. 模拟数据库里不存在该通知（允许插入）
        when(notifications.exists("event-accept-1", 100L)).thenReturn(false);

        // 3. 执行被测方法
        projector.on(event);

        // 4. 使用 ArgumentCaptor 捕获 save 进去的对象，验证内容
        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(notifications, times(1)).save(captor.capture());

        Notification saved = captor.getValue();
        assertEquals(100L, saved.recipientId());
        assertEquals(NotificationType.ANSWER_ACCEPTED, saved.type());
        assertEquals("你的回答被采纳为最佳答案：如何学Java", saved.title());
    }

    @Test
    void shouldNotSaveWhenNotificationAlreadyExists() {
        // 测试幂等：如果已经存在，直接 return，不 save
        AnswerAcceptedEvent event = mock(AnswerAcceptedEvent.class);
        when(event.answerAuthorId()).thenReturn(100L);
        when(event.eventId()).thenReturn("event-accept-1");

        // 模拟数据库已存在
        when(notifications.exists("event-accept-1", 100L)).thenReturn(true);

        projector.on(event);

        // 验证 save 没有被调用
        verify(notifications, never()).save(any());
    }

    @Test
    void shouldSaveMentionNotificationWhenCommentPosted() {
        // 测试评论中的 @提及
        CommentPostedEvent event = mock(CommentPostedEvent.class);
        when(event.body()).thenReturn("你好 @张三，看看这个");
        when(event.authorId()).thenReturn(200L);
        when(event.eventId()).thenReturn("event-comment-1");
        when(event.questionId()).thenReturn(2L);

        // 模拟解析出“张三”
        com.campusoverflow.identity.api.UserSummary userSummary = mock(com.campusoverflow.identity.api.UserSummary.class);
        when(userSummary.id()).thenReturn(300L);
        when(identity.findByDisplayName("张三")).thenReturn(java.util.Optional.of(userSummary));

        // 模拟问题标题
        com.campusoverflow.qa.api.QuestionRef qRef = mock(com.campusoverflow.qa.api.QuestionRef.class);
        when(qRef.title()).thenReturn("关于数据库的问题");
        when(qa.findQuestion(2L)).thenReturn(java.util.Optional.of(qRef));

        // 模拟没有重复
        when(notifications.exists("event-comment-1", 300L)).thenReturn(false);

        projector.on(event);

        // 验证是否保存了张三的通知
        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(notifications, times(1)).save(captor.capture());

        Notification saved = captor.getValue();
        assertEquals(300L, saved.recipientId()); // 接收人是张三的 ID
        assertEquals(NotificationType.MENTIONED, saved.type());
    }
}