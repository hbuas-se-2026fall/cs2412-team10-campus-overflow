package com.campusoverflow.discovery.domain.notification;

import com.campusoverflow.shared.domain.BusinessRuleException;
import com.campusoverflow.shared.domain.ForbiddenException;
import java.time.Instant;
import java.util.Objects;

/** 站内通知。(sourceEventId, recipientId) 唯一，事件重复投递不会产生重复通知。 */
public class Notification {

    /** 与 dis_notification.title / link 列长度保持一致，超长内容在聚合内截断，避免落库失败。 */
    private static final int TITLE_MAX_LENGTH = 200;
    private static final int LINK_MAX_LENGTH = 200;

    /** 关联内容被删除后加在标题前的标记，便于用户在通知列表里直接看出该条已失效。 */
    public static final String DELETED_MARKER = "[内容已删除] ";

    private Long id;
    private final long recipientId;
    private final NotificationType type;
    private String title;
    private String link;
    private final String sourceEventId;
    private boolean read;
    private boolean invalidated;
    private final Instant createdAt;

    private Notification(Long id, long recipientId, NotificationType type, String title, String link,
                         String sourceEventId, boolean read, boolean invalidated, Instant createdAt) {
        this.id = id;
        this.recipientId = recipientId;
        this.type = Objects.requireNonNull(type);
        this.title = title;
        this.link = link;
        this.sourceEventId = Objects.requireNonNull(sourceEventId);
        this.read = read;
        this.invalidated = invalidated;
        this.createdAt = createdAt;
    }

    public static Notification create(long recipientId, NotificationType type, String title, String link,
                                      String sourceEventId, Instant now) {
        Objects.requireNonNull(now, "now");
        if (title == null || title.isBlank()) {
            throw new BusinessRuleException("DIS-1003", "通知标题不能为空");
        }
        return new Notification(null, recipientId, type, truncate(title, TITLE_MAX_LENGTH),
                truncate(link, LINK_MAX_LENGTH), sourceEventId, false, false, now);
    }

    public static Notification reconstitute(Long id, long recipientId, NotificationType type, String title,
                                            String link, String sourceEventId, boolean read, boolean invalidated,
                                            Instant createdAt) {
        return new Notification(id, recipientId, type, title, link, sourceEventId, read, invalidated, createdAt);
    }

    /** 已读状态只能由接收人本人推进，且不可逆（重复标记为已读是幂等的）。 */
    public void markRead(long actorId) {
        if (actorId != recipientId) {
            throw new ForbiddenException("DIS-3001", "只能操作自己的通知");
        }
        this.read = true;
    }

    /**
     * 关联内容（问题）被删除后使通知失效：清空跳转链接，避免点进已删除内容报 QA-1000；
     * 标题加删除标记，保留事件痕迹供用户回溯。重复失效是幂等的。
     */
    public void invalidate() {
        if (invalidated) {
            return;
        }
        this.invalidated = true;
        this.link = null;
        this.title = truncate(DELETED_MARKER + (title == null ? "" : title), TITLE_MAX_LENGTH);
    }

    public void assignId(long id) {
        this.id = id;
    }

    public Long id() { return id; }
    public long recipientId() { return recipientId; }
    public NotificationType type() { return type; }
    public String title() { return title; }
    public String link() { return link; }
    public String sourceEventId() { return sourceEventId; }
    public boolean read() { return read; }
    public boolean invalidated() { return invalidated; }
    public Instant createdAt() { return createdAt; }

    private static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max);
    }
}
