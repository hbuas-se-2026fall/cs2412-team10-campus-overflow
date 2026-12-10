package com.campusoverflow.identity.application;

import com.campusoverflow.identity.domain.User;
import com.campusoverflow.identity.domain.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class IdentityApiImplTest {

    @Mock
    private UserRepository users;

    @InjectMocks
    private IdentityApiImpl identityApiImpl;

    @Test
    void shouldCoverFindUser() {
        // 模拟存在的情况
        User mockUser = mock(User.class);
        when(users.findById(1L)).thenReturn(Optional.of(mockUser));
        identityApiImpl.findUser(1L);

        // 模拟不存在的情况
        when(users.findById(2L)).thenReturn(Optional.empty());
        identityApiImpl.findUser(2L);
    }
}