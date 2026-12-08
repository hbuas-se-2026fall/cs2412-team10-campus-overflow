package com.campusoverflow.reputation.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.campusoverflow.reputation.api.event.ReputationChangedEvent;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryAccounts;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryBadges;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryLedger;
import com.campusoverflow.reputation.domain.BadgeType;
import com.campusoverflow.reputation.domain.ReputationAccount;
import com.campusoverflow.reputation.domain.ReputationReason;
import com.campusoverflow.shared.event.IntegrationEventPublisher;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * 记账核心测试：写入口必须先查重再追加，余额由流水派生；增量为 0、重复事件均返回 false 且不产生副作用。
 */
class ReputationLedgerServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-03T02:00:00Z");

    private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    private final InMemoryAccounts accounts = new InMemoryAccounts();
    private final InMemoryLedger ledger = new InMemoryLedger();
    private final InMemoryBadges badges = new InMemoryBadges();
    private final IntegrationEventPublisher events = mock(IntegrationEventPublisher.class);

    private ReputationLedgerService service;

    @BeforeEach
    void setUp() {
        service = new ReputationLedgerService(accounts, ledger, new BadgeService(badges, events, clock), events, clock);
        accounts.add(ReputationAccount.open(1L, 0));
    }

    @Test
    @DisplayName("增量为 0 时不记账：不追加流水、不写余额、不发事件")
    void zeroDeltaIsSkipped() {
        boolean recorded = service.record(1L, "evt-zero", ReputationReason.ANSWER_VOTE, 0, "answer", 501L);

        assertThat(recorded).isFalse();
        assertThat(ledger.entries).isEmpty();
        assertThat(accounts.findByUserId(1L).orElseThrow().reputation()).isZero();
        verify(events, never()).publish(org.mockito.ArgumentMatchers.any());
    }

    @Test
    @DisplayName("同一事件同一原因重复写入只生效一次")
    void duplicateEventIsIdempotent() {
        assertThat(service.record(1L, "evt-dup", ReputationReason.ANSWER_ACCEPTED, 15, "answer", 501L)).isTrue();
        assertThat(service.record(1L, "evt-dup", ReputationReason.ANSWER_ACCEPTED, 15, "answer", 501L)).isFalse();

        assertThat(ledger.entries).hasSize(1);
        assertThat(accounts.findByUserId(1L).orElseThrow().reputation()).isEqualTo(15);
    }

    @Test
    @DisplayName("同一事件用于不同原因时视为两条独立流水")
    void sameEventWithDifferentReasonIsRecordedAgain() {
        assertThat(service.record(1L, "evt-multi", ReputationReason.ANSWER_ACCEPTED, 15, "answer", 501L)).isTrue();
        assertThat(service.record(1L, "evt-multi", ReputationReason.BOUNTY_AWARDED, 50, "question", 301L)).isTrue();

        assertThat(ledger.entries).hasSize(2);
        assertThat(accounts.findByUserId(1L).orElseThrow().reputation()).isEqualTo(65);
    }

    @Test
    @DisplayName("记账成功后发布带最新余额的声誉变化事件")
    void recordPublishesChangedEventWithLatestBalance() {
        service.record(1L, "evt-pub", ReputationReason.ANSWER_ACCEPTED, 15, "answer", 501L);

        ArgumentCaptor<ReputationChangedEvent> captor = ArgumentCaptor.forClass(ReputationChangedEvent.class);
        verify(events, times(1)).publish(captor.capture());
        ReputationChangedEvent event = captor.getValue();
        assertThat(event.userId()).isEqualTo(1L);
        assertThat(event.delta()).isEqualTo(15);
        assertThat(event.reputation()).isEqualTo(15);
        assertThat(event.reason()).isEqualTo("ANSWER_ACCEPTED");
        assertThat(event.occurredAt()).isEqualTo(NOW);
    }

    @Test
    @DisplayName("账户不存在时先开户再记账，声誉从 0 累加")
    void missingAccountIsOpenedOnFirstRecord() {
        assertThat(service.record(42L, "evt-new", ReputationReason.QUESTION_VOTE, 10, "question", 301L)).isTrue();

        ReputationAccount created = accounts.findByUserId(42L).orElseThrow();
        assertThat(created.reputation()).isEqualTo(10);
        assertThat(created.availablePoints()).isZero();
    }

    @Test
    @DisplayName("声誉跨过 100 分时同时授予 REPUTATION_100 徽章")
    void reputationThresholdGrantsBadge() {
        service.record(1L, "evt-99", ReputationReason.ANSWER_ACCEPTED, 99, "answer", 501L);
        assertThat(badges.has(1L, BadgeType.REPUTATION_100)).isFalse();

        service.record(1L, "evt-100", ReputationReason.ANSWER_ACCEPTED, 1, "answer", 502L);

        assertThat(badges.has(1L, BadgeType.REPUTATION_100)).isTrue();
        assertThat(badges.awards).hasSize(1);
    }
}
