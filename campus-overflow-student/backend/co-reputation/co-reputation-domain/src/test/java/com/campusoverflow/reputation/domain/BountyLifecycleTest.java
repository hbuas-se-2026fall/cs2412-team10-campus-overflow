package com.campusoverflow.reputation.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.campusoverflow.shared.domain.BusinessRuleException;
import com.campusoverflow.shared.domain.ConflictException;
import com.campusoverflow.shared.domain.ForbiddenException;
import com.campusoverflow.shared.security.Actor;
import com.campusoverflow.shared.security.Role;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 悬赏生命周期与边界校验：取值范围两端、角色与课程归属、终态不可再变、到期判定。
 */
class BountyLifecycleTest {

    private static final Instant NOW = Instant.parse("2026-12-03T03:00:00Z");
    private static final Actor TEACHER = new Actor(7L, "王老师", Role.TEACHER);

    @Test
    @DisplayName("积分与期限取边界值时仍可发起，到期时间按天数顺延")
    void openAcceptsBoundaryValues() {
        Bounty bounty = Bounty.open(301L, true, TEACHER, true, Bounty.MAX_POINTS, Bounty.MAX_DAYS, NOW);

        assertThat(bounty.status()).isEqualTo(BountyStatus.OPEN);
        assertThat(bounty.points()).isEqualTo(500);
        assertThat(bounty.questionId()).isEqualTo(301L);
        assertThat(bounty.sponsorId()).isEqualTo(7L);
        assertThat(bounty.createdAt()).isEqualTo(NOW);
        assertThat(bounty.expiresAt()).isEqualTo(NOW.plus(Duration.ofDays(14)));
        assertThat(bounty.id()).isNull();
        assertThat(bounty.winnerId()).isNull();
        assertThat(bounty.answerId()).isNull();
        assertThat(bounty.closedAt()).isNull();

        Bounty minimal = Bounty.open(302L, true, TEACHER, true, Bounty.MIN_POINTS, 1, NOW);
        assertThat(minimal.points()).isEqualTo(10);
        assertThat(minimal.expiresAt()).isEqualTo(NOW.plus(Duration.ofDays(1)));
    }

    @Test
    @DisplayName("积分低于下限或高于上限均被拒绝")
    void openRejectsPointsOutOfRange() {
        assertThatThrownBy(() -> Bounty.open(301L, true, TEACHER, true, 9, 7, NOW))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("悬赏积分须在 10–500 之间");
        assertThatThrownBy(() -> Bounty.open(301L, true, TEACHER, true, 501, 7, NOW))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("悬赏积分须在 10–500 之间");
    }

    @Test
    @DisplayName("期限为 0 天或超过 14 天均被拒绝")
    void openRejectsDaysOutOfRange() {
        assertThatThrownBy(() -> Bounty.open(301L, true, TEACHER, true, 50, 0, NOW))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("悬赏期限须在 1–14 天之间");
        assertThatThrownBy(() -> Bounty.open(301L, true, TEACHER, true, 50, 15, NOW))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("悬赏期限须在 1–14 天之间");
    }

    @Test
    @DisplayName("学生即使标记为课程管理者也无权发起悬赏")
    void openRejectsStudentRole() {
        Actor student = new Actor(9L, "小李", Role.STUDENT);

        assertThatThrownBy(() -> Bounty.open(301L, true, student, true, 50, 7, NOW))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("只有课程教师/助教/管理员可以发起悬赏");
    }

    @Test
    @DisplayName("教师但不是该课程管理者时无权发起悬赏")
    void openRejectsTeacherOfOtherCourse() {
        assertThatThrownBy(() -> Bounty.open(301L, true, TEACHER, false, 50, 7, NOW))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("只有课程教师/助教/管理员可以发起悬赏");
    }

    @Test
    @DisplayName("从存储重建时保留全部字段，包含已结算信息")
    void reconstituteKeepsAllFields() {
        Instant closed = NOW.plus(Duration.ofHours(2));
        Bounty bounty = Bounty.reconstitute(88L, 301L, 7L, 120, BountyStatus.AWARDED, NOW,
                NOW.plus(Duration.ofDays(3)), 42L, 501L, closed);

        assertThat(bounty.id()).isEqualTo(88L);
        assertThat(bounty.questionId()).isEqualTo(301L);
        assertThat(bounty.sponsorId()).isEqualTo(7L);
        assertThat(bounty.points()).isEqualTo(120);
        assertThat(bounty.status()).isEqualTo(BountyStatus.AWARDED);
        assertThat(bounty.createdAt()).isEqualTo(NOW);
        assertThat(bounty.expiresAt()).isEqualTo(NOW.plus(Duration.ofDays(3)));
        assertThat(bounty.winnerId()).isEqualTo(42L);
        assertThat(bounty.answerId()).isEqualTo(501L);
        assertThat(bounty.closedAt()).isEqualTo(closed);
        assertThat(bounty.isDue(NOW.plus(Duration.ofDays(30)))).isFalse();
    }

    @Test
    @DisplayName("结算后写入获奖者与采纳回答，且不可再次结算")
    void awardClosesBountyOnce() {
        Bounty bounty = Bounty.open(301L, true, TEACHER, true, 50, 7, NOW);
        bounty.assignId(11L);

        bounty.award(501L, 42L, NOW.plus(Duration.ofHours(1)));

        assertThat(bounty.status()).isEqualTo(BountyStatus.AWARDED);
        assertThat(bounty.winnerId()).isEqualTo(42L);
        assertThat(bounty.answerId()).isEqualTo(501L);
        assertThat(bounty.closedAt()).isEqualTo(NOW.plus(Duration.ofHours(1)));
        assertThatThrownBy(() -> bounty.award(502L, 43L, NOW.plus(Duration.ofHours(2))))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("悬赏已结束");
    }

    @Test
    @DisplayName("关闭后退款，状态置为 EXPIRED，重复关闭被拒绝")
    void closeExpiresBountyOnce() {
        Bounty bounty = Bounty.open(301L, true, TEACHER, true, 50, 7, NOW);

        bounty.close(NOW.plus(Duration.ofDays(7)));

        assertThat(bounty.status()).isEqualTo(BountyStatus.EXPIRED);
        assertThat(bounty.closedAt()).isEqualTo(NOW.plus(Duration.ofDays(7)));
        assertThatThrownBy(() -> bounty.close(NOW.plus(Duration.ofDays(8))))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("悬赏已结束");
    }

    @Test
    @DisplayName("只有未结算且已过到期时刻的悬赏才算到期")
    void dueOnlyWhenOpenAndPastExpiry() {
        Bounty bounty = Bounty.open(301L, true, TEACHER, true, 50, 1, NOW);

        assertThat(bounty.isDue(NOW.plus(Duration.ofHours(23)))).isFalse();
        assertThat(bounty.isDue(NOW.plus(Duration.ofDays(1)))).isTrue();
        assertThat(bounty.isDue(NOW.plus(Duration.ofDays(2)))).isTrue();

        bounty.close(NOW.plus(Duration.ofDays(1)));
        assertThat(bounty.isDue(NOW.plus(Duration.ofDays(2)))).isFalse();
    }

    @Test
    @DisplayName("ID 只允许分配一次")
    void assignIdOnlyOnce() {
        Bounty bounty = Bounty.open(301L, true, TEACHER, true, 50, 7, NOW);

        bounty.assignId(3L);
        assertThat(bounty.id()).isEqualTo(3L);

        assertThatThrownBy(() -> bounty.assignId(4L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ID 已分配");
    }
}
