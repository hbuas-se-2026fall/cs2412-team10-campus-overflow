import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Me } from '../types';
import { AdminPage } from './AdminPage';

const h = vi.hoisted(() => ({
  me: null as Me | null,
  adminUsers: vi.fn(),
  verifyUser: vi.fn(),
  changeUserRole: vi.fn(),
  createStaff: vi.fn(),
  reconciliation: vi.fn(),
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
    adminUsers: h.adminUsers,
    verifyUser: h.verifyUser,
    changeUserRole: h.changeUserRole,
    createStaff: h.createStaff,
    reconciliation: h.reconciliation,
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

const ADMIN: Me = {
  ...STUDENT,
  id: 1,
  username: 'admin01',
  displayName: '系统管理员',
  role: 'ADMIN',
};

const pendingUser = {
  id: 5,
  maskedUsername: '20****1',
  displayName: '小红',
  role: 'STUDENT' as const,
  verified: false,
  college: '计算机学院',
  className: '计科2301',
  createdAt: '2026-12-15T04:00:00Z',
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AdminPage />
    </QueryClientProvider>,
  );
}

describe('AdminPage 管理后台', () => {
  beforeEach(() => {
    h.me = ADMIN;
    h.adminUsers.mockReset();
    h.verifyUser.mockReset();
    h.changeUserRole.mockReset();
    h.createStaff.mockReset();
    h.reconciliation.mockReset();
    h.adminUsers.mockResolvedValue({ items: [pendingUser], total: 1, page: 1, size: 10 });
    h.reconciliation.mockResolvedValue([]);
  });

  it('FE-56 非管理员访问只看到无权提示，且不发起管理接口请求', () => {
    h.me = STUDENT;
    renderPage();

    expect(screen.getByText('仅管理员可访问该页面。')).toBeInTheDocument();
    expect(h.adminUsers).not.toHaveBeenCalled();
    expect(h.reconciliation).not.toHaveBeenCalled();
  });

  it('FE-57 待认证列表展示脱敏账号，可通过认证并切换角色', async () => {
    const user = userEvent.setup();
    h.verifyUser.mockResolvedValue(undefined);
    h.changeUserRole.mockResolvedValue(undefined);

    renderPage();

    expect(await screen.findByText('20****1')).toBeInTheDocument();
    expect(h.adminUsers).toHaveBeenCalledWith({ verified: false, page: 1, size: 10 });

    await user.click(screen.getByRole('button', { name: '通过认证' }));
    await waitFor(() => expect(h.verifyUser).toHaveBeenCalledWith(5));

    await user.selectOptions(screen.getByLabelText('调整 小红 的角色'), 'TA');
    await waitFor(() => expect(h.changeUserRole).toHaveBeenCalledWith(5, 'TA'));
  });

  it('FE-58 切换到已认证页签后按 verified=true 重新查询', async () => {
    const user = userEvent.setup();
    h.adminUsers.mockResolvedValue({
      items: [{ ...pendingUser, verified: true }],
      total: 1,
      page: 1,
      size: 10,
    });

    renderPage();
    await screen.findByText('20****1');
    await user.click(screen.getByRole('button', { name: '已认证' }));

    await waitFor(() =>
      expect(h.adminUsers).toHaveBeenCalledWith({ verified: true, page: 1, size: 10 }),
    );
  });

  it('FE-59 创建教职工账号：空字段与短密码在本地拦截，合法后提交', async () => {
    const user = userEvent.setup();
    h.createStaff.mockResolvedValue({ id: 30 });

    renderPage();
    await screen.findByText('20****1');

    await user.click(screen.getByRole('button', { name: '创建账号' }));
    expect(await screen.findByText('工号、昵称、邮箱与初始密码均不能为空')).toBeInTheDocument();
    expect(h.createStaff).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('工号'), ' T9001 ');
    await user.type(screen.getByLabelText('昵称'), '李老师');
    await user.type(screen.getByLabelText('校园邮箱'), 't9001@campus.edu');
    await user.type(screen.getByLabelText(/初始密码/), 'short');
    await user.click(screen.getByRole('button', { name: '创建账号' }));
    expect(await screen.findByText('初始密码至少 8 位')).toBeInTheDocument();
    expect(h.createStaff).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(/初始密码/));
    await user.type(screen.getByLabelText(/初始密码/), 'Campus2026');
    await user.selectOptions(screen.getByLabelText('角色'), 'TEACHER');
    await user.type(screen.getByLabelText(/学院/), '计算机学院');
    await user.click(screen.getByRole('button', { name: '创建账号' }));

    await waitFor(() =>
      expect(h.createStaff).toHaveBeenCalledWith({
        username: 'T9001',
        displayName: '李老师',
        email: 't9001@campus.edu',
        password: 'Campus2026',
        role: 'TEACHER',
        college: '计算机学院',
      }),
    );
  });

  it('FE-60 声誉账本对账：一致时提示无异常，不一致时列出差额', async () => {
    h.reconciliation.mockResolvedValueOnce([]);
    const { unmount } = renderPage();

    expect(await screen.findByText('账本一致，未发现异常账户。')).toBeInTheDocument();
    unmount();

    h.reconciliation.mockResolvedValueOnce([{ userId: 5, accountReputation: 10, ledgerSum: 6 }]);
    renderPage();

    expect(await screen.findByText('10')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('4')).toHaveClass('delta-minus');
  });
});
