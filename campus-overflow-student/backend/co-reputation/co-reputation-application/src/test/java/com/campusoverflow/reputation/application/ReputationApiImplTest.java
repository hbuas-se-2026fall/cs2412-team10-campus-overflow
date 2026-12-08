package com.campusoverflow.reputation.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.campusoverflow.reputation.api.ReputationSummary;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryAccounts;
import com.campusoverflow.reputation.domain.ReputationAccount;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 模块对外 API：单用户摘要与批量声誉查询，账户不存在时以 0 兜底而不是报错。
 */
class ReputationApiImplTest {

    private final InMemoryAccounts accounts = new InMemoryAccounts();
    private ReputationApiImpl api;

    @BeforeEach
    void setUp() {
        api = new ReputationApiImpl(accounts);
        accounts.add(ReputationAccount.reconstitute(1L, 240, 100, 0, 3L));
        accounts.add(ReputationAccount.reconstitute(2L, 15, 0, 10, 1L));
    }

    @Test
    @DisplayName("查询已存在账户返回其声誉值")
    void summaryReturnsStoredReputation() {
        ReputationSummary summary = api.summary(1L);

        assertThat(summary.userId()).isEqualTo(1L);
        assertThat(summary.reputation()).isEqualTo(240);
    }

    @Test
    @DisplayName("查询未知账户返回 0 而不抛异常")
    void summaryOfUnknownUserIsZero() {
        ReputationSummary summary = api.summary(99L);

        assertThat(summary.userId()).isEqualTo(99L);
        assertThat(summary.reputation()).isZero();
        assertThat(accounts.findByUserId(99L)).isEmpty();
    }

    @Test
    @DisplayName("批量查询返回全部请求用户，缺失账户补 0")
    void reputationsFillMissingUsersWithZero() {
        Map<Long, Integer> result = api.reputations(List.of(1L, 2L, 3L));

        assertThat(result).containsEntry(1L, 240).containsEntry(2L, 15).containsEntry(3L, 0);
        assertThat(result).hasSize(3);
    }

    @Test
    @DisplayName("批量查询空集合返回空结果")
    void reputationsOfEmptyInputIsEmpty() {
        assertThat(api.reputations(List.of())).isEmpty();
    }
}
