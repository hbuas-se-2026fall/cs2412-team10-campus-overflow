import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Me } from '../types';
import { CoursesPage } from './CoursesPage';

const h = vi.hoisted(() => ({
  me: null as Me | null,
  courses: vi.fn(),
  myCourses: vi.fn(),
  courseMembers: vi.fn(),
  joinCourse: vi.fn(),
  createCourse: vi.fn(),
  assignMemberRole: vi.fn(),
}));

vi.mock('../auth', () => ({
  useAuth: () => ({ me: h.me, loading: false, login: vi.fn(), logout: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('../api', () => ({
  ApiError: class ApiError extends Error {
    code = '';
    status = 0;
  },
  api: {
    courses: h.courses,
    myCourses: h.myCourses,
    courseMembers: h.courseMembers,
    joinCourse: h.joinCourse,
    createCourse: h.createCourse,
    assignMemberRole: h.assignMemberRole,
  },
}));

const STUDENT: Me = {
  id: 4,
  username: '2023001',
  displayName: '小明',
  email: '2023001@campus.edu',
  role: 'STUDENT',
  verified: true,
  courses: [],
};

const TEACHER: Me = { ...STUDENT, id: 2, username: 'T001', displayName: '王老师', role: 'TEACHER' };

const dataStructures = {
  id: 1,
  code: 'CS2001',
  name: '数据结构',
  term: '2026-2027-1',
  teacherId: 2,
  teacherName: '王老师',
  myRole: null as 'STUDENT' | 'TA' | 'TEACHER' | null,
};

const software = {
  id: 5,
  code: 'CS2412',
  name: '软件工程',
  term: '2026-2027-1',
  teacherId: 2,
  teacherName: '王老师',
  myRole: 'STUDENT' as 'STUDENT' | 'TA' | 'TEACHER' | null,
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CoursesPage />
    </QueryClientProvider>,
  );
}

describe('CoursesPage 课程中心', () => {
  beforeEach(() => {
    h.me = null;
    h.courses.mockReset();
    h.myCourses.mockReset();
    h.courseMembers.mockReset();
    h.joinCourse.mockReset();
    h.createCourse.mockReset();
    h.assignMemberRole.mockReset();
    h.courses.mockResolvedValue([dataStructures, software]);
    h.myCourses.mockResolvedValue([]);
  });

  it('FE-51 未登录时展示课程列表但提示登录后可加入，且不显示新建课程', async () => {
    renderPage();

    expect(await screen.findByText('数据结构')).toBeInTheDocument();
    expect(screen.getByText('登录后可加入')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '新建课程' })).not.toBeInTheDocument();
    expect(h.myCourses).not.toHaveBeenCalled();
  });

  it('FE-52 学生点击加入课程后调用接口，并失效课程与我的课程缓存', async () => {
    const user = userEvent.setup();
    h.me = STUDENT;
    h.joinCourse.mockResolvedValue(undefined);

    renderPage();

    await user.click(await screen.findByRole('button', { name: '加入课程' }));

    await waitFor(() => expect(h.joinCourse).toHaveBeenCalledWith(1));
    await waitFor(() => expect(h.courses.mock.calls.length).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(h.myCourses.mock.calls.length).toBeGreaterThanOrEqual(2));
  });

  it('FE-53 教师新建课程：空字段先拦截，补齐后提交并展示新课程成员', async () => {
    const user = userEvent.setup();
    h.me = TEACHER;
    h.courses
      .mockResolvedValueOnce([dataStructures])
      .mockResolvedValue([
        dataStructures,
        { ...software, id: 9, name: '编译原理', code: 'CS3001' },
      ]);
    h.createCourse.mockResolvedValue({ id: 9 });
    h.courseMembers.mockResolvedValue([]);

    renderPage();

    expect(await screen.findByRole('heading', { name: '新建课程' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '创建课程' }));
    expect(await screen.findByText('课程代码、课程名称与学期均不能为空')).toBeInTheDocument();
    expect(h.createCourse).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('课程代码'), ' CS3001 ');
    await user.type(screen.getByLabelText('课程名称'), '编译原理');
    await user.type(screen.getByLabelText('学期'), '2026-2027-1');
    await user.click(screen.getByRole('button', { name: '创建课程' }));

    await waitFor(() =>
      expect(h.createCourse).toHaveBeenCalledWith({
        code: 'CS3001',
        name: '编译原理',
        term: '2026-2027-1',
      }),
    );
    expect(await screen.findByRole('heading', { name: '课程成员 · 编译原理' })).toBeInTheDocument();
    await waitFor(() => expect(h.courseMembers).toHaveBeenCalledWith(9));
  });

  it('FE-54 课程教师可查看成员并调整角色', async () => {
    const user = userEvent.setup();
    h.me = TEACHER;
    h.courses.mockResolvedValue([{ ...dataStructures, myRole: 'TEACHER' }]);
    h.courseMembers.mockResolvedValue([
      { userId: 5, displayName: '小红', role: 'STUDENT' },
      { userId: 6, displayName: '小刚', role: 'TA' },
    ]);
    h.assignMemberRole.mockResolvedValue(undefined);

    renderPage();

    await user.click(await screen.findByRole('button', { name: '查看成员' }));

    expect(await screen.findByRole('heading', { name: '课程成员 · 数据结构' })).toBeInTheDocument();
    const select = await screen.findByLabelText('调整 小红 的角色');
    await user.selectOptions(select, 'TA');

    await waitFor(() => expect(h.assignMemberRole).toHaveBeenCalledWith(1, 5, 'TA'));
  });

  it('FE-55 非课程教师只能看到成员角色文字，不能调整', async () => {
    const user = userEvent.setup();
    h.me = STUDENT;
    h.courses.mockResolvedValue([{ ...dataStructures, myRole: 'STUDENT' }]);
    h.courseMembers.mockResolvedValue([{ userId: 5, displayName: '小红', role: 'TA' }]);

    renderPage();

    await user.click(await screen.findByRole('button', { name: '查看成员' }));

    expect(await screen.findByText('小红')).toBeInTheDocument();
    expect(screen.queryByLabelText('调整 小红 的角色')).not.toBeInTheDocument();
    expect(screen.getByText('助教')).toBeInTheDocument();
  });
});
