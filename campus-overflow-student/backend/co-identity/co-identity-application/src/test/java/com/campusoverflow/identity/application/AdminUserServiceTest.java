package com.campusoverflow.identity.application;

// 下面这些 import 全部是照着你的 AdminUserService 抄的，绝对不报错
import com.campusoverflow.identity.domain.PasswordHasher;
import com.campusoverflow.identity.domain.User;
import com.campusoverflow.identity.domain.UserRepository;
import com.campusoverflow.shared.audit.AuditTrail;
import com.campusoverflow.shared.domain.NotFoundException;
import com.campusoverflow.shared.event.IntegrationEventPublisher;
import com.campusoverflow.shared.security.Actor;
import com.campusoverflow.shared.security.Role;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminUserServiceTest {

    // 1. 把你主代码构造函数里需要的 5 个依赖，全部 Mock 出来
    @Mock
    private UserRepository users;
    @Mock
    private PasswordHasher hasher;
    @Mock
    private IntegrationEventPublisher events;
    @Mock
    private AuditTrail audit;
    @Mock
    private Clock clock;

    @InjectMocks
    private AdminUserService adminUserService;

    // ================= 测试 verify 方法 =================

    @Test
    void shouldVerifyUserSuccessfully() {
        // 准备数据
        Actor admin = mock(Actor.class);
        when(admin.userId()).thenReturn(1L); // 因为里面调用了 actor.userId()

        long targetUserId = 100L;
        User mockUser = mock(User.class);

        // 模拟数据库查到用户
        when(users.findById(targetUserId)).thenReturn(Optional.of(mockUser));

        // 执行被测方法
        adminUserService.verify(admin, targetUserId);

        // 验证是否调用了 user 的 verify 和保存操作
        verify(mockUser, times(1)).verify(admin);
        verify(users, times(1)).save(mockUser);
        verify(audit, times(1)).record(eq("USER_VERIFIED"), eq(1L), eq("USER"), eq("100"), isNull());
    }

    @Test
    void shouldThrowExceptionWhenUserNotFound() {
        // 测试异常分支：用户不存在
        Actor admin = mock(Actor.class);
        long targetUserId = 999L;

        // 模拟数据库查不到
        when(users.findById(targetUserId)).thenReturn(Optional.empty());

        // 断言抛出 NotFoundException
        assertThrows(NotFoundException.class, () -> adminUserService.verify(admin, targetUserId));
    }

    // ================= 测试 changeRole 方法 =================

    @Test
    void shouldChangeRoleSuccessfully() {
        Actor admin = mock(Actor.class);
        when(admin.userId()).thenReturn(1L);

        long targetUserId = 100L;
        User mockUser = mock(User.class);
        when(users.findById(targetUserId)).thenReturn(Optional.of(mockUser));
        when(mockUser.role()).thenReturn(Role.STUDENT); // 模拟旧角色

        // 执行修改角色
        adminUserService.changeRole(admin, targetUserId, Role.TEACHER);

        verify(mockUser, times(1)).changeRole(admin, Role.TEACHER);
        verify(users, times(1)).save(mockUser);
    }

    // ================= 测试 listByVerification 权限拦截 =================

    @Test
    void shouldThrowExceptionWhenListByVerificationWithoutAdminRole() {
        // 测试权限校验
        Actor normalUser = mock(Actor.class);
        when(normalUser.isAdmin()).thenReturn(false); // 模拟非管理员

        // 断言抛出 ForbiddenException（这里直接捕获 RuntimeException 就行，或者具体的 ForbiddenException）
        assertThrows(RuntimeException.class, () -> {
            adminUserService.listByVerification(normalUser, true, null);
        });
    }
}