-- D-QA-08：问题被删除后通知需置失效态，新增标记列并补 link 索引供按问题反查。
ALTER TABLE dis_notification
    ADD COLUMN is_invalidated BOOLEAN NOT NULL DEFAULT FALSE AFTER is_read;

CREATE INDEX idx_notification_link ON dis_notification (link);
