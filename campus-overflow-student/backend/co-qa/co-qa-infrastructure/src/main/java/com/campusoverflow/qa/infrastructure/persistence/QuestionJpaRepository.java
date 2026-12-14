package com.campusoverflow.qa.infrastructure.persistence;

import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface QuestionJpaRepository extends JpaRepository<QuestionJpaEntity, Long> {

    /**
     * 必须连同 {@code tags} 一起抓取：{@link QuestionRepositoryAdapter#toDomain} 要读它来重建
     * {@code Tags} 值对象，而 {@code tags} 是 {@code @ElementCollection} 的懒加载集合。
     * 默认的 {@code findById} 只发一条 SELECT，一旦调用方不在事务/Open-Session 里
     * （例如仓储层集成测试、后台任务），就会抛
     * {@code LazyInitializationException: could not initialize proxy - no Session}。
     * 这是仓储契约的一部分，不要为了绕过异常去给调用方加 {@code @Transactional}。
     */
    @Override
    @EntityGraph(attributePaths = "tags")
    Optional<QuestionJpaEntity> findById(Long id);

    @Modifying
    @Query("update QuestionJpaEntity q set q.answerCount = q.answerCount + :delta where q.id = :id")
    int adjustAnswerCount(@Param("id") long id, @Param("delta") int delta);

    @Modifying
    @Query("update QuestionJpaEntity q set q.score = q.score + :delta where q.id = :id")
    int adjustScore(@Param("id") long id, @Param("delta") int delta);
}
