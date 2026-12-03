package com.campusoverflow.reputation.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.campusoverflow.reputation.api.event.BountyAwardedEvent;
import com.campusoverflow.reputation.api.event.BountyClosedEvent;
import com.campusoverflow.reputation.api.event.BountyOpenedEvent;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryAccounts;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryBadges;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryLedger;
import com.campusoverflow.reputation.application.ReputationTestDoubles.FakeBounties;
import com.campusoverflow.reputation.application.ReputationTestDoubles.FakeQa;
import com.campusoverflow.reputation.application.ReputationTestDoubles.ManageableIdentity;
import com.campusoverflow.reputation.application.ReputationTestDoubles.RecordingAudit;
import com.campusoverflow.reputation.domain.Bounty;
import com.campusoverflow.reputation.domain.BountyStatus;
import com.campusoverflow.reputation.domain.ReputationAccount;
import com.campusoverflow.reputation.domain.ReputationReason;
import com.campusoverflow.shared.domain.BusinessRuleException;
import com.campusoverflow.shared.domain.ForbiddenException;
import com.campusoverflow.shared.domain.NotFoundException;
import com.campusoverflow.shared.event.IntegrationEvent;
import com.campusoverflow.shared.event.IntegrationEventPublisher;
import com.campusoverflow.shared.security.Actor;
import com.campusoverflow.shared.security.Role;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * 悬赏用例测试：覆盖发起时的身份与参数校验、采纳结算的两条分支（发放 / 自答退款）、
 * 到期批量退款，以及悬赏详情投影。悬赏状态与冻结积分必须在同一次调用内保持一致。
 */
class BountyServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-03T02:00:00Z");
    private static final long COURSE_ID = 700L;
    private static final long QUESTION_ID = 301L;

    private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    private final InMemoryAccounts accounts = new InMemoryAccounts();
    private final InMemoryLedger ledger = new InMemoryLedger();
    private final InMemoryBadges badges = new InMemoryBadges();
    private final FakeBounties bounties = new FakeBounties();
    private final FakeQa qa = new FakeQa();
    private final RecordingAudit audit = new RecordingAudit();
    private final ManageableIdentity identity = new ManageableIdentity()
            .withUser(9L, "李老师", Role.TEACHER)
            .withUser(1L, "小柯", Role.STUDENT)
            .withUser(2L, "小周", Role.STUDENT)
            .manage(9L, COURSE_ID);
    private final IntegrationEventPublisher events = mock(IntegrationEventPublisher.class);
    private final Actor teacher = new Actor(9L, "李老师", Role.TEACHER);

    private BountyService service;

    @BeforeEach
    void setUp() {
        BadgeService badgeService = new BadgeService(badges, events, clock);
        ReputationLedgerService ledgerService = new ReputationLedgerService(accounts, ledger, badgeService, events, clock);
        service = new BountyService(bounties, accounts, ledgerService, qa, identity, events, audit, clock);
        accounts.add(ReputationAccount.open(9L, 1000));
        accounts.add(ReputationAccount.open(2L, 0));
        qa.withQuestion(QUESTION_ID, 1L, COURSE_ID, null, false);
    }

    @Test
    @DisplayName("发起悬赏：冻结发起人积分、写入审计并发布 BountyOpened 事件")
    void openFreezesPointsAndPublishesEvent() {
        long bountyId = service.open(teacher, QUESTION_ID, 120, 7);

        Bounty saved = bounties.only();
        assertThat(saved.id()).isEqualTo(bountyId);
        assertThat(saved.status()).isEqualTo(BountyStatus.OPEN);
        assertThat(saved.expiresAt()).isEqualTo(NOW.plus(Duration.ofDays(7)));
        assertThat(account(9L).availablePoints()).isEqualTo(880);
        assertThat(account(9L).frozenPoints()).isEqualTo(120);
        assertThat(audit.countOf("BOUNTY_OPEN")).isEqualTo(1);

        ArgumentCaptor<IntegrationEvent> captor = ArgumentCaptor.forClass(IntegrationEvent.class);
        verify(events, times(1)).publish(captor.capture());
        assertThat(captor.getValue()).isInstanceOf(BountyOpenedEvent.class);
        BountyOpenedEvent opened = (BountyOpenedEvent) captor.getValue();
        assertThat(opened.bountyId()).isEqualTo(bountyId);
        assertThat(opened.questionId()).isEqualTo(QUESTION_ID);
        assertThat(opened.sponsorId()).isEqualTo(9L);
        assertThat(opened.points()).isEqualTo(120);
    }

    @Test
    @DisplayName("发起悬赏：问题不存在时抛 NotFoundException")
    void openRejectsUnknownQuestion() {
        assertThatThrownBy(() -> service.open(teacher, 404L, 100, 7))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("404");
        assertThat(bounties.saveCount).isZero();
    }

    @Test
    @DisplayName("发起悬赏：发起人不管理该课程时抛 ForbiddenException，且不冻结积分")
    void openRejectsNonManager() {
        Actor otherTeacher = new Actor(10L, "外院老师", Role.TEACHER);
        assertThatThrownBy(() -> service.open(otherTeacher, QUESTION_ID, 100, 7))
                .isInstanceOf(ForbiddenException.class);
        assertThat(account(9L).frozenPoints()).isZero();
    }

    @Test
    @DisplayName("发起悬赏：问题已采纳或已删除时抛业务规则异常")
    void openRejectsClosedQuestion() {
        qa.withQuestion(QUESTION_ID, 1L, COURSE_ID, 88L, false);
        assertThatThrownBy(() -> service.open(teacher, QUESTION_ID, 100, 7))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("不能发起悬赏");

        qa.withQuestion(QUESTION_ID, 1L, COURSE_ID, null, true);
        assertThatThrownBy(() -> service.open(teacher, QUESTION_ID, 100, 7))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("不能发起悬赏");
    }

    @Test
    @DisplayName("发起悬赏：积分超出 10–500 或期限超出 1–14 天时被拒")
    void openValidatesPointsAndDays() {
        assertThatThrownBy(() -> service.open(teacher, QUESTION_ID, 9, 7))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("悬赏积分须在 10–500 之间");
        assertThatThrownBy(() -> service.open(teacher, QUESTION_ID, 501, 7))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("悬赏积分须在 10–500 之间");
        assertThatThrownBy(() -> service.open(teacher, QUESTION_ID, 100, 0))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("悬赏期限须在 1–14 天之间");
        assertThatThrownBy(() -> service.open(teacher, QUESTION_ID, 100, 15))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("悬赏期限须在 1–14 天之间");

        assertThat(service.open(teacher, QUESTION_ID, 10, 1)).isPositive();
        assertThat(service.open(teacher, QUESTION_ID, 500, 14)).isPositive();
    }

    @Test
    @DisplayName("发起悬赏：发起人尚无账户时按 0 积分开户，冻结阶段因可用不足而失败")
    void openFailsWhenSponsorHasNoPoints() {
        Actor poorTeacher = new Actor(11L, "新助教", Role.TEACHER);
        identity.withUser(11L, "新助教", Role.TEACHER).manage(11L, COURSE_ID);

        assertThatThrownBy(() -> service.open(poorTeacher, QUESTION_ID, 50, 3))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("可用悬赏积分不足");
        assertThat(bounties.saveCount).isZero();
    }

    @Test
    @DisplayName("采纳结算：无进行中的悬赏时直接返回，不记账也不发事件")
    void settleWithoutOpenBountyIsNoop() {
        service.settleOnAccept(QUESTION_ID, 501L, 2L, "evt-acc-none");

        assertThat(ledger.entries).isEmpty();
        assertThat(accounts.findByUserId(2L).orElseThrow().reputation()).isZero();
        verify(events, never()).publish(any());
        assertThat(audit.records).isEmpty();
    }

    @Test
    @DisplayName("采纳结算：悬赏转 AWARDED、发起人冻结积分转出、获奖者按悬赏额入账并发布 BountyAwarded")
    void settleAwardsWinnerAndSpendsFrozenPoints() {
        long bountyId = service.open(teacher, QUESTION_ID, 150, 5);

        service.settleOnAccept(QUESTION_ID, 501L, 2L, "evt-acc-award");

        Bounty settled = bounties.only();
        assertThat(settled.status()).isEqualTo(BountyStatus.AWARDED);
        assertThat(settled.winnerId()).isEqualTo(2L);
        assertThat(settled.answerId()).isEqualTo(501L);
        assertThat(settled.closedAt()).isEqualTo(NOW);
        assertThat(account(9L).frozenPoints()).isZero();
        assertThat(account(9L).availablePoints()).isEqualTo(850);
        assertThat(account(2L).reputation()).isEqualTo(150);
        assertThat(ledger.entries).hasSize(1);
        assertThat(ledger.entries.get(0).reason()).isEqualTo(ReputationReason.BOUNTY_AWARDED);
        assertThat(ledger.entries.get(0).refId()).isEqualTo(QUESTION_ID);
        assertThat(audit.countOf("BOUNTY_AWARD")).isEqualTo(1);

        ArgumentCaptor<IntegrationEvent> captor = ArgumentCaptor.forClass(IntegrationEvent.class);
        verify(events, org.mockito.Mockito.atLeastOnce()).publish(captor.capture());
        List<IntegrationEvent> published = captor.getAllValues();
        assertThat(published).anySatisfy(e -> {
            assertThat(e).isInstanceOf(BountyAwardedEvent.class);
            BountyAwardedEvent awarded = (BountyAwardedEvent) e;
            assertThat(awarded.bountyId()).isEqualTo(bountyId);
            assertThat(awarded.winnerId()).isEqualTo(2L);
            assertThat(awarded.points()).isEqualTo(150);
        });
    }

    @Test
    @DisplayName("采纳结算：被采纳的是发起人自己的回答时关闭悬赏并全额退款，不产生悬赏入账")
    void settleRefundsWhenSponsorWinsOwnBounty() {
        service.open(teacher, QUESTION_ID, 200, 3);

        service.settleOnAccept(QUESTION_ID, 502L, 9L, "evt-acc-self");

        Bounty closed = bounties.only();
        assertThat(closed.status()).isEqualTo(BountyStatus.EXPIRED);
        assertThat(closed.winnerId()).isNull();
        assertThat(account(9L).frozenPoints()).isZero();
        assertThat(account(9L).availablePoints()).isEqualTo(1000);
        assertThat(ledger.entries).isEmpty();
        assertThat(audit.countOf("BOUNTY_CLOSE")).isEqualTo(1);

        ArgumentCaptor<IntegrationEvent> captor = ArgumentCaptor.forClass(IntegrationEvent.class);
        verify(events, org.mockito.Mockito.atLeastOnce()).publish(captor.capture());
        assertThat(captor.getAllValues()).anySatisfy(e -> {
            assertThat(e).isInstanceOf(BountyClosedEvent.class);
            assertThat(((BountyClosedEvent) e).refundedPoints()).isEqualTo(200);
        });
    }

    @Test
    @DisplayName("到期退款：只关闭 OPEN 且已到期的悬赏，非 OPEN 项被跳过")
    void expireDueClosesOnlyOpenBounties() {
        service.open(teacher, QUESTION_ID, 100, 1);
        Bounty alreadyAwarded = Bounty.reconstitute(99L, 999L, 9L, 60, BountyStatus.AWARDED, NOW,
                NOW.minus(Duration.ofDays(1)), 2L, 501L, NOW.minus(Duration.ofHours(2)));
        bounties.insert(alreadyAwarded);
        bounties.ignoreStatusInDue = true;

        int closed;
        try {
            closed = service.expireDue();
        } finally {
            bounties.ignoreStatusInDue = false;
        }

        assertThat(closed).isEqualTo(1);
        assertThat(bounties.findOpenByQuestion(QUESTION_ID)).isEmpty();
        assertThat(bounties.findLatestByQuestion(QUESTION_ID).orElseThrow().status())
                .isEqualTo(BountyStatus.EXPIRED);
        assertThat(alreadyAwarded.status()).isEqualTo(BountyStatus.AWARDED);
        assertThat(account(9L).frozenPoints()).isZero();
        assertThat(account(9L).availablePoints()).isEqualTo(1000);
    }

    @Test
    @DisplayName("到期退款：未到期的悬赏不会被提前关闭")
    void expireDueIgnoresFutureBounties() {
        service.open(teacher, QUESTION_ID, 100, 10);

        assertThat(service.expireDue()).isZero();
        assertThat(bounties.findOpenByQuestion(QUESTION_ID)).isPresent();
        assertThat(account(9L).frozenPoints()).isEqualTo(100);
    }

    @Test
    @DisplayName("悬赏详情：返回发起人昵称与当前状态")
    void latestReturnsViewWithSponsorName() {
        service.open(teacher, QUESTION_ID, 80, 4);

        var view = service.latest(QUESTION_ID).orElseThrow();

        assertThat(view.questionId()).isEqualTo(QUESTION_ID);
        assertThat(view.sponsorId()).isEqualTo(9L);
        assertThat(view.sponsorName()).isEqualTo("李老师");
        assertThat(view.points()).isEqualTo(80);
        assertThat(view.status()).isEqualTo("OPEN");
        assertThat(view.winnerId()).isNull();
    }

    @Test
    @DisplayName("悬赏详情：没有悬赏时返回空；发起人已注销时昵称留空")
    void latestHandlesMissingSponsorAndAbsentBounty() {
        assertThat(service.latest(12345L)).isEmpty();

        Bounty legacy = Bounty.reconstitute(77L, QUESTION_ID, 404L, 30, BountyStatus.OPEN, NOW,
                NOW.plus(Duration.ofDays(2)), null, null, null);
        bounties.insert(legacy);

        var view = service.latest(QUESTION_ID).orElseThrow();
        assertThat(view.id()).isEqualTo(77L);
        assertThat(view.sponsorName()).isNull();
    }

    private ReputationAccount account(long userId) {
        return accounts.findByUserId(userId).orElseThrow();
    }
}
