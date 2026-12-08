package com.campusoverflow.reputation.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryAccounts;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryLedger;
import com.campusoverflow.reputation.domain.LedgerEntry;
import com.campusoverflow.reputation.domain.ReputationAccount;
import com.campusoverflow.reputation.domain.ReputationReason;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 对账测试（FF-8）：账户声誉必须等于其流水之和。一致时无输出，出现篡改或漏记时必须能定位到具体账户。
 */
class ReconciliationServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-03T02:00:00Z");

    private final InMemoryAccounts accounts = new InMemoryAccounts();
    private final InMemoryLedger ledger = new InMemoryLedger();
    private final ReconciliationService service = new ReconciliationService(accounts, ledger);

    @Test
    @DisplayName("账户声誉与流水之和一致时返回空结果")
    void consistentLedgerReportsNothing() {
        ReputationAccount account = ReputationAccount.open(1L, 0);
        account.applyReputation(15);
        accounts.add(account);
        ledger.append(entry(1L, "evt-1", ReputationReason.ANSWER_ACCEPTED, 15));

        assertThat(service.reconcile()).isEmpty();
    }

    @Test
    @DisplayName("账户声誉被直接改写时能定位到该账户及两侧数值")
    void tamperedAccountIsReported() {
        ReputationAccount account = ReputationAccount.open(1L, 0);
        account.applyReputation(90);
        accounts.add(account);
        ledger.append(entry(1L, "evt-1", ReputationReason.ANSWER_ACCEPTED, 15));

        List<ReconciliationService.Mismatch> mismatches = service.reconcile();

        assertThat(mismatches).hasSize(1);
        assertThat(mismatches.get(0).userId()).isEqualTo(1L);
        assertThat(mismatches.get(0).accountReputation()).isEqualTo(90);
        assertThat(mismatches.get(0).ledgerSum()).isEqualTo(15);
    }

    @Test
    @DisplayName("多账户场景只报偏差账户，无流水账户按 0 参与比较")
    void onlyDivergentAccountsAreReported() {
        ReputationAccount consistent = ReputationAccount.open(1L, 0);
        consistent.applyReputation(15);
        accounts.add(consistent);
        ledger.append(entry(1L, "evt-1", ReputationReason.ANSWER_ACCEPTED, 15));

        accounts.add(ReputationAccount.open(2L, 0));

        ReputationAccount missing = ReputationAccount.open(3L, 0);
        missing.applyReputation(20);
        accounts.add(missing);

        List<ReconciliationService.Mismatch> mismatches = service.reconcile();

        assertThat(mismatches).hasSize(1);
        assertThat(mismatches.get(0).userId()).isEqualTo(3L);
        assertThat(mismatches.get(0).ledgerSum()).isZero();
    }

    @Test
    @DisplayName("同一账户多条流水按方向和金额累加后再比较")
    void ledgerSumAccumulatesAllEntries() {
        ReputationAccount account = ReputationAccount.open(1L, 0);
        account.applyReputation(23);
        accounts.add(account);
        ledger.append(entry(1L, "evt-1", ReputationReason.ANSWER_ACCEPTED, 15));
        ledger.append(entry(1L, "evt-2", ReputationReason.ANSWER_VOTE, 10));
        ledger.append(entry(1L, "evt-3", ReputationReason.QUESTION_VOTE, -2));

        assertThat(service.reconcile()).isEmpty();
    }

    private static LedgerEntry entry(long userId, String eventId, ReputationReason reason, int delta) {
        return new LedgerEntry(null, userId, eventId, reason, delta, "answer", 501L, NOW);
    }
}
