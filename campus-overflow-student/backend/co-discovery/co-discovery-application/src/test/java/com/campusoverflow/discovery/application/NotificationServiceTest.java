package com.campusoverflow.discovery.application;

import com.campusoverflow.discovery.domain.notification.Notification;
import com.campusoverflow.discovery.domain.notification.NotificationRepository;
import com.campusoverflow.discovery.domain.notification.NotificationType;
import com.campusoverflow.shared.domain.NotFoundException;
import com.campusoverflow.shared.security.Actor;
import com.campusoverflow.shared.security.Role; // 新增导入
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class NotificationServiceTest {

    @Mock
    private NotificationRepository notifications;

    @InjectMocks
    private NotificationService notificationService;

    @BeforeEach
    void setUp() {
        MockitoAnnotations.openMocks(this);
    }

    @Test
    void shouldReturnUnreadCount() {
        // 将 "student" 替换为 Role 枚举
        Actor actor = new Actor(1L, "user", Role.STUDENT);
        when(notifications.countUnread(1L)).thenReturn(5L);

        long count = notificationService.unreadCount(actor);
        assertEquals(5L, count, "未读数应该正确返回");
    }

    @Test
    void shouldMarkReadSuccessfully() {
        // 将 "student" 替换为 Role 枚举
        Actor actor = new Actor(1L, "user", Role.STUDENT);
        Notification mockNotification = Notification.create(1L, NotificationType.MENTIONED, "test", "/link", "event-1", Instant.now());

        when(notifications.findById(100L)).thenReturn(Optional.of(mockNotification));

        notificationService.markRead(actor, 100L);

        assertTrue(mockNotification.read(), "通知状态应该变为已读");
        verify(notifications, times(1)).save(mockNotification);
    }

    @Test
    void shouldThrowExceptionWhenNotificationNotFound() {
        Actor actor = new Actor(1L, "user", Role.STUDENT);
        when(notifications.findById(999L)).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class, () -> {
            notificationService.markRead(actor, 999L);
        });
    }
}