package com.campusoverflow.identity.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.campusoverflow.identity.api.event.UserRegisteredEvent;
import com.campusoverflow.identity.domain.PasswordHasher;
import com.campusoverflow.identity.domain.User;
import com.campusoverflow.identity.domain.UserRepository;
import com.campusoverflow.shared.audit.AuditTrail;
import com.campusoverflow.shared.domain.BusinessRuleException;
import com.campusoverflow.shared.domain.ConflictException;
import com.campusoverflow.shared.domain.DomainException;
import com.campusoverflow.shared.event.IntegrationEvent;
import com.campusoverflow.shared.event.IntegrationEventPublisher;
import com.campusoverflow.shared.page.PageRequest;
import com.campusoverflow.shared.page.PageResult;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * US-001 注册验收（T-003）：成功注册与异常路径。
 * <p>覆盖：注册成功后的身份默认值、事件与审计契约；学号/昵称/邮箱三类唯一性冲突；
 * 学号、昵称、邮箱、口令四类格式与强度校验的错误码。</p>
 */
class US001RegisterAcceptanceTest {

    private static final Instant NOW = Instant.parse("2026-09-08T02:00:00Z");
    private static final String PASSWORD = "campus2026";

    private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    private final InMemoryUsers users = new InMemoryUsers();
    private final FakeHasher hasher = new FakeHasher();
    private final RecordingEvents events = new RecordingEvents();
    private final RecordingAudit audit = new RecordingAudit();

    private UserRegistrationService service;

    @BeforeEach
    void setUp() {
        service = new UserRegistrationService(users, hasher, events, audit, clock);
    }

    @Test
    @DisplayName("正常路径：注册成功返回用户编号，落库为待认证的学生")
    void registerSucceeds() {
        long id = service.register(cmd("2024111336", "江思达", "jiangsida@campus.edu"));

        User saved = users.findById(id).orElseThrow();
        assertThat(saved.username()).isEqualTo("2024111336");
        assertThat(saved.displayName()).isEqualTo("江思达");
        assertThat(saved.email()).isEqualTo("jiangsida@campus.edu");
        assertThat(saved.role().name()).isEqualTo("STUDENT");
        assertThat(saved.verified()).isFalse();
        assertThat(saved.canLogin()).isTrue();
        assertThat(saved.passwordHash()).isEqualTo("hash:" + PASSWORD);
    }

    @Test
    @DisplayName("事件契约：注册成功发布 UserRegisteredEvent，携带编号、昵称与角色")
    void registerPublishesRegisteredEvent() {
        long id = service.register(cmd("2024111336", "江思达", "jiangsida@campus.edu"));

        List<UserRegisteredEvent> published = events.ofType(UserRegisteredEvent.class);
        assertThat(published).hasSize(1);
        assertThat(published.get(0).userId()).isEqualTo(id);
        assertThat(published.get(0).displayName()).isEqualTo("江思达");
        assertThat(published.get(0).role().name()).isEqualTo("STUDENT");
    }

    @Test
    @DisplayName("审计与脱敏：注册留痕 USER_REGISTERED，学号只保留首 4 位与末 2 位")
    void registerIsAuditedWithMaskedAccount() {
        service.register(cmd("2024111336", "江思达", "jiangsida@campus.edu"));

        assertThat(audit.actions).containsExactly("USER_REGISTERED");
        assertThat(audit.details).containsExactly("2024****36");
    }

