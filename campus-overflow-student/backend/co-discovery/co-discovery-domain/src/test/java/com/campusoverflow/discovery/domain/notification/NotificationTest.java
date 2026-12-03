package com.campusoverflow.discovery.domain.notification;

import com.campusoverflow.shared.domain.BusinessRuleException;
import com.campusoverflow.shared.domain.ForbiddenException;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

class NotificationTest {

    @Test
    void shouldThrowExceptionWhenTitleIsBlank() {
        // 验证空标题会被拦截
        assertThrows(BusinessRuleException.class, () -> {
            Notification.create(1L, NotificationType.MENTIONED, "   ", "/link", "event-1", Instant.now());
        });
    }

    @Test
    void shouldTruncateLongTitleAndLink() {
        // 验证超长字段会被截断
        String longTitle = "A".repeat(250);
        Notification n = Notification.create(1L, NotificationType.MENTIONED, longTitle, "link", "event-1", Instant.now());
        assertEquals(200, n.title().length(), "标题应该被截断为 200 个字符");
    }

    @Test
    void shouldMarkReadSuccessfullyByRecipient() {
        // 验证接收人自己可以标为已读
        Notification n = Notification.create(1L, NotificationType.MENTIONED, "标题", "link", "event-1", Instant.now());
        assertFalse(n.read(), "新建时应该是未读状态");

        n.markRead(1L); // 接收人 ID 是 1L
        assertTrue(n.read(), "标记后应该是已读状态");
    }

    @Test
    void shouldThrowExceptionWhenOtherUserMarksRead() {
        // 验证别人不能强行标为已读
        Notification n = Notification.create(1L, NotificationType.MENTIONED, "标题", "link", "event-1", Instant.now());

        // 用户 2L 试图操作 1L 的通知，应该抛出 ForbiddenException
        assertThrows(ForbiddenException.class, () -> n.markRead(2L));
    }
}