package com.campusoverflow.qa.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.campusoverflow.shared.domain.BusinessRuleException;
import com.campusoverflow.shared.security.Actor;
import com.campusoverflow.shared.security.Role;
import java.time.Instant;
import org.junit.jupiter.api.Test;

/** 补充 Answer.edit / assignId / 取值器与 Comment.reconstitute / 取值器 的正向与边界覆盖。 */
class AnswerCommentEditTest {

    private static final Instant NOW = Instant.parse("2026-10-01T08:00:00Z");
    private static final Instant LATER = NOW.plusSeconds(3600);
    private static final Actor AUTHOR = new Actor(3, "回答者", Role.STUDENT);
    private static final Actor TEACHER = new Actor(9, "王老师", Role.TEACHER);

    @Test
    void authorCanEditOwnAnswerAndUpdatedAtAdvances() {
        Question q = QuestionTest.persistedQuestion();
        Answer a = QuestionTest.persistedAnswer(q, AUTHOR.userId(), 51);
        MarkdownBody revised = MarkdownBody.ofAnswer("补充：先看叔叔节点的颜色，再判断是否需要旋转。");

        a.edit(AUTHOR, false, revised, LATER);

        assertThat(a.body()).isEqualTo(revised);
        assertThat(a.updatedAt()).isEqualTo(LATER);
        assertThat(a.score()).isZero();
        assertThat(a.version()).isZero();
        assertThat(a.authorId()).isEqualTo(AUTHOR.userId());
        assertThat(a.questionId()).isEqualTo(q.id());
    }

    @Test
    void courseManagerCanEditAnswerOfOthers() {
        Question q = QuestionTest.persistedQuestion();
        Answer a = QuestionTest.persistedAnswer(q, AUTHOR.userId(), 52);
        MarkdownBody revised = MarkdownBody.ofAnswer("教师修订：这里应解释旋转后的高度变化。");

        a.edit(TEACHER, true, revised, LATER);

        assertThat(a.body()).isEqualTo(revised);
    }

    @Test
    void editingDeletedAnswerIsRejected() {
        Answer deleted = Answer.reconstitute(53L, 10L, AUTHOR.userId(),
                MarkdownBody.ofAnswer("已删除的回答内容占位文本。"), 0, null, NOW, NOW, NOW, 1);

        assertThatThrownBy(() -> deleted.edit(AUTHOR, false,
                MarkdownBody.ofAnswer("试图修改已删除的回答内容。"), LATER))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("已被删除");
        assertThat(deleted.isDeleted()).isTrue();
        assertThat(deleted.deletedAt()).isEqualTo(NOW);
        assertThat(deleted.createdAt()).isEqualTo(NOW);
    }

    @Test
    void assigningIdTwiceIsRejected() {
        Question q = QuestionTest.persistedQuestion();
        Answer a = QuestionTest.persistedAnswer(q, AUTHOR.userId(), 54);

        assertThatThrownBy(() -> a.assignId(999L)).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ID 已分配");
        assertThat(a.id()).isEqualTo(54L);
    }

    @Test
    void submittedAnswerIsNotEndorsedAndNotDeleted() {
        Question q = QuestionTest.persistedQuestion();
        Answer a = Answer.submit(q, AUTHOR.userId(),
                MarkdownBody.ofAnswer("新提交的回答，等待教师认证。"), NOW);

        assertThat(a.id()).isNull();
        assertThat(a.endorsedBy()).isNull();
        assertThat(a.deletedAt()).isNull();
        assertThat(a.isDeleted()).isFalse();
    }

    @Test
    void commentReconstituteExposesStoredFields() {
        Comment c = Comment.reconstitute(7L, TargetType.QUESTION, 10L, 10L, AUTHOR.userId(), null,
                "先确认父评论为空才是顶级评论。", NOW);

        assertThat(c.id()).isEqualTo(7L);
        assertThat(c.targetType()).isEqualTo(TargetType.QUESTION);
        assertThat(c.targetId()).isEqualTo(10L);
        assertThat(c.questionId()).isEqualTo(10L);
        assertThat(c.authorId()).isEqualTo(AUTHOR.userId());
        assertThat(c.parentId()).isNull();
        assertThat(c.body()).contains("顶级评论");
        assertThat(c.createdAt()).isEqualTo(NOW);
    }

    @Test
    void commentAssignIdTwiceIsRejected() {
        Comment c = Comment.reconstitute(8L, TargetType.ANSWER, 51L, 10L, AUTHOR.userId(), 7L,
                "对二级回复再回复应被拒绝。", NOW);

        assertThatThrownBy(() -> c.assignId(9L)).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ID 已分配");
        assertThat(c.parentId()).isEqualTo(7L);
    }
}