    @Test
    @DisplayName("异常路径：学号已注册返回 ID-2001")
    void duplicateUsernameRejected() {
        service.register(cmd("2024111336", "江思达", "jiangsida@campus.edu"));

        assertThatThrownBy(() -> service.register(cmd("2024111336", "江思达二", "other@campus.edu")))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).code()).isEqualTo("ID-2001"));
    }

    @Test
    @DisplayName("异常路径：昵称已被占用返回 ID-2002")
    void duplicateDisplayNameRejected() {
        service.register(cmd("2024111336", "江思达", "jiangsida@campus.edu"));

        assertThatThrownBy(() -> service.register(cmd("2024111337", "江思达", "another@campus.edu")))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).code()).isEqualTo("ID-2002"));
    }

    @Test
    @DisplayName("异常路径：邮箱已被使用返回 ID-2003")
    void duplicateEmailRejected() {
        service.register(cmd("2024111336", "江思达", "jiangsida@campus.edu"));

        assertThatThrownBy(() -> service.register(cmd("2024111337", "江思达二", "jiangsida@campus.edu")))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).code()).isEqualTo("ID-2003"));
    }

    @Test
    @DisplayName("异常路径：口令过短或不含数字返回 ID-1004")
    void weakPasswordRejected() {
        assertThatThrownBy(() -> service.register(cmd("2024111336", "江思达", "jiangsida@campus.edu", "Ab1")))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).code()).isEqualTo("ID-1004"));

        assertThatThrownBy(() ->
                service.register(cmd("2024111336", "江思达", "jiangsida@campus.edu", "abcdefghijkl")))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).code()).isEqualTo("ID-1004"));
    }

    @Test
    @DisplayName("异常路径：学号格式不合法返回 ID-1001，昵称与邮箱格式不合法分别返回 ID-1002、ID-1003")
    void malformedIdentityFieldsRejected() {
        assertThatThrownBy(() -> service.register(cmd("2024-11-13", "江思达", "jiangsida@campus.edu")))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).code()).isEqualTo("ID-1001"));

        assertThatThrownBy(() -> service.register(cmd("2024111336", "@江 思达", "jiangsida@campus.edu")))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).code()).isEqualTo("ID-1002"));

        assertThatThrownBy(() -> service.register(cmd("2024111336", "江思达", "jiangsida.campus.edu")))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).code()).isEqualTo("ID-1003"));
    }

    @Test
    @DisplayName("异常路径：校验失败时不写库、不发事件、不留审计")
    void failedRegistrationLeavesNoTrace() {
        assertThatThrownBy(() -> service.register(cmd("20a", "江思达", "jiangsida@campus.edu")));

        assertThat(users.size()).isZero();
        assertThat(events.published).isEmpty();
        assertThat(audit.actions).isEmpty();
    }

    private static RegisterUserCommand cmd(String username, String displayName, String email) {
        return cmd(username, displayName, email, PASSWORD);
    }

    private static RegisterUserCommand cmd(String username, String displayName, String email, String password) {
        return new RegisterUserCommand(username, displayName, email, password, "计算机工程学院", "计科2024-1班");
    }

    // ---- 测试替身 ----

    static class InMemoryUsers implements UserRepository {
        private final Map<Long, User> store = new LinkedHashMap<>();
        private final AtomicLong sequence = new AtomicLong();

        int size() {
            return store.size();
        }

        @Override
        public Optional<User> findById(long id) {
            return Optional.ofNullable(store.get(id));
        }

        @Override
        public Optional<User> findByUsername(String username) {
            return store.values().stream().filter(u -> u.username().equals(username)).findFirst();
        }

        @Override
        public Optional<User> findByDisplayName(String displayName) {
            return store.values().stream().filter(u -> u.displayName().equals(displayName)).findFirst();
        }

        @Override
        public boolean existsByUsername(String username) {
            return findByUsername(username).isPresent();
        }

        @Override
        public boolean existsByDisplayName(String displayName) {
            return findByDisplayName(displayName).isPresent();
        }

        @Override
        public boolean existsByEmail(String email) {
            return store.values().stream().anyMatch(u -> u.email().equals(email));
        }

        @Override
        public List<User> findAllById(Collection<Long> ids) {
            return ids.stream().map(store::get).filter(java.util.Objects::nonNull).toList();
        }

        @Override
        public PageResult<User> findByVerified(boolean verified, PageRequest page) {
            List<User> matched = store.values().stream().filter(u -> u.verified() == verified).toList();
            int from = page.offset();
            int to = Math.min(from + page.size(), matched.size());
            return new PageResult<>(from >= matched.size() ? List.of() : matched.subList(from, to),
                    matched.size(), page.page(), page.size());
        }

        @Override
        public User save(User user) {
            if (user.id() == null) {
                user.assignId(sequence.incrementAndGet());
            }
            store.put(user.id(), user);
            return user;
        }
    }

    static class FakeHasher implements PasswordHasher {
        @Override
        public String hash(String raw) {
            return "hash:" + raw;
        }

        @Override
        public boolean matches(String raw, String hash) {
            return hash.equals("hash:" + raw);
        }
    }

    static class RecordingEvents implements IntegrationEventPublisher {
        final List<IntegrationEvent> published = new ArrayList<>();

        @Override
        public void publish(IntegrationEvent event) {
            published.add(event);
        }

        <T extends IntegrationEvent> List<T> ofType(Class<T> type) {
            return published.stream().filter(type::isInstance).map(type::cast).toList();
        }
    }

    static class RecordingAudit implements AuditTrail {
        final List<String> actions = new ArrayList<>();
        final List<String> details = new ArrayList<>();

        @Override
        public void record(String action, Long actorId, String targetType, String targetId, String detail) {
            actions.add(action);
            details.add(detail);
        }
    }
}
