package com.campusoverflow.reputation.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.campusoverflow.identity.api.IdentityApi;
import com.campusoverflow.identity.api.UserSummary;
import com.campusoverflow.qa.api.QaQueryApi;
import com.campusoverflow.qa.api.QuestionRef;
import com.campusoverflow.reputation.domain.Bounty;
import com.campusoverflow.reputation.domain.BountyRepository;
import com.campusoverflow.reputation.domain.BountyStatus;
import com.campusoverflow.reputation.domain.ReputationAccount;
import com.campusoverflow.reputation.domain.ReputationAccountRepository;
import com.campusoverflow.reputation.domain.ReputationReason;
import com.campusoverflow.shared.audit.AuditTrail;
import com.campusoverflow.shared.domain.BusinessRuleException;
import com.campusoverflow.shared.domain.NotFoundException;
import com.campusoverflow.shared.event.IntegrationEvent;
import com.campusoverflow.shared.event.IntegrationEventPublisher;
import com.campusoverflow.shared.security.Actor;
import com.campusoverflow.shared.security.Role;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** BountyService 用例：发起悬赏、采纳结算、自身采纳退款、到期回收、最新悬赏查询。 */
class BountyServiceTest {

    private static final Instant NOW = Instant.parse("2026-10-02T09:00:00Z");
    private static final Actor TEACHER = new Actor(9, "王老师", Role.TEACHER);
    private static final long QUESTION_ID = 10L;

    private BountyRepository bounties;
    private ReputationAccountRepository accounts;
    private ReputationLedgerService ledgerService;
    private QaQueryApi qa;
    private IdentityApi identity;
    private IntegrationEventPublisher events;
    private AuditTrail audit;
    private Clock clock;
    private BountyService service;

    @BeforeEach
    void setUp() {
        bounties = mock(BountyRepository.class);
        accounts = mock(ReputationAccountRepository.class);
        ledgerService = mock(ReputationLedgerService.class);
        qa = mock(QaQueryApi.class);
        identity = mock(IdentityApi.class);
        events = mock(IntegrationEventPublisher.class);
        audit = mock(AuditTrail.class);
        clock = mock(Clock.class);
        when(clock.instant()).thenReturn(NOW);
        when(bounties.save(any(Bounty.class))).thenAnswer(invocation -> {
            Bounty saved = invocation.getArgument(0);
            if (saved.id() == null) {
                saved.assignId(700L);
            }
            return saved;
        });
        service = new BountyService(bounties, accounts, ledgerService, qa, identity, events, audit, clock);
    }

    private static ReputationAccount sponsorAccount(int available, int frozen) {
        return ReputationAccount.reconstitute(TEACHER.userId(), 120, available, frozen, 3);
    }

    @Test
    void openFreezesPointsAndPublishesEvent() {
        when(qa.findQuestion(QUESTION_ID)).thenReturn(Optional.of(
                new QuestionRef(QUESTION_ID, 1L, 100L, "红黑树插入后如何判断旋转方向？", null, false)));
        when(identity.canManageCourse(TEACHER.userId(), 100L)).thenReturn(true);
        ReputationAccount sponsor = sponsorAccount(80, 0);
        when(accounts.findByUserId(TEACHER.userId())).thenReturn(Optional.of(sponsor));

        long bountyId = service.open(TEACHER, QUESTION_ID, 50, 7);

        assertThat(bountyId).isEqualTo(700L);
        assertThat(sponsor.availablePoints()).isEqualTo(30);
        assertThat(sponsor.frozenPoints()).isEqualTo(50);
        verify(accounts).save(sponsor);
        verify(events).publish(any(IntegrationEvent.class));
        verify(audit).record(org.mockito.ArgumentMatchers.eq("BOUNTY_OPEN"),
                org.mockito.ArgumentMatchers.eq(TEACHER.userId()),
                org.mockito.ArgumentMatchers.eq("bounty"),
                org.mockito.ArgumentMatchers.eq("700"), anyString());
    }

