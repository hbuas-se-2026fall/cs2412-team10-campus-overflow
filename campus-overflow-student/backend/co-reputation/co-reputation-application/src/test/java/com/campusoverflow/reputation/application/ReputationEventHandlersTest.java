package com.campusoverflow.reputation.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.campusoverflow.identity.api.event.UserRegisteredEvent;
import com.campusoverflow.qa.api.event.AnswerAcceptedEvent;
import com.campusoverflow.qa.api.event.AnswerEndorsedEvent;
import com.campusoverflow.qa.api.event.AnswerSubmittedEvent;
import com.campusoverflow.qa.api.event.VoteCastEvent;
import com.campusoverflow.reputation.api.event.BadgeAwardedEvent;
import com.campusoverflow.reputation.api.event.ReputationChangedEvent;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryAccounts;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryBadges;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryLedger;
import com.campusoverflow.reputation.domain.BadgeType;
import com.campusoverflow.reputation.domain.ReputationAccount;
import com.campusoverflow.reputation.domain.ReputationReason;
import com.campusoverflow.shared.event.IntegrationEvent;
import com.campusoverflow.shared.event.IntegrationEventPublisher;
import com.campusoverflow.shared.security.Role;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * 集成事件处理器测试：上游事件（注册 / 采纳 / 投票 / 提交 / 认证）进入声誉上下文后，
 * 应当产生确定的账本流水、徽章与对外事件；重复投递必须幂等，悬赏结算由采纳事件驱动。
 */
class ReputationEventHandlersTest {

    private static final Instant NOW = Instant.parse("2026-12-03T02:00:00Z");

    private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    private final InMemoryAccounts accounts = new InMemoryAccounts();
    private final InMemoryLedger ledger = new InMemoryLedger();
    private final InMemoryBadges badges = new InMemoryBadges();
    private final IntegrationEventPublisher events = mock(IntegrationEventPublisher.class);
    private final BountyService bountyService = mock(BountyService.class);

    private ReputationEventHandlers handlers;

    @BeforeEach
    void setUp() {
        BadgeService badgeService = new BadgeService(badges, events, clock);
        ReputationLedgerService ledgerService = new ReputationLedgerService(accounts, ledger, badgeService, events, clock);
        handlers = new ReputationEventHandlers(accounts, ledger, ledgerService, badgeService, bountyService, clock);
    }

    @Test
    @DisplayName("注册事件：学生记账 0 分、教师发放 1000 悬赏积分；重复投递不重置已有账户")
    void registrationOpensAccountWithRoleBasedPoints() {
        handlers.on(new UserRegisteredEvent("evt-reg-stu", NOW, 1L, "小柯", Role.STUDENT));
        handlers.on(new UserRegisteredEvent("evt-reg-tea", NOW, 9L, "李老师", Role.TEACHER));

        assertThat(account(1L).reputation()).isZero();
        assertThat(account(1L).availablePoints()).isZero();
        assertThat(account(9L).availablePoints()).isEqualTo(1000);

        ReputationAccount student = account(1L);
        student.applyReputation(30);
        accounts.save(student);
        handlers.on(new UserRegisteredEvent("evt-reg-dup", NOW, 1L, "小柯", Role.STUDENT));

        assertThat(account(1L).reputation()).isEqualTo(30);
    }

    @Test
    @DisplayName("采纳事件：回答者入账 +15、授予首个采纳徽章，并把结算交给悬赏服务")
    void acceptanceRecordsLedgerGrantsBadgeAndSettlesBounty() {
        handlers.on(accepted("evt-acc-1", 2L, 1L));

        assertThat(account(2L).reputation()).isEqualTo(15);
        assertThat(ledger.entries).hasSize(1);
        assertThat(ledger.entries.get(0).reason()).isEqualTo(ReputationReason.ANSWER_ACCEPTED);
        assertThat(ledger.entries.get(0).refType()).isEqualTo("answer");
        assertThat(ledger.entries.get(0).refId()).isEqualTo(501L);
        assertThat(badges.has(2L, BadgeType.FIRST_ACCEPTED)).isTrue();
        verify(bountyService).settleOnAccept(301L, 501L, 2L, "evt-acc-1");

        ArgumentCaptor<IntegrationEvent> captor = ArgumentCaptor.forClass(IntegrationEvent.class);
        verify(events, times(2)).publish(captor.capture());
        List<IntegrationEvent> published = captor.getAllValues();
        assertThat(published).anySatisfy(e -> {
            assertThat(e).isInstanceOf(ReputationChangedEvent.class);
            ReputationChangedEvent changed = (ReputationChangedEvent) e;
            assertThat(changed.userId()).isEqualTo(2L);
            assertThat(changed.delta()).isEqualTo(15);
            assertThat(changed.reputation()).isEqualTo(15);
            assertThat(changed.reason()).isEqualTo("ANSWER_ACCEPTED");
        });
        assertThat(published).anySatisfy(e -> {
            assertThat(e).isInstanceOf(BadgeAwardedEvent.class);
            assertThat(((BadgeAwardedEvent) e).userId()).isEqualTo(2L);
        });
    }

