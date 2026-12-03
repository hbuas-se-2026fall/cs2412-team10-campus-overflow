package com.campusoverflow.reputation.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.campusoverflow.shared.domain.BusinessRuleException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 声誉账户积分守恒：可用 + 冻结 = 初始积分，任何转出都以不足拒绝，非法参数一律报错。
 */
class ReputationAccountPointsTest {

    @Test
    @DisplayName("初始悬赏积分为负数时拒绝开户")
    void openRejectsNegativeInitialPoints() {
        assertThatThrownBy(() -> ReputationAccount.open(1L, -1))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("初始悬赏积分不能为负数");
    }

    @Test
    @DisplayName("开户后声誉为 0，可用积分等于初始积分，冻结为 0")
    void openStartsClean() {
        ReputationAccount account = ReputationAccount.open(1L, 120);

        assertThat(account.userId()).isEqualTo(1L);
        assertThat(account.reputation()).isZero();
        assertThat(account.availablePoints()).isEqualTo(120);
        assertThat(account.frozenPoints()).isZero();
        assertThat(account.version()).isZero();
    }

    @Test
    @DisplayName("从存储重建时保留声誉、可用、冻结与版本号")
    void reconstituteKeepsBalances() {
        ReputationAccount account = ReputationAccount.reconstitute(5L, 240, 60, 40, 17L);

        assertThat(account.userId()).isEqualTo(5L);
        assertThat(account.reputation()).isEqualTo(240);
        assertThat(account.availablePoints()).isEqualTo(60);
        assertThat(account.frozenPoints()).isEqualTo(40);
        assertThat(account.version()).isEqualTo(17L);
    }

    @Test
    @DisplayName("冻结把积分从可用转入冻结，总量不变")
    void freezeMovesPoints() {
        ReputationAccount account = ReputationAccount.open(1L, 100);

        account.freezePoints(30);

        assertThat(account.availablePoints()).isEqualTo(70);
        assertThat(account.frozenPoints()).isEqualTo(30);
    }

    @Test
    @DisplayName("冻结数量必须为正且不得超过可用积分")
    void freezeRejectsIllegalAmount() {
        ReputationAccount account = ReputationAccount.open(1L, 100);

        assertThatThrownBy(() -> account.freezePoints(0))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("积分必须为正数");
        assertThatThrownBy(() -> account.freezePoints(-5))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("积分必须为正数");
        assertThatThrownBy(() -> account.freezePoints(101))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("可用悬赏积分不足");
        assertThat(account.availablePoints()).isEqualTo(100);
        assertThat(account.frozenPoints()).isZero();
    }

    @Test
    @DisplayName("结算转出冻结积分，可用积分不变")
    void spendFrozenReducesFrozenOnly() {
        ReputationAccount account = ReputationAccount.open(1L, 100);
        account.freezePoints(60);

        account.spendFrozen(60);

        assertThat(account.frozenPoints()).isZero();
        assertThat(account.availablePoints()).isEqualTo(40);
    }

    @Test
    @DisplayName("转出金额超过冻结余额时拒绝，余额不变")
    void spendRejectsOverdraft() {
        ReputationAccount account = ReputationAccount.open(1L, 100);
        account.freezePoints(20);

        assertThatThrownBy(() -> account.spendFrozen(21))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("冻结悬赏积分不足");
        assertThatThrownBy(() -> account.spendFrozen(0))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("积分必须为正数");
        assertThat(account.frozenPoints()).isEqualTo(20);
    }

    @Test
    @DisplayName("到期退款把冻结积分退回可用")
    void refundReturnsPointsToAvailable() {
        ReputationAccount account = ReputationAccount.open(1L, 100);
        account.freezePoints(50);

        account.refundFrozen(50);

        assertThat(account.frozenPoints()).isZero();
        assertThat(account.availablePoints()).isEqualTo(100);
    }

    @Test
    @DisplayName("退款金额超过冻结余额时拒绝")
    void refundRejectsOverdraft() {
        ReputationAccount account = ReputationAccount.open(1L, 100);
        account.freezePoints(10);

        assertThatThrownBy(() -> account.refundFrozen(11))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("冻结悬赏积分不足");
        assertThat(account.frozenPoints()).isEqualTo(10);
    }

    @Test
    @DisplayName("声誉按增量累加，可正可负")
    void reputationAccumulates() {
        ReputationAccount account = ReputationAccount.open(1L, 0);

        account.applyReputation(15);
        account.applyReputation(-2);

        assertThat(account.reputation()).isEqualTo(13);
    }
}