    @Test
    void openOnUnknownQuestionThrowsNotFound() {
        when(qa.findQuestion(QUESTION_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.open(TEACHER, QUESTION_ID, 50, 7))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("问题不存在");
        verifyNoInteractions(bounties);
    }

    @Test
    void openOnAcceptedQuestionIsRejected() {
        when(qa.findQuestion(QUESTION_ID)).thenReturn(Optional.of(
                new QuestionRef(QUESTION_ID, 1L, 100L, "已被采纳的问题标题", 51L, false)));
        when(identity.canManageCourse(TEACHER.userId(), 100L)).thenReturn(true);

        assertThatThrownBy(() -> service.open(TEACHER, QUESTION_ID, 50, 7))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("已采纳");
        verify(bounties, never()).save(any(Bounty.class));
    }

    @Test
    void openWithoutExistingAccountFallsBackToEmptyAccount() {
        when(qa.findQuestion(QUESTION_ID)).thenReturn(Optional.of(
                new QuestionRef(QUESTION_ID, 1L, 100L, "首屏未初始化的账户场景", null, false)));
        when(identity.canManageCourse(TEACHER.userId(), 100L)).thenReturn(true);
        when(accounts.findByUserId(TEACHER.userId())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.open(TEACHER, QUESTION_ID, 50, 7))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("可用悬赏积分不足");
    }

    @Test
    void settleWithoutOpenBountyIsNoop() {
        when(bounties.findOpenByQuestion(QUESTION_ID)).thenReturn(Optional.empty());

        service.settleOnAccept(QUESTION_ID, 51L, 3L, "evt-none");

        verify(bounties, never()).save(any(Bounty.class));
        verifyNoInteractions(ledgerService);
        verifyNoInteractions(events);
    }

    @Test
    void settleAwardsBountyAndSpendsFrozenPoints() {
        Bounty bounty = Bounty.reconstitute(701L, QUESTION_ID, TEACHER.userId(), 50, BountyStatus.OPEN, NOW,
                NOW.plus(Duration.ofDays(7)), null, null, null);
        when(bounties.findOpenByQuestion(QUESTION_ID)).thenReturn(Optional.of(bounty));
        ReputationAccount sponsor = sponsorAccount(30, 50);
        when(accounts.findByUserId(TEACHER.userId())).thenReturn(Optional.of(sponsor));

        service.settleOnAccept(QUESTION_ID, 51L, 3L, "evt-award");

        assertThat(bounty.status()).isEqualTo(BountyStatus.AWARDED);
        assertThat(bounty.winnerId()).isEqualTo(3L);
        assertThat(bounty.answerId()).isEqualTo(51L);
        assertThat(sponsor.frozenPoints()).isZero();
        assertThat(sponsor.availablePoints()).isEqualTo(30);
        verify(ledgerService).record(3L, "evt-award", ReputationReason.BOUNTY_AWARDED, 50, "question", QUESTION_ID);
        verify(events).publish(any(IntegrationEvent.class));
        verify(audit).record(org.mockito.ArgumentMatchers.eq("BOUNTY_AWARD"), isNull(),
                org.mockito.ArgumentMatchers.eq("bounty"),
                org.mockito.ArgumentMatchers.eq("701"), anyString());
    }

    @Test
    void settleOnSelfAcceptedAnswerClosesAndRefunds() {
        Bounty bounty = Bounty.reconstitute(702L, QUESTION_ID, TEACHER.userId(), 50, BountyStatus.OPEN, NOW,
                NOW.plus(Duration.ofDays(7)), null, null, null);
        when(bounties.findOpenByQuestion(QUESTION_ID)).thenReturn(Optional.of(bounty));
        ReputationAccount sponsor = sponsorAccount(30, 50);
        when(accounts.findByUserId(TEACHER.userId())).thenReturn(Optional.of(sponsor));

        service.settleOnAccept(QUESTION_ID, 51L, TEACHER.userId(), "evt-self");

        assertThat(bounty.status()).isEqualTo(BountyStatus.EXPIRED);
        assertThat(bounty.winnerId()).isNull();
        assertThat(sponsor.frozenPoints()).isZero();
        assertThat(sponsor.availablePoints()).isEqualTo(80);
        verify(ledgerService, never()).record(anyLong(), anyString(), any(), anyInt(), anyString(), anyLong());
        verify(audit).record(org.mockito.ArgumentMatchers.eq("BOUNTY_CLOSE"), isNull(),
                org.mockito.ArgumentMatchers.eq("bounty"),
                org.mockito.ArgumentMatchers.eq("702"), anyString());
    }

    @Test
    void expireDueClosesOnlyOpenBounties() {
        Bounty open = Bounty.reconstitute(703L, QUESTION_ID, TEACHER.userId(), 20, BountyStatus.OPEN, NOW,
                NOW.minus(Duration.ofDays(1)), null, null, null);
        Bounty alreadyAwarded = Bounty.reconstitute(704L, 11L, TEACHER.userId(), 30, BountyStatus.AWARDED, NOW,
                NOW.minus(Duration.ofDays(1)), 3L, 55L, NOW);
        when(bounties.findDue(NOW, 200)).thenReturn(List.of(open, alreadyAwarded));
        ReputationAccount sponsor = sponsorAccount(10, 20);
        when(accounts.findByUserId(TEACHER.userId())).thenReturn(Optional.of(sponsor));

        int closed = service.expireDue();

        assertThat(closed).isEqualTo(1);
        assertThat(open.status()).isEqualTo(BountyStatus.EXPIRED);
        assertThat(sponsor.frozenPoints()).isZero();
        assertThat(sponsor.availablePoints()).isEqualTo(30);
        assertThat(alreadyAwarded.status()).isEqualTo(BountyStatus.AWARDED);
    }

    @Test
    void latestMapsSponsorDisplayName() {
        Bounty bounty = Bounty.reconstitute(705L, QUESTION_ID, TEACHER.userId(), 40, BountyStatus.OPEN, NOW,
                NOW.plus(Duration.ofDays(3)), null, null, null);
        when(bounties.findLatestByQuestion(QUESTION_ID)).thenReturn(Optional.of(bounty));
        when(identity.findUser(TEACHER.userId())).thenReturn(Optional.of(
                new UserSummary(TEACHER.userId(), "王老师", Role.TEACHER, true, "计算机学院")));

        Optional<BountyView> view = service.latest(QUESTION_ID);

        assertThat(view).isPresent();
        assertThat(view.get().sponsorName()).isEqualTo("王老师");
        assertThat(view.get().status()).isEqualTo("OPEN");
        assertThat(view.get().points()).isEqualTo(40);
    }

    @Test
    void latestFallsBackToNullNameWhenSponsorMissing() {
        Bounty bounty = Bounty.reconstitute(706L, QUESTION_ID, 999L, 40, BountyStatus.EXPIRED, NOW,
                NOW.minus(Duration.ofDays(1)), null, null, NOW.minus(Duration.ofDays(1)));
        when(bounties.findLatestByQuestion(QUESTION_ID)).thenReturn(Optional.of(bounty));
        when(identity.findUser(999L)).thenReturn(Optional.empty());

        Optional<BountyView> view = service.latest(QUESTION_ID);

        assertThat(view).isPresent();
        assertThat(view.get().sponsorName()).isNull();
        assertThat(view.get().status()).isEqualTo("EXPIRED");
    }

    @Test
    void latestReturnsEmptyWhenNoBounty() {
        when(bounties.findLatestByQuestion(QUESTION_ID)).thenReturn(Optional.empty());

        assertThat(service.latest(QUESTION_ID)).isEmpty();
        verifyNoInteractions(identity);
    }
}
