package com.campusoverflow.identity.application;

import com.campusoverflow.identity.domain.*;
import com.campusoverflow.shared.domain.ConflictException;
import com.campusoverflow.shared.domain.ForbiddenException;
import com.campusoverflow.shared.domain.NotFoundException;
import com.campusoverflow.shared.security.Actor;
import com.campusoverflow.shared.security.Role;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CourseServiceTest {

    @Mock
    private CourseRepository courses;
    @Mock
    private UserRepository users;
    @Mock
    private Clock clock;

    @InjectMocks
    private CourseService courseService;

    // ================= create 方法测试 =================

    @Test
    void shouldCreateCourseSuccessfully() {
        // 【修复】直接用真实的 Actor 对象，赋予 TEACHER 权限
        Actor teacher = new Actor(1L, "张老师", Role.TEACHER);

        CreateCourseCommand cmd = mock(CreateCourseCommand.class);
        when(cmd.code()).thenReturn("CS101");
        when(cmd.name()).thenReturn("Java开发");
        when(cmd.term()).thenReturn("2026F");
        Course mockCourse = mock(Course.class);

        when(mockCourse.id()).thenReturn(100L);

        when(clock.instant()).thenReturn(Instant.now());
        when(courses.existsByCodeAndTerm("CS101", "2026F")).thenReturn(false);
        when(courses.save(any(Course.class))).thenReturn(mockCourse);

        long id = courseService.create(teacher, cmd);

        assertEquals(100L, id);
        verify(courses, times(1)).saveMember(any(CourseMember.class));
    }

    @Test
    void shouldThrowExceptionWhenCreateDuplicateCourse() {
        Actor teacher = new Actor(1L, "张老师", Role.TEACHER);

        CreateCourseCommand cmd = mock(CreateCourseCommand.class);
        when(cmd.code()).thenReturn("CS101");
        when(cmd.name()).thenReturn("Java开发");
        when(cmd.term()).thenReturn("2026F");

        when(clock.instant()).thenReturn(Instant.now());
        when(courses.existsByCodeAndTerm("CS101", "2026F")).thenReturn(true);

        assertThrows(ConflictException.class, () -> courseService.create(teacher, cmd));
    }

    // ================= join 方法测试 =================

    @Test
    void shouldJoinCourseSuccessfully() {
        Actor student = new Actor(2L, "李学生", Role.STUDENT);

        Course mockCourse = mock(Course.class);
        when(courses.findById(1L)).thenReturn(Optional.of(mockCourse));
        when(courses.findMember(1L, 2L)).thenReturn(Optional.empty());

        courseService.join(student, 1L);

        verify(courses, times(1)).saveMember(any(CourseMember.class));
    }

    @Test
    void shouldThrowExceptionWhenJoinAlreadyJoined() {
        Actor student = new Actor(2L, "李学生", Role.STUDENT);

        Course mockCourse = mock(Course.class);
        when(courses.findById(1L)).thenReturn(Optional.of(mockCourse));
        when(courses.findMember(1L, 2L)).thenReturn(Optional.of(mock(CourseMember.class)));

        assertThrows(ConflictException.class, () -> courseService.join(student, 1L));
    }

    // ================= assignRole 方法测试 =================

    @Test
    void shouldAssignRoleSuccessfully() {
        Actor admin = new Actor(9L, "系统管理员", Role.ADMIN);

        Course mockCourse = mock(Course.class);
        CourseMember mockMember = mock(CourseMember.class);

        when(courses.findById(1L)).thenReturn(Optional.of(mockCourse));
        when(courses.findMember(1L, 2L)).thenReturn(Optional.of(mockMember));

        courseService.assignRole(admin, 1L, 2L, CourseRole.TEACHER);

        verify(mockMember, times(1)).changeRole(CourseRole.TEACHER);
        verify(courses, times(1)).saveMember(mockMember);
    }

    @Test
    void shouldThrowExceptionWhenAssignRoleWithoutPermission() {
        Actor student = new Actor(3L, "越权学生", Role.STUDENT);

        Course mockCourse = mock(Course.class);
        when(mockCourse.teacherId()).thenReturn(1L); // 真实老师是1L
        when(courses.findById(1L)).thenReturn(Optional.of(mockCourse));

        assertThrows(ForbiddenException.class, () -> courseService.assignRole(student, 1L, 2L, CourseRole.TEACHER));
    }

    @Test
    void shouldThrowExceptionWhenAssignRoleUserNotFound() {
        Actor admin = new Actor(9L, "系统管理员", Role.ADMIN);

        Course mockCourse = mock(Course.class);
        when(courses.findById(1L)).thenReturn(Optional.of(mockCourse));
        when(courses.findMember(1L, 2L)).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class, () -> courseService.assignRole(admin, 1L, 2L, CourseRole.TEACHER));
    }

    // ================= 查询方法测试 =================

    @Test
    void shouldListAllAndCoverNullActor() {
        Course mockCourse = mock(Course.class);
        when(mockCourse.teacherId()).thenReturn(1L);
        when(mockCourse.id()).thenReturn(100L);
        when(courses.findAll()).thenReturn(List.of(mockCourse));

        User mockUser = mock(User.class);
        when(mockUser.id()).thenReturn(1L);
        when(mockUser.displayName()).thenReturn("老师");
        when(users.findAllById(any())).thenReturn(List.of(mockUser));

        List<CourseView> views = courseService.listAll(null);
        assertNotNull(views);
    }

    @Test
    void shouldListAllAndCoverWithActor() {
        Actor student = new Actor(2L, "李学生", Role.STUDENT);

        Course mockCourse = mock(Course.class);
        when(mockCourse.teacherId()).thenReturn(1L);
        when(mockCourse.id()).thenReturn(100L);
        when(courses.findAll()).thenReturn(List.of(mockCourse));

        CourseMember mockMember = mock(CourseMember.class);
        when(mockMember.courseId()).thenReturn(100L);
        when(mockMember.role()).thenReturn(CourseRole.STUDENT);
        when(courses.findMembershipsOfUser(2L)).thenReturn(List.of(mockMember));

        User mockUser = mock(User.class);
        when(mockUser.id()).thenReturn(1L);
        when(mockUser.displayName()).thenReturn("老师");
        when(users.findAllById(any())).thenReturn(List.of(mockUser));

        courseService.listAll(student);
    }

    @Test
    void shouldListMyCourses() {
        CourseMember mockMember = mock(CourseMember.class);
        when(mockMember.courseId()).thenReturn(1L);
        when(mockMember.role()).thenReturn(CourseRole.STUDENT);
        when(courses.findMembershipsOfUser(2L)).thenReturn(List.of(mockMember));

        Course mockCourse = mock(Course.class);
        when(mockCourse.id()).thenReturn(1L);
        when(mockCourse.teacherId()).thenReturn(3L);
        when(courses.findAll()).thenReturn(List.of(mockCourse));

        courseService.myCourses(2L);
    }

    @Test
    void shouldListMembers() {
        Course mockCourse = mock(Course.class);
        when(courses.findById(1L)).thenReturn(Optional.of(mockCourse));

        CourseMember mockMember = mock(CourseMember.class);
        when(mockMember.userId()).thenReturn(10L);
        when(mockMember.role()).thenReturn(CourseRole.STUDENT);
        when(courses.findMembers(1L)).thenReturn(List.of(mockMember));

        when(users.findAllById(any())).thenReturn(Collections.emptyList());

        courseService.members(1L);
    }
}