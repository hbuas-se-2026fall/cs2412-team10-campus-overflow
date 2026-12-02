package com.campusoverflow.discovery.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.campusoverflow.discovery.domain.notification.Notification;
import com.campusoverflow.discovery.domain.notification.NotificationRepository;
import com.campusoverflow.discovery.domain.notification.NotificationType;
import com.campusoverflow.identity.api.CourseSummary;
import com.campusoverflow.identity.api.IdentityApi;
import com.campusoverflow.identity.api.UserSummary;
import com.campusoverflow.qa.api.QaQueryApi;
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

/** D-QA-08：问题删除后，其名下通知必须置失效态（清空链接 + 标题加删除标记）。 */
class NotificationProjectorTest {

    private static final Instant NOW = Instant.parse("2026-12-01T08:00:00Z");

    private FakeNotifications notifications;
    private NotificationProjector projector;

    @BeforeEach
    void setUp() {
        notifications = new FakeNotifications();
        QaQueryApi qa = questionId -> Optional.empty();
        projector = new NotificationProjector(notifications, new SilentIdentity(), qa);
    }

    private Notification seed(long recipientId, long questionId, String eventId) {
        Notification n = Notification.create(recipientId, NotificationType.ANSWER_RECEIVED,
                "「小明」回答了你的问题：红黑树旋转",
                "/questions/" + questionId, eventId, NOW);
        notifications.save(n);
        return n;
    }

    @Test
    @DisplayName("问题被删除：其名下通知标记失效且清空链接")
    void deletingQuestionInvalidatesItsNotifications() {
        Notification n = seed(7, 101, "evt-1");

        projector.on(new ContentDeletedEvent("evt-del", NOW, "QUESTION", 101, 101));

        Notification stored = notifications.byId(n.id());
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

        projector.on(new ContentDeletedEvent("evt-del", NOW, "QUESTION", 101, 101));

        assertThat(notifications.byId(target.id()).invalidated()).isTrue();
        assertThat(notifications.byId(other.id()).invalidated()).isFalse();
        assertThat(notifications.byId(other.id()).link()).isEqualTo("/questions/1012");
    }

    @Test
    @DisplayName("删除的是回答：问题链接保留，通知不失效")
    void deletingAnswerKeepsQuestionLink() {
        Notification n = seed(7, 101, "evt-1");

        projector.on(new ContentDeletedEvent("evt-del", NOW, "ANSWER", 2001, 101));

        assertThat(notifications.byId(n.id()).invalidated()).isFalse();
        assertThat(notifications.byId(n.id()).link()).isEqualTo("/questions/101");
    }

    @Test
    @DisplayName("重复投递删除事件：失效幂等，标记不重复叠加")
    void invalidateIsIdempotent() {
        Notification n = seed(7, 101, "evt-1");
        ContentDeletedEvent e = new ContentDeletedEvent("evt-del", NOW, "QUESTION", 101, 101);

        projector.on(e);
        projector.on(e);

        String title = notifications.byId(n.id()).title();
        assertThat(title).startsWith(Notification.DELETED_MARKER);
        assertThat(title).doesNotContain(Notification.DELETED_MARKER + Notification.DELETED_MARKER);
    }

    /** 与真实适配器同语义的内存实现：按问题路径精确匹配（含锚点/查询串变体）。 */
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

    /** 本用例不触发用户名查询，给出空实现即可。 */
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
