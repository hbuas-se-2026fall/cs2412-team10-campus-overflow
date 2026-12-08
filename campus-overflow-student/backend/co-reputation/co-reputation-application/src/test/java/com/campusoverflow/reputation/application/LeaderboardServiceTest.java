package com.campusoverflow.reputation.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.campusoverflow.reputation.api.event.ReputationChangedEvent;
import com.campusoverflow.reputation.application.ReputationQueryServiceTest.InMemoryAccounts;
import com.campusoverflow.reputation.application.ReputationTestDoubles.FakeLeaderboardStore;
import com.campusoverflow.reputation.application.ReputationTestDoubles.FakeProcessedStore;
import com.campusoverflow.reputation.application.ReputationTestDoubles.ManageableIdentity;
import com.campusoverflow.reputation.domain.ReputationAccount;
import com.campusoverflow.shared.security.Role;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 排行榜测试：总榜读账户表、周期榜读增量存储；两类榜单都要完成排名、昵称补齐与条数截断，
 * 并且同一事件重复投递不得重复累加分数。
 */
class LeaderboardServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-03T02:00:00Z");

    private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    private final InMemoryAccounts accounts = new InMemoryAccounts();
    private final FakeLeaderboardStore store = new FakeLeaderboardStore();
    private final FakeProcessedStore processed = new FakeProcessedStore();
    private final ManageableIdentity identity = new ManageableIdentity()
            .withUser(1L, "小柯", Role.STUDENT)
            .withUser(2L, "小周", Role.STUDENT)
            .withUser(9L, "李老师", Role.TEACHER);

    private LeaderboardService service;

    @BeforeEach
    void setUp() {
        service = new LeaderboardService(store, accounts, identity, processed, clock);
        accounts.add(ReputationAccount.open(1L, 0));
        accounts.add(ReputationAccount.open(2L, 0));
    }

    @Test
    @DisplayName("声誉变化事件：按增量写入周期榜存储")
    void reputationChangeIncrementsStore() {
        service.on(new ReputationChangedEvent("evt-lb-1", NOW, 1L, 15, 15, "ANSWER_ACCEPTED"));

        assertThat(store.increments).hasSize(1);
        assertThat(store.increments.get(0).userId()).isEqualTo(1L);
        assertThat(store.increments.get(0).delta()).isEqualTo(15);
        assertThat(store.increments.get(0).at()).isEqualTo(NOW);
    }

    @Test
    @DisplayName("同一事件重复投递：周期榜只累加一次")
    void duplicateEventIsIgnored() {
        service.on(new ReputationChangedEvent("evt-lb-dup", NOW, 1L, 15, 15, "ANSWER_ACCEPTED"));
        service.on(new ReputationChangedEvent("evt-lb-dup", NOW, 1L, 15, 15, "ANSWER_ACCEPTED"));

        assertThat(store.increments).hasSize(1);
    }

    @Test
    @DisplayName("总榜：按账户声誉降序、补昵称与认证状态，未找到用户时以用户 ID 兜底")
    void allTimeLeaderboardReadsAccounts() {
        account(1L).applyReputation(120);
        account(2L).applyReputation(40);
        accounts.save(account(1L));
        accounts.save(account(2L));
        accounts.add(ReputationAccount.open(77L, 0));
        account(77L).applyReputation(5);
        accounts.save(account(77L));

        List<LeaderboardEntryView> top = service.top(LeaderboardPeriod.ALL, 10);

        assertThat(top).hasSize(3);
        assertThat(top.get(0).rank()).isEqualTo(1);
        assertThat(top.get(0).userId()).isEqualTo(1L);
        assertThat(top.get(0).displayName()).isEqualTo("小柯");
        assertThat(top.get(0).verified()).isTrue();
        assertThat(top.get(0).score()).isEqualTo(120);
        assertThat(top.get(2).displayName()).isEqualTo("用户77");
        assertThat(top.get(2).verified()).isFalse();
    }

    @Test
    @DisplayName("周期榜：读增量存储、名次连续编号，缺失用户同样兜底")
    void periodLeaderboardReadsStore() {
        store.increment(2L, 30, NOW);
        store.increment(1L, 30, NOW);
        store.increment(404L, 12, NOW);

        List<LeaderboardEntryView> week = service.top(LeaderboardPeriod.WEEK, 10);

        assertThat(week).hasSize(3);
        assertThat(week).extracting(LeaderboardEntryView::rank).containsExactly(1, 2, 3);
        assertThat(week.get(0).score()).isEqualTo(30);
        assertThat(week.get(2).userId()).isEqualTo(404L);
        assertThat(week.get(2).displayName()).isEqualTo("用户404");
    }

    @Test
    @DisplayName("榜单条数：请求超过 100 时按 100 截断，请求为 0 时返回空榜")
    void leaderboardLimitIsCapped() {
        for (long userId = 1; userId <= 130; userId++) {
            store.increment(userId, (int) userId, NOW);
        }

        assertThat(service.top(LeaderboardPeriod.MONTH, 1000)).hasSize(100);
        assertThat(service.top(LeaderboardPeriod.MONTH, 0)).isEmpty();
        assertThat(service.top(LeaderboardPeriod.ALL, 0)).isEmpty();
    }

    private ReputationAccount account(long userId) {
        return accounts.findByUserId(userId).orElseThrow();
    }
}
