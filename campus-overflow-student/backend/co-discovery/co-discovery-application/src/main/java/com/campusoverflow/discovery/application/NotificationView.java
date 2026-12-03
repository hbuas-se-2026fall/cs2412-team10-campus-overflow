package com.campusoverflow.discovery.application;

import java.time.Instant;

/** 通知视图。invalidated 为 true 表示关联问题已删除：title 带删除标记，link 为 null。 */
public record NotificationView(long id, String type, String title, String link, boolean read, boolean invalidated,
                               Instant createdAt) {
}