    @Test
    @DisplayName("采纳事件：自问自答不加声誉，但仍触发悬赏结算（由悬赏侧决定退款）")
    void selfAcceptanceSkipsLedgerButSettlesBounty() {
        handlers.on(accepted("evt-acc-self", 1L, 1L));

        assertThat(ledger.entries).isEmpty();
        assertThat(badges.awards).isEmpty();
        verify(bountyService).settleOnAccept(301L, 501L, 1L, "evt-acc-self");
        verify(events, never()).publish(any());
    }

    @Test
    @DisplayName("采纳事件重复投递：账本只有一条流水，徽章只发一次")
    void repeatedAcceptanceIsIdempotent() {
        handlers.on(accepted("evt-acc-dup", 2L, 1L));
        handlers.on(accepted("evt-acc-dup", 2L, 1L));

        assertThat(ledger.entries).hasSize(1);
        assertThat(account(2L).reputation()).isEqualTo(15);
        assertThat(badges.awards).hasSize(1);
        // 悬赏结算自身幂等，事件处理器仍会转发两次
        verify(bountyService, times(2)).settleOnAccept(301L, 501L, 2L, "evt-acc-dup");
    }

    @Test
    @DisplayName("投票事件：问题被赞记为 QUESTION_VOTE，回答被赞记为 ANSWER_VOTE")
    void voteReasonFollowsTargetType() {
        handlers.on(vote("evt-vote-q", "QUESTION", 1, 0, 1));
        handlers.on(vote("evt-vote-a", "ANSWER", 2, 0, 1));

        assertThat(ledger.entries).extracting(e -> e.reason().name())
                .containsExactly("QUESTION_VOTE", "ANSWER_VOTE");
        assertThat(ledger.entries.get(0).refType()).isEqualTo("question");
        assertThat(ledger.entries.get(1).refType()).isEqualTo("answer");
        assertThat(ledger.entries.get(1).refId()).isEqualTo(501L);
    }

    @Test
    @DisplayName("投票事件：新旧值相同（增量为 0）时不产生流水")
    void voteWithoutDeltaIsIgnored() {
        handlers.on(vote("evt-vote-same", "ANSWER", 2, 1, 1));

        assertThat(ledger.entries).isEmpty();
        verify(events, never()).publish(any());
    }

    @Test
    @DisplayName("投票事件：当日正向声誉已到 200 上限后，再被赞不入账")
    void voteStopsAtDailyCap() {
        for (int i = 0; i < 20; i++) {
            handlers.on(vote("evt-cap-" + i, "ANSWER", 2, 0, 1));
        }
        int beforeCap = ledger.entries.size();

        handlers.on(vote("evt-cap-over", "ANSWER", 2, 0, 1));

        assertThat(beforeCap).isEqualTo(20);
        assertThat(ledger.entries).hasSize(20);
        assertThat(account(2L).reputation()).isEqualTo(200);
    }

    @Test
    @DisplayName("投票事件：被踩扣 2 分，且不受每日上限约束")
    void downVoteIsNotCapped() {
        for (int i = 0; i < 20; i++) {
            handlers.on(vote("evt-up-" + i, "ANSWER", 2, 0, 1));
        }

        handlers.on(vote("evt-down-1", "ANSWER", 2, 0, -1));

        assertThat(account(2L).reputation()).isEqualTo(198);
    }

    @Test
    @DisplayName("提交与认证事件：分别授予首个回答徽章与教师认证徽章，已拥有则忽略")
    void submittedAndEndorsedEventsGrantBadges() {
        handlers.on(new AnswerSubmittedEvent("evt-sub-1", NOW, 501L, 301L, 2L, 1L, "进程与线程的区别？"));
        handlers.on(new AnswerSubmittedEvent("evt-sub-2", NOW, 502L, 301L, 2L, 1L, "进程与线程的区别？"));
        handlers.on(new AnswerEndorsedEvent("evt-end-1", NOW, 501L, 301L, 2L, 9L, "进程与线程的区别？"));

        assertThat(badges.has(2L, BadgeType.FIRST_ANSWER)).isTrue();
        assertThat(badges.has(2L, BadgeType.TEACHER_ENDORSED)).isTrue();
        assertThat(badges.awards).hasSize(2);
        ArgumentCaptor<IntegrationEvent> captor = ArgumentCaptor.forClass(IntegrationEvent.class);
        verify(events, times(2)).publish(captor.capture());
        assertThat(captor.getAllValues()).allSatisfy(e -> assertThat(e).isInstanceOf(BadgeAwardedEvent.class));
    }

    private ReputationAccount account(long userId) {
        return accounts.findByUserId(userId).orElseThrow();
    }

    private static AnswerAcceptedEvent accepted(String eventId, long answerAuthorId, long questionAuthorId) {
        return new AnswerAcceptedEvent(eventId, NOW, 501L, 301L, answerAuthorId, questionAuthorId,
                questionAuthorId, "进程与线程的区别？");
    }

    private static VoteCastEvent vote(String eventId, String targetType, long targetAuthorId, int oldValue,
                                      int newValue) {
        return new VoteCastEvent(eventId, NOW, targetType, 501L, targetAuthorId, 7L, 301L, oldValue, newValue);
    }
}
