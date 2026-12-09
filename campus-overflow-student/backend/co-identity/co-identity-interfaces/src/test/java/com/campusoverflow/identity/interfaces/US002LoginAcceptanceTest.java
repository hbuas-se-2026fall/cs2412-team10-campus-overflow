package com.campusoverflow.identity.interfaces;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.campusoverflow.identity.application.AuthenticationAuditService;
import com.campusoverflow.identity.application.LoginThrottle;
import com.campusoverflow.identity.application.MeView;
import com.campusoverflow.identity.application.UserQueryService;
import com.campusoverflow.identity.application.UserRegistrationService;
import com.campusoverflow.shared.audit.AuditTrail;
import com.campusoverflow.shared.security.Actor;
import com.campusoverflow.shared.security.ActorAware;
import com.campusoverflow.shared.security.Role;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.context.SecurityContextRepository;

/**
 * US-002 登录与退出验收（T-006）：登录失败路径、失败计数与限流、成功后的会话轮换与审计。
 * <p>登出由安全过滤链处理（POST /api/v1/auth/logout 使会话失效），本测试覆盖其依赖的会话与审计契约；
 * HTTP 层的 401/退出行为另见 Postman 集合与 CI 集成测试。</p>
 */
class US002LoginAcceptanceTest {

    private static final long USER_ID = 2024111336L;
    private static final String USERNAME = "2024111336";
    private static final String PASSWORD = "campus2026";

    private final FakeThrottle throttle = new FakeThrottle();
    private final RecordingAudit audit = new RecordingAudit();

    private AuthenticationManager authenticationManager;
    private SecurityContextRepository securityContextRepository;
    private UserQueryService userQuery;
    private HttpServletRequest request;
    private HttpServletResponse response;
    private HttpSession session;

    private AuthController controller;

    @BeforeEach
    void setUp() {
        authenticationManager = mock(AuthenticationManager.class);
        securityContextRepository = mock(SecurityContextRepository.class);
        userQuery = mock(UserQueryService.class);
        request = mock(HttpServletRequest.class);
        response = mock(HttpServletResponse.class);
        session = mock(HttpSession.class);
        when(request.getSession(false)).thenReturn(session);

        controller = new AuthController(mock(UserRegistrationService.class), userQuery, authenticationManager,
                securityContextRepository, throttle, new AuthenticationAuditService(audit));
    }

    @Test
    @DisplayName("失败路径：密码错误返回统一的「账号或密码错误」，不泄露账号是否存在")
    void wrongPasswordRejectedWithGenericMessage() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("Bad credentials"));

        assertThatThrownBy(() -> controller.login(new AuthController.LoginRequest(USERNAME, "wrong-pass1"),
                request, response))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("账号或密码错误");

        assertThat(throttle.failures).containsExactly(USERNAME);
        assertThat(audit.actions).containsExactly("LOGIN_FAILURE");
        assertThat(audit.details.get(0)).contains("2024****36").contains("BadCredentialsException");
        verify(securityContextRepository, never()).saveContext(any(), any(), any());
    }

    @Test
    @DisplayName("失败路径：账号不存在与密码错误一样按凭据失败处理")
    void unknownAccountRejectedSameWay() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("User not found"));

        assertThatThrownBy(() -> controller.login(new AuthController.LoginRequest("", "x"), request, response))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("账号或密码错误");

        assertThat(audit.actions).containsExactly("LOGIN_FAILURE");
    }

    @Test
    @DisplayName("限流：达到失败上限后直接锁定，不再调用认证管理器")
    void throttledAccountIsLocked() {
        throttle.blocked.add(USERNAME);

        assertThatThrownBy(() -> controller.login(new AuthController.LoginRequest(USERNAME, PASSWORD),
                request, response))
                .isInstanceOf(LockedException.class)
                .hasMessageContaining("登录失败次数过多");

        verify(authenticationManager, never()).authenticate(any());
        assertThat(throttle.failures).isEmpty();
        assertThat(audit.details.get(0)).contains("THROTTLED");
    }

    @Test
    @DisplayName("成功路径：返回当前用户资料，重置失败计数并轮换会话 ID")
    void successfulLoginRotatesSessionAndResetsThrottle() {
        Authentication auth = UsernamePasswordAuthenticationToken.authenticated(
                new FakePrincipal(new Actor(USER_ID, "江思达", Role.STUDENT)), null, List.of());
        when(authenticationManager.authenticate(any())).thenReturn(auth);
        MeView me = new MeView(USER_ID, USERNAME, "江思达", "jiangsida@campus.edu", Role.STUDENT, true,
                "计算机工程学院", "计科2024-1班", List.of());
        when(userQuery.me(USER_ID)).thenReturn(me);

        MeView result = controller.login(new AuthController.LoginRequest(USERNAME, PASSWORD), request, response);

        assertThat(result).isSameAs(me);
        assertThat(throttle.resets).containsExactly(USERNAME);
        assertThat(audit.actions).containsExactly("LOGIN_SUCCESS");
        assertThat(audit.details.get(0)).isEqualTo("2024****36");
        verify(request).changeSessionId();
        verify(securityContextRepository).saveContext(any(), any(), any());
    }

    @Test
    @DisplayName("成功路径：没有既有会话时不轮换会话 ID（新建会话由容器负责）")
    void successfulLoginWithoutExistingSessionSkipsRotation() {
        Authentication auth = UsernamePasswordAuthenticationToken.authenticated(
                new FakePrincipal(new Actor(USER_ID, "江思达", Role.STUDENT)), null, List.of());
        when(authenticationManager.authenticate(any())).thenReturn(auth);
        when(request.getSession(false)).thenReturn(null);
        when(userQuery.me(USER_ID)).thenReturn(mock(MeView.class));

        controller.login(new AuthController.LoginRequest(USERNAME, PASSWORD), request, response);

        verify(request, never()).changeSessionId();
        assertThat(throttle.resets).containsExactly(USERNAME);
    }

    // ---- 测试替身 ----

    /** 会话固定攻击防护所依赖的认证主体：只暴露 Actor。 */
    static class FakePrincipal implements java.security.Principal, ActorAware {
        private final Actor actor;

        FakePrincipal(Actor actor) {
            this.actor = actor;
        }

        @Override
        public Actor toActor() {
            return actor;
        }

        @Override
        public String getName() {
            return actor.displayName();
        }
    }

    static class FakeThrottle implements LoginThrottle {
        final Set<String> blocked = new HashSet<>();
        final List<String> failures = new ArrayList<>();
        final List<String> resets = new ArrayList<>();

        @Override
        public boolean isBlocked(String username) {
            return blocked.contains(username);
        }

        @Override
        public void recordFailure(String username) {
            failures.add(username);
        }

        @Override
        public void reset(String username) {
            resets.add(username);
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
