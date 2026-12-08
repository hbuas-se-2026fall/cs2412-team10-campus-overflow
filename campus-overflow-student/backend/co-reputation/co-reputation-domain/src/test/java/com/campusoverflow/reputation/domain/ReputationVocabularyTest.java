package com.campusoverflow.reputation.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 声誉域词汇表与规则函数：枚举文案、投票原因判定、徽章阈值、账本流水工厂与入参校验。
 */
class ReputationVocabularyTest {

    private static final Instant NOW = Instant.parse("2026-12-03T04:00:00Z");

    @Test
    @DisplayName("每个记账原因都有中文说明，且只有两种投票原因被标记为投票")
    void reasonLabelsAndVoteClassification() {
        for (ReputationReason reason : ReputationReason.values()) {
            assertThat(reason.label()).isNotBlank();
        }
        assertThat(ReputationReason.ANSWER_ACCEPTED.label()).isEqualTo("回答被采纳");
        assertThat(ReputationReason.BOUNTY_AWARDED.label()).isEqualTo("赢得悬赏");
        assertThat(ReputationReason.QUESTION_VOTE.isVote()).isTrue();
        assertThat(ReputationReason.ANSWER_VOTE.isVote()).isTrue();
        assertThat(ReputationReason.ANSWER_ACCEPTED.isVote()).isFalse();
        assertThat(ReputationReason.BOUNTY_AWARDED.isVote()).isFalse();
    }

    @Test
    @DisplayName("每个徽章都有展示名与获取条件说明")
    void badgeTypesCarryDisplayNameAndDescription() {
        for (BadgeType type : BadgeType.values()) {
            assertThat(type.displayName()).isNotBlank();
            assertThat(type.description()).isNotBlank();
        }
        assertThat(BadgeType.FIRST_ACCEPTED.displayName()).isEqualTo("初露锋芒");
    }

    @Test
    @DisplayName("采纳数阈值决定授予的徽章集合")
    void acceptedCountThresholds() {
        assertThat(BadgePolicy.forAcceptedCount(0)).isEmpty();
        assertThat(BadgePolicy.forAcceptedCount(1)).containsExactly(BadgeType.FIRST_ACCEPTED);
        assertThat(BadgePolicy.forAcceptedCount(9)).containsExactly(BadgeType.FIRST_ACCEPTED);
        assertThat(BadgePolicy.forAcceptedCount(10))
                .containsExactlyInAnyOrder(BadgeType.FIRST_ACCEPTED, BadgeType.HELPER_10);
    }

    @Test
    @DisplayName("声誉阈值决定授予的徽章集合")
    void reputationThresholds() {
        assertThat(BadgePolicy.forReputation(99)).isEmpty();
        assertThat(BadgePolicy.forReputation(100)).containsExactly(BadgeType.REPUTATION_100);
        assertThat(BadgePolicy.forReputation(999)).containsExactly(BadgeType.REPUTATION_100);
        assertThat(BadgePolicy.forReputation(1000))
                .containsExactlyInAnyOrder(BadgeType.REPUTATION_100, BadgeType.REPUTATION_1000);
    }

    @Test
    @DisplayName("账本流水工厂生成的记录无 ID，字段与入参一致")
    void ledgerEntryFactoryBuildsPendingRow() {
        LedgerEntry entry = LedgerEntry.of(12L, "evt-1", ReputationReason.ANSWER_ACCEPTED, 15, "answer", 501L, NOW);

        assertThat(entry.id()).isNull();
        assertThat(entry.userId()).isEqualTo(12L);
        assertThat(entry.eventId()).isEqualTo("evt-1");
        assertThat(entry.reason()).isEqualTo(ReputationReason.ANSWER_ACCEPTED);
        assertThat(entry.delta()).isEqualTo(15);
        assertThat(entry.refType()).isEqualTo("answer");
        assertThat(entry.refId()).isEqualTo(501L);
        assertThat(entry.createdAt()).isEqualTo(NOW);
    }

    @Test
    @DisplayName("缺少事件 ID 或记账原因时流水构造失败")
    void ledgerEntryGuardsMandatoryFields() {
        assertThatThrownBy(() -> new LedgerEntry(1L, 12L, null, ReputationReason.ANSWER_VOTE, 1, "answer", 1L, NOW))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> new LedgerEntry(1L, 12L, "evt-1", null, 1, "answer", 1L, NOW))
                .isInstanceOf(NullPointerException.class);
    }

    @Test
    @DisplayName("徽章授予记录按值比较")
    void badgeAwardIsValueObject() {
        BadgeAward award = new BadgeAward(12L, BadgeType.FIRST_ACCEPTED, NOW);

        assertThat(award.userId()).isEqualTo(12L);
        assertThat(award.type()).isEqualTo(BadgeType.FIRST_ACCEPTED);
        assertThat(award.awardedAt()).isEqualTo(NOW);
        assertThat(award).isEqualTo(new BadgeAward(12L, BadgeType.FIRST_ACCEPTED, NOW));
    }
}
