package com.campusoverflow.discovery.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.campusoverflow.discovery.domain.notification.Notification;
import com.campusoverflow.discovery.domain.notification.NotificationRepository;
import com.campusoverflow.discovery.domain.notification.NotificationType;
import com.campusoverflow.identity.api.CourseSummary;
import com.campusoverflow.identity.api.IdentityApi;
import com.campusoverflow.identity.api.UserSummary;
import com.campusoverflow.qa.api.QaQueryApi;
import com.campusoverflow.qa.api.QuestionRef;
import com.campusoverflow.qa.api.event.AnswerAcceptedEvent;
import com.campusoverflow.qa.api.event.CommentPostedEvent;
import com.campusoverflow.qa.api.event.ContentDeletedEvent;
import com.campusoverflow.shared.page.PageRequest;
import com.campusoverflow.shared.page.PageResult;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class NotificationProjectorTest {

    private static final Instant NOW = Instant.parse("2026-12-01T08:00:00Z");

    // ====== 来自你分支（Lab 6）的 Mockito 相关变量 ======
    @Mock
    private NotificationRepository mockNotifications;

    @Mock
    private IdentityApi mockIdentity;

    @Mock
    private QaQueryApi mockQa;

    @InjectMocks
    private NotificationProjector mockProjector;

    // ====== 来自 main 分支（Lab 7）的 Fake 相关变量 ======
    private FakeNotifications fakeNotifications;
    private NotificationProjector fakeProjector;

    @BeforeEach
    void setUp() {
        // 初始化 main 分支的 Fake 对象
        fakeNotifications = new FakeNotifications();
        QaQueryApi qa = questionId -> Optional.empty();
        fakeProjector = new NotificationProjector(fakeNotifications, new SilentIdentity(), qa);
    }

    // =======================================================
    // == 以下是你写的 Mockito 测试方法（验证通知和@提及） ==
    // =======================================================

    @Test
    void shouldSaveNotificationWhenAnswerAccepted() {
        AnswerAcceptedEvent event = mock(AnswerAcceptedEvent.class);
        when(event.answerAuthorId()).thenReturn(100L);
        when(event.questionTitle()).thenReturn("如何学Java");
        when(event.questionId()).thenReturn(1L);
        when(event.eventId()).thenReturn("event-accept-1");
        when(event.occurredAt()).thenReturn(Instant.now());

        when(mockNotifications.exists("event-accept-1", 100L)).thenReturn(false);

        mockProjector.on(event);

        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(mockNotifications, times(1)).save(captor.capture());

        Notification saved = captor.getValue();
        assertEquals(100L, saved.recipientId());
        assertEquals(NotificationType.ANSWER_ACCEPTED, saved.type());
        assertEquals("你的回答被采纳为最佳答案：如何学Java", saved.title());
    }

    @Test
    void shouldNotSaveWhenNotificationAlreadyExists() {
        AnswerAcceptedEvent event = mock(AnswerAcceptedEvent.class);
        when(event.answerAuthorId()).thenReturn(100L);
        when(event.eventId()).thenReturn("event-accept-1");

        when(mockNotifications.exists("event-accept-1", 100L)).thenReturn(true);

        mockProjector.on(event);

        verify(mockNotifications, never()).save(any());
    }

    @Test
    void shouldSaveMentionNotificationWhenCommentPosted() {
        CommentPostedEvent event = mock(CommentPostedEvent.class);
        when(event.body()).thenReturn("你好 @张三，看看这个");
        when(event.authorId()).thenReturn(200L);
        when(event.eventId()).thenReturn("event-comment-1");
        when(event.questionId()).thenReturn(2L);

        UserSummary userSummary = mock(UserSummary.class);
        when(userSummary.id()).thenReturn(300L);
        when(mockIdentity.findByDisplayName("张三")).thenReturn(Optional.of(userSummary));

        QuestionRef qRef = mock(QuestionRef.class);
        when(qRef.title()).thenReturn("关于数据库的问题");
        when(mockQa.findQuestion(2L)).thenReturn(Optional.of(qRef));

        when(mockNotifications.exists("event-comment-1", 300L)).thenReturn(false);

        mockProjector.on(event);

        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(mockNotifications, times(1)).save(captor.capture());

        Notification saved = captor.getValue();
        assertEquals(300L, saved.recipientId());
        assertEquals(NotificationType.MENTIONED, saved.type());
    }

    // =======================================================
    // == 以下是 main 分支的测试方法（验证内容删除失效） ==
    // =======================================================

    private Notification seed(long recipientId, long questionId, String eventId) {
        Notification n = Notification.create(recipientId, NotificationType.ANSWER_RECEIVED,
                "「小明」回答了你的问题：红黑树旋转",
                "/questions/" + questionId, eventId, NOW);
        fakeNotifications.save(n);
        return n;
    }

    @Test
    @DisplayName("问题被删除：其名下通知标记失效且清空链接")
    void deletingQuestionInvalidatesItsNotifications() {
        Notification n = seed(7, 101, "evt-1");

        fakeProjector.on(new ContentDeletedEvent("evt-del", NOW, "QUESTION", 101, 101));

        Notification stored = fakeNotifications.byId(n.id());
        assertThat(stored.invalidated()).isTrue();
        assertThat(stored.link()).isNull();
        assertThat(stored.title()).startsWith(Notification.DELETED_MARKER);
        assertThat(stored.title()).contains("红黑树旋转");
        assertThat(stored.read()).isFalse();
    }

    @Test
    @DisplayName("删除一个问题不影响另一个问题的通知（避免前缀误命中）")
    void deletingQuestionLeavesOtherQuestionsUntouched() {
        Notification target = seed(7, 101, "evt-1");
        Notification other = seed(7, 1012, "evt-2");

        fakeProjector.on(new ContentDeletedEvent("evt-del", NOW, "QUESTION", 101, 101));

        assertThat(fakeNotifications.byId(target.id()).invalidated()).isTrue();
        assertThat(fakeNotifications.byId(other.id()).invalidated()).isFalse();
        assertThat(fakeNotifications.byId(other.id()).link()).isEqualTo("/questions/1012");
    }

    @Test
    @DisplayName("删除的是回答：问题链接保留，通知不失效")
    void deletingAnswerKeepsQuestionLink() {
        Notification n = seed(7, 101, "evt-1");

        fakeProjector.on(new ContentDeletedEvent("evt-del", NOW, "ANSWER", 2001, 101));

        assertThat(fakeNotifications.byId(n.id()).invalidated()).isFalse();
        assertThat(fakeNotifications.byId(n.id()).link()).isEqualTo("/questions/101");
    }

    @Test
    @DisplayName("重复投递删除事件：失效幂等，标记不重复叠加")
    void invalidateIsIdempotent() {
        Notification n = seed(7, 101, "evt-1");
        ContentDeletedEvent e = new ContentDeletedEvent("evt-del", NOW, "QUESTION", 101, 101);

        fakeProjector.on(e);
        fakeProjector.on(e);

        String title = fakeNotifications.byId(n.id()).title();
        assertThat(title).startsWith(Notification.DELETED_MARKER);
        assertThat(title).doesNotContain(Notification.DELETED_MARKER + Notification.DELETED_MARKER);
    }

    // =======================================================
    // == 以下是 main 分支带的内部辅助类 =====================
    // =======================================================

    private static final class FakeNotifications implements NotificationRepository {

        private final List<Notification> items = new ArrayList<>();
        private long seq = 0;

        @Override
        public boolean exists(String sourceEventId, long recipientId) {
            return items.stream()
                    .anyMatch(n -> n.sourceEventId().equals(sourceEventId) && n.recipientId() == recipientId);
        }

        @Override
        public Notification save(Notification notification) {
            if (notification.id() == null) {
                notification.assignId(++seq);
                items.add(notification);
            } else {
                items.replaceAll(n -> n.id().equals(notification.id()) ? notification : n);
            }
            return notification;
        }

        @Override
        public Optional<Notification> findById(long id) {
            return items.stream().filter(n -> n.id() == id).findFirst();
        }

        @Override
        public PageResult<Notification> findByRecipient(long recipientId, PageRequest page) {
            List<Notification> own = items.stream().filter(n -> n.recipientId() == recipientId).toList();
            return new PageResult<>(own, own.size(), page.page(), page.size());
        }

        @Override
        public long countUnread(long recipientId) {
            return items.stream().filter(n -> n.recipientId() == recipientId && !n.read()).count();
        }

        @Override
        public int markAllRead(long recipientId) {
            int changed = 0;
            for (Notification n : items) {
                if (n.recipientId() == recipientId && !n.read()) {
                    n.markRead(recipientId);
                    changed++;
                }
            }
            return changed;
        }

        @Override
        public List<Notification> findReferencingQuestion(long questionId) {
            String exact = "/questions/" + questionId;
            return items.stream()
                    .filter(n -> n.link() != null
                            && (n.link().equals(exact)
                            || n.link().startsWith(exact + "#")
                            || n.link().startsWith(exact + "?")))
                    .toList();
        }

        Notification byId(long id) {
            return findById(id).orElseThrow();
        }
    }

    private static final class SilentIdentity implements IdentityApi {
        @Override
        public Optional<UserSummary> findUser(long userId) {
            return Optional.empty();
        }

        @Override
        public Map<Long, UserSummary> findUsers(Collection<Long> userIds) {
            return Map.of();
        }

        @Override
        public Optional<UserSummary> findByDisplayName(String displayName) {
            return Optional.empty();
        }

        @Override
        public Optional<CourseSummary> findCourse(long courseId) {
            return Optional.empty();
        }

        @Override
        public boolean canManageCourse(long userId, Long courseId) {
            return false;
        }
    }
}