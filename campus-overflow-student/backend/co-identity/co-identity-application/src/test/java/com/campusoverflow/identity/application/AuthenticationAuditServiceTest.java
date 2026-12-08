package com.campusoverflow.identity.application;

import com.campusoverflow.shared.audit.AuditTrail;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthenticationAuditServiceTest {

    @Mock
    private AuditTrail audit;

    @InjectMocks
    private AuthenticationAuditService authAuditService;

    @Test
    void shouldRecordLoginSuccess() {
        // 调用成功登录的方法
        authAuditService.loginSucceeded(1L, "student_test");

        // 验证 audit.record 被调用了，覆盖掉那两行红色代码
        verify(audit, times(1)).record(eq("LOGIN_SUCCESS"), eq(1L), eq("USER"), eq("1"), anyString());
    }

    @Test
    void shouldRecordLoginFailure() {
        // 调用失败登录的方法
        authAuditService.loginFailed("student_test", "密码错误");

        // 验证 audit.record 被调用了
        verify(audit, times(1)).record(eq("LOGIN_FAILURE"), isNull(), eq("USER"), isNull(), anyString());
    }
}