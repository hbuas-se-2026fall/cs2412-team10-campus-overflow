package com.campusoverflow.discovery.application;

import com.campusoverflow.discovery.domain.notification.MentionParser;
import com.campusoverflow.discovery.domain.notification.Notification;
import com.campusoverflow.discovery.domain.notification.NotificationRepository;
import com.campusoverflow.discovery.domain.notification.NotificationType;
import com.campusoverflow.identity.api.IdentityApi;
import com.campusoverflow.identity.api.UserSummary;
import com.campusoverflow.qa.api.QaQueryApi;
import com.campusoverflow.qa.api.QuestionRef;
import com.campusoverflow.qa.api.event.AnswerAcceptedEvent;
import com.campusoverflow.qa.api.event.AnswerEndorsedEvent;
import com.campusoverflow.qa.api.event.AnswerSubmittedEvent;
import com.campusoverflow.qa.api.event.CommentPostedEvent;
import com.campusoverflow.qa.api.event.ContentDeletedEvent;
import com.campusoverflow.reputation.api.event.BadgeAwardedEvent;
import com.campusoverflow.reputation.api.event.BountyAwardedEvent;
import java.time.Instant;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** 通知中心：把上游事件转换为站内通知。幂等键 (sourceEventId, recipientId)。 */
@Component
public class NotificationProjector {

    private static final String QUESTION_LINK = "/questions/";
    /** 事件中内容类型标识：问题（与 co-qa 侧 TargetType.QUESTION 名称一致，本模块只依赖 qa-api，故用字面量）。 */
    private static final String TYPE_QUESTION = "QUESTION";
    private static final String USER_LINK = "/users/";
    private static final String UNKNOWN_USER = "某同学";

    private final NotificationRepository notifications;
    private final IdentityApi identity;
    private final QaQueryApi qa;

    public NotificationProjector(NotificationRepository notifications, IdentityApi identity, QaQueryApi qa) {
        this.notifications = notifications;
        this.identity = identity;
        this.qa = qa;
    }

    @EventListener
    @Transactional
    public void on(AnswerSubmittedEvent e) {
        notify(e.questionAuthorId(), NotificationType.ANSWER_RECEIVED,
                "「" + name(e.answerAuthorId()) + "」回答了你的问题：" + e.questionTitle(),
                QUESTION_LINK + e.questionId(), e.eventId(), e.occurredAt());
    }

    @EventListener
    @Transactional
    public void on(AnswerAcceptedEvent e) {
        notify(e.answerAuthorId(), NotificationType.ANSWER_ACCEPTED,
                "你的回答被采纳为最佳答案：" + e.questionTitle(),
                QUESTION_LINK + e.questionId(), e.eventId(), e.occurredAt());
    }

    @EventListener
    @Transactional
    public void on(AnswerEndorsedEvent e) {
        notify(e.answerAuthorId(), NotificationType.ANSWER_ENDORSED,
                "你的回答获得教师认证：" + e.questionTitle(),
                QUESTION_LINK + e.questionId(), e.eventId(), e.occurredAt());
    }

    @EventListener
    @Transactional
    public void on(CommentPostedEvent e) {
        for (String displayName : MentionParser.extract(e.body())) {
            identity.findByDisplayName(displayName)
                    .filter(mentioned -> mentioned.id() != e.authorId())
                    .ifPresent(mentioned -> notify(mentioned.id(), NotificationType.MENTIONED,
                            "「" + name(e.authorId()) + "」在《" + questionTitle(e.questionId()) + "》的评论中提到了你",
                            QUESTION_LINK + e.questionId(), e.eventId(), e.occurredAt()));
        }
    }

    @EventListener
    @Transactional
    public void on(BountyAwardedEvent e) {
        notify(e.winnerId(), NotificationType.BOUNTY_AWARDED,
                "你的回答获得悬赏 +" + e.points() + "：" + questionTitle(e.questionId()),
                QUESTION_LINK + e.questionId(), e.eventId(), e.occurredAt());
    }

    @EventListener
    @Transactional
    public void on(BadgeAwardedEvent e) {
        notify(e.userId(), NotificationType.BADGE_AWARDED,
                "获得新徽章：" + e.badgeName(),
                USER_LINK + e.userId(), e.eventId(), e.occurredAt());
    }

    /**
     * 问题被删除后，把它名下的通知全部置失效态：清空 link 并给标题加删除标记。
     * 回答被删除不影响问题链接（问题本身仍在），故只处理 QUESTION。
     * invalidate() 与 exists 检查均为幂等，重复投递不会产生额外副作用。
     */
    @EventListener
    @Transactional
    public void on(ContentDeletedEvent e) {
        if (!TYPE_QUESTION.equals(e.targetType())) {
            return;
        }
        for (Notification n : notifications.findReferencingQuestion(e.questionId())) {
            n.invalidate();
            notifications.save(n);
        }
    }

    /** 同一接收人对同一来源事件只生成一条通知，重复投递直接跳过。 */
    private void notify(long recipientId, NotificationType type, String title, String link, String eventId,
                        Instant at) {
        if (notifications.exists(eventId, recipientId)) {
            return;
        }
        notifications.save(Notification.create(recipientId, type, title, link, eventId,
                at != null ? at : Instant.now()));
    }

    private String name(long userId) {
        return identity.findUser(userId).map(UserSummary::displayName).orElse(UNKNOWN_USER);
    }

    private String questionTitle(long questionId) {
        return qa.findQuestion(questionId).map(QuestionRef::title).orElse("问题 #" + questionId);
    }
}
