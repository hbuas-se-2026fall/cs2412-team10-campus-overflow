package com.campusoverflow.identity.application;

import com.campusoverflow.identity.domain.*;
import com.campusoverflow.shared.domain.NotFoundException;
import com.campusoverflow.shared.page.PageRequest;
import com.campusoverflow.shared.page.PageResult;
import com.campusoverflow.shared.security.Actor;
import com.campusoverflow.shared.security.Role;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CoverageFillerTest {

    @Mock private UserRepository users;
    @Mock private CourseRepository courses;
    @Mock private CourseService courseService;
    @Mock private PasswordHasher hasher;
    @Mock private com.campusoverflow.shared.audit.AuditTrail audit;
    @Mock private com.campusoverflow.shared.event.IntegrationEventPublisher events;
    @Mock private Clock clock;

    @InjectMocks private IdentityApiImpl identityApiImpl;
    @InjectMocks private UserQueryService userQueryService;
    @InjectMocks private AdminUserService adminUserService;

    // ================== 补全 UserView 和 AdminUserService.listByVerification ==================
    @Test
    void shouldCoverListByVerification() {
        Actor admin = new Actor(1L, "管理员", Role.ADMIN);
        PageRequest page = mock(PageRequest.class);

        User mockUser = mock(User.class);
        when(mockUser.id()).thenReturn(2L);
        when(mockUser.username()).thenReturn("student123");
        when(mockUser.displayName()).thenReturn("张三");
        when(mockUser.role()).thenReturn(Role.STUDENT);
        when(mockUser.verified()).thenReturn(true);
        when(mockUser.college()).thenReturn("计算机");
        when(mockUser.className()).thenReturn("1班");

        // Mock 分页返回值
        PageResult<User> pageResult = new PageResult<>(List.of(mockUser), 1L, 1, 10);
        when(users.findByVerified(true, page)).thenReturn(pageResult);

        // 执行，这会触发 toView 方法，从而覆盖 UserView 的构造
        PageResult<UserView> result = adminUserService.listByVerification(admin, true, page);

        assertEquals(1, result.items().size());
        assertEquals("张三", result.items().get(0).displayName());
    }

    // ================== 补全 CreateStaffCommand 和 AdminUserService.createStaff ==================
    @Test
    void shouldCoverCreateStaff() {
        Actor admin = new Actor(1L, "管理员", Role.ADMIN);
        // 直接用真实的 record 构造 CreateStaffCommand
        CreateStaffCommand cmd = new CreateStaffCommand("newteacher", "李老师", "li@edu.cn", "Password123", Role.TEACHER, "软件学院");

        when(hasher.hash("Password123")).thenReturn("hashed_pwd");
        when(clock.instant()).thenReturn(java.time.Instant.now());

        // 确保没有重复
        when(users.existsByUsername("newteacher")).thenReturn(false);
        when(users.existsByDisplayName("李老师")).thenReturn(false);
        when(users.existsByEmail("li@edu.cn")).thenReturn(false);

        // 模拟保存
        User savedUser = mock(User.class);
        when(savedUser.id()).thenReturn(100L);
        when(savedUser.username()).thenReturn("newteacher");
        when(savedUser.displayName()).thenReturn("李老师");
        when(savedUser.role()).thenReturn(Role.TEACHER);
        when(users.save(any(User.class))).thenReturn(savedUser);

        // 执行
        long id = adminUserService.createStaff(admin, cmd);

        assertEquals(100L, id);
        verify(events, times(1)).publish(any());
        verify(audit, times(1)).record(eq("STAFF_CREATED"), anyLong(), anyString(), anyString(), anyString());
    }

    // ================== UserQueryService 覆盖率补齐 ==================
    @Test
    void shouldCoverUserQueryService() {
        when(users.findById(99L)).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> userQueryService.me(99L));

        User mockUser = mock(User.class);
        when(users.findById(1L)).thenReturn(Optional.of(mockUser));
        when(courseService.myCourses(1L)).thenReturn(Collections.emptyList());

        assertNotNull(userQueryService.me(1L));
    }

    // ================== IdentityApiImpl 覆盖率补齐 ==================
    @Test
    void shouldCoverIdentityApiImpl() {
        User mockUser = mock(User.class);
        when(mockUser.id()).thenReturn(1L);
        when(mockUser.displayName()).thenReturn("测试用户");
        when(mockUser.role()).thenReturn(Role.STUDENT);
        when(mockUser.verified()).thenReturn(true);
        when(mockUser.college()).thenReturn("计算机学院");

        Course mockCourse = mock(Course.class);
        when(mockCourse.id()).thenReturn(1L);
        when(mockCourse.code()).thenReturn("CS101");
        when(mockCourse.name()).thenReturn("Java开发");
        when(mockCourse.term()).thenReturn("2026F");
        when(mockCourse.teacherId()).thenReturn(100L);

        when(users.findById(1L)).thenReturn(Optional.of(mockUser));
        when(users.findById(2L)).thenReturn(Optional.empty());
        assertTrue(identityApiImpl.findUser(1L).isPresent());
        assertTrue(identityApiImpl.findUser(2L).isEmpty());

        assertTrue(identityApiImpl.findUsers(null).isEmpty());
        assertTrue(identityApiImpl.findUsers(Collections.emptyList()).isEmpty());
        when(users.findAllById(any())).thenReturn(List.of(mockUser));
        assertFalse(identityApiImpl.findUsers(List.of(1L, 1L)).isEmpty());

        when(users.findByDisplayName("测试用户")).thenReturn(Optional.of(mockUser));
        when(users.findByDisplayName("不存在")).thenReturn(Optional.empty());
        assertTrue(identityApiImpl.findByDisplayName("测试用户").isPresent());
        assertTrue(identityApiImpl.findByDisplayName("不存在").isEmpty());

        when(courses.findById(1L)).thenReturn(Optional.of(mockCourse));
        when(courses.findById(2L)).thenReturn(Optional.empty());
        assertTrue(identityApiImpl.findCourse(1L).isPresent());
        assertTrue(identityApiImpl.findCourse(2L).isEmpty());
    }

    @Test
    void shouldCoverCanManageCourseBranches() {
        User adminUser = mock(User.class);
        when(adminUser.role()).thenReturn(Role.ADMIN);

        User teacherUser = mock(User.class);
        when(teacherUser.role()).thenReturn(Role.TEACHER);

        User studentUser = mock(User.class);
        when(studentUser.role()).thenReturn(Role.STUDENT);

        CourseMember managerMember = mock(CourseMember.class);
        CourseRole managerRole = mock(CourseRole.class);
        when(managerRole.canManage()).thenReturn(true);
        when(managerMember.role()).thenReturn(managerRole);

        when(users.findById(99L)).thenReturn(Optional.empty());
        assertFalse(identityApiImpl.canManageCourse(99L, 1L));

        when(users.findById(1L)).thenReturn(Optional.of(adminUser));
        assertTrue(identityApiImpl.canManageCourse(1L, 1L));

        when(users.findById(2L)).thenReturn(Optional.of(teacherUser));
        assertTrue(identityApiImpl.canManageCourse(2L, null));

        when(users.findById(3L)).thenReturn(Optional.of(studentUser));
        assertFalse(identityApiImpl.canManageCourse(3L, null));

        when(users.findById(3L)).thenReturn(Optional.of(studentUser));
        when(courses.findMember(1L, 3L)).thenReturn(Optional.of(managerMember));
        assertTrue(identityApiImpl.canManageCourse(3L, 1L));

        when(courses.findMember(2L, 3L)).thenReturn(Optional.empty());
        assertFalse(identityApiImpl.canManageCourse(3L, 2L));
    }
}