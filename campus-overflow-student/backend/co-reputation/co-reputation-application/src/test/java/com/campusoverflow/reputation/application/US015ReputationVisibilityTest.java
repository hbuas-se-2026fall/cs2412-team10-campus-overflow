package com.campusoverflow.reputation.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.campusoverflow.reputation.domain.BadgeAward;
import com.campusoverflow.reputation.domain.BadgeType;
import com.campusoverflow.reputation.domain.LedgerEntry;
import com.campusoverflow.reputation.domain.ReputationAccount;
import com.campusoverflow.reputation.domain.ReputationReason;
import com.campusoverflow.shared.domain.DomainException;
import com.campusoverflow.shared.domain.ForbiddenException;
import com.campusoverflow.shared.page.PageRequest;
import com.campusoverflow.shared.page.PageResult;
import com.campusoverflow.shared.security.Actor;
import com.campusoverflow.shared.security.Role;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * US-015 声誉可见范围验收（T-026）：本人、同学、匿名、管理员四种视角下的字段可见性与流水权限。
 * <p>口径：声誉分与徽章属于公开信息；可用/冻结积分与流水属于个人数据，仅本人与管理员可见
 * （对应《个人信息保护法》最小化原则，见 ADR-004 声誉账本）。</p>
 */
class US015ReputationVisibilityTest {

    private static final Instant NOW = Instant.parse("2026-12-09T02:00:00Z");
    private static final long OWNER_ID = 1L;

    private final ReputationQueryServiceTest.InMemoryAccounts accounts =
            new ReputationQueryServiceTest.InMemoryAccounts();
    private final ReputationQueryServiceTest.InMemoryLedger ledger =
            new ReputationQueryServiceTest.InMemoryLedger();
    private final ReputationQueryServiceTest.InMemoryBadges badges =
            new ReputationQueryServiceTest.InMemoryBadges();
    private final ReputationQueryServiceTest.FakeIdentity identity =
            new ReputationQueryServiceTest.FakeIdentity()
                    .withUser(OWNER_ID, "江思达", Role.STUDENT)
                    .withUser(2L, "何欣怡", Role.STUDENT)
                    .withUser(9L, "管理员", Role.ADMIN);

    private final Actor owner = new Actor(OWNER_ID, "江思达", Role.STUDENT);
    private final Actor classmate = new Actor(2L, "何欣怡", Role.STUDENT);
    private final Actor admin = new Actor(9L, "管理员", Role.ADMIN);

    private ReputationQueryService service;

    @BeforeEach
    void setUp() {
        service = new ReputationQueryService(accounts, ledger, badges, identity);
        accounts.add(ReputationAccount.reconstitute(OWNER_ID, 150, 80, 20, 0));
        badges.award(new BadgeAward(OWNER_ID, BadgeType.REPUTATION_100, NOW));
        ledger.append(LedgerEntry.of(OWNER_ID, "evt-1", ReputationReason.ANSWER_ACCEPTED, 10, "ANSWER", 5, NOW));
    }

    @Test
    @DisplayName("本人视角：可见声誉、可用积分、冻结积分与徽章")
    void ownerSeesEverything() {
        ReputationProfileView view = service.profile(OWNER_ID, owner);

        assertThat(view.reputation()).isEqualTo(150);
        assertThat(view.availablePoints()).isEqualTo(80);
        assertThat(view.frozenPoints()).isEqualTo(20);
        assertThat(view.badges()).extracting(ReputationProfileView.BadgeView::code)
                .containsExactly("REPUTATION_100");
    }

    @Test
    @DisplayName("同学视角：只看到声誉分与徽章，积分字段为 null 而不是 0")
    void classmateSeesPublicFieldsOnly() {
        ReputationProfileView view = service.profile(OWNER_ID, classmate);

        assertThat(view.displayName()).isEqualTo("江思达");
        assertThat(view.reputation()).isEqualTo(150);
        assertThat(view.badges()).hasSize(1);
        assertThat(view.availablePoints()).isNull();
        assertThat(view.frozenPoints()).isNull();
    }

    @Test
    @DisplayName("匿名视角：与同学一致，不因未登录而报错")
    void anonymousSeesPublicFieldsOnly() {
        ReputationProfileView view = service.profile(OWNER_ID, null);

        assertThat(view.reputation()).isEqualTo(150);
        assertThat(view.availablePoints()).isNull();
        assertThat(view.frozenPoints()).isNull();
    }

    @Test
    @DisplayName("管理员视角：为纠纷处理与对账开放积分字段")
    void adminSeesPoints() {
        ReputationProfileView view = service.profile(OWNER_ID, admin);

        assertThat(view.availablePoints()).isEqualTo(80);
        assertThat(view.frozenPoints()).isEqualTo(20);
    }

    @Test
    @DisplayName("流水：本人可分页查看，条目携带原因与关联对象")
    void ownerSeesLedger() {
        PageResult<LedgerEntryView> page = service.ledger(OWNER_ID, owner, new PageRequest(1, 20));

        assertThat(page.total()).isEqualTo(1);
        LedgerEntryView entry = page.items().get(0);
        assertThat(entry.reason()).isEqualTo("ANSWER_ACCEPTED");
        assertThat(entry.reasonLabel()).isEqualTo("回答被采纳");
        assertThat(entry.delta()).isEqualTo(10);
        assertThat(entry.refType()).isEqualTo("ANSWER");
        assertThat(entry.refId()).isEqualTo(5);
    }

    @Test
    @DisplayName("流水：同学与匿名被拒绝，错误码 REP-3002")
    void othersCannotSeeLedger() {
        assertThatThrownBy(() -> service.ledger(OWNER_ID, classmate, new PageRequest(1, 20)))
                .isInstanceOf(ForbiddenException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).code()).isEqualTo("REP-3002"));

        assertThatThrownBy(() -> service.ledger(OWNER_ID, null, new PageRequest(1, 20)))
                .isInstanceOf(ForbiddenException.class);
    }

    @Test
    @DisplayName("流水：管理员可查看任意用户流水")
    void adminSeesLedger() {
        assertThat(service.ledger(OWNER_ID, admin, new PageRequest(1, 20)).total()).isEqualTo(1);
    }

    @Test
    @DisplayName("边界：账户尚未开立时返回零值公开档案，不抛异常")
    void missingAccountReturnsEmptyPublicProfile() {
        ReputationProfileView view = service.profile(999L, classmate);

        assertThat(view.reputation()).isZero();
        assertThat(view.badges()).isEmpty();
        assertThat(view.displayName()).isEqualTo("用户999");
        assertThat(view.availablePoints()).isNull();
    }
}
