package com.campusoverflow.discovery.domain.notification;

import com.campusoverflow.shared.page.PageRequest;
import com.campusoverflow.shared.page.PageResult;
import java.util.List;
import java.util.Optional;

public interface NotificationRepository {
    boolean exists(String sourceEventId, long recipientId);

    Notification save(Notification notification);

    Optional<Notification> findById(long id);

    PageResult<Notification> findByRecipient(long recipientId, PageRequest page);

    long countUnread(long recipientId);

    int markAllRead(long recipientId);

    /** 引用指定问题的全部通知（用于问题删除后置失效态）。 */
    List<Notification> findReferencingQuestion(long questionId);
}
