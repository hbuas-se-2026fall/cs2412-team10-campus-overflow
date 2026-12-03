package com.campusoverflow.discovery.infrastructure.notification;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationJpaRepository extends JpaRepository<NotificationJpaEntity, Long> {

    boolean existsBySourceEventIdAndRecipientId(String sourceEventId, long recipientId);

    Page<NotificationJpaEntity> findByRecipientIdOrderByIdDesc(long recipientId, Pageable pageable);

    long countByRecipientIdAndReadFalse(long recipientId);

    @Modifying
    @Query("update NotificationJpaEntity n set n.read = true where n.recipientId = :recipientId and n.read = false")
    int markAllRead(@Param("recipientId") long recipientId);

    /**
     * 链接精确等于该问题路径的通知，兼容带锚点或查询串的变体（如 /questions/12#answer-3）。
     * 不用前缀 like，避免 /questions/1 误命中 /questions/12。
     */
    @Query("select n from NotificationJpaEntity n "
            + "where n.link = :exact or n.link like concat(:exact, '#%') or n.link like concat(:exact, '?%')")
    List<NotificationJpaEntity> findReferencingLink(@Param("exact") String exact);
}
