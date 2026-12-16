import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LoginPage } from './LoginPage';

const h = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
}));

vi.mock('../auth', () => ({
  useAuth: () => ({
    me: null,
    loading: false,
    login: h.login,
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('../api', () => ({
  ApiError: class ApiError extends Error {},
  api: { register: h.register },
}));

/** 用 / 路由作为「已跳走」的探针：登录成功后 navigate('/') 会渲染它。 */
function renderLogin(state?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<p>首页占位</p>} />
        <Route path="/questions/new" element={<p>提问页占位</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

/** 登录态下两个按钮都叫「登录」（页签 + 提交），提交按钮排在最后。 */
const submitButton = () => screen.getAllByRole('button', { name: '登录' }).at(-1)!;

async function fillCredentials(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('学号 / 工号'), '2023001');
  await user.type(screen.getByLabelText('密码'), 'Campus2026');
}

describe('LoginPage', () => {
  beforeEach(() => {
    h.login.mockReset();
    h.register.mockReset();
  });

  it('FE-25 登录失败时展示后端提示，且不跳转', async () => {
    const user = userEvent.setup();
    h.login.mockRejectedValueOnce(new Error('学号或密码错误'));
    renderLogin();

    await fillCredentials(user);
    await user.click(submitButton());

    expect(await screen.findByText('学号或密码错误')).toBeInTheDocument();
    expect(screen.queryByText('首页占位')).not.toBeInTheDocument();
  });

  it('FE-26 登录成功后跳转首页', async () => {
    const user = userEvent.setup();
    h.login.mockResolvedValueOnce(undefined);
    renderLogin();

    await fillCredentials(user);
    await user.click(submitButton());

    expect(await screen.findByText('首页占位')).toBeInTheDocument();
    expect(h.login).toHaveBeenCalledWith('2023001', 'Campus2026');
  });

  it('FE-27 注册模式补齐四项资料，先注册再登录', async () => {
    const user = userEvent.setup();
    h.register.mockResolvedValueOnce({ id: 2 });
    h.login.mockResolvedValueOnce(undefined);
    renderLogin();

    await user.click(screen.getByRole('button', { name: '注册' }));

    // 注册比登录多要四个字段：缺任何一个后端都会 400，故逐个填
    expect(screen.getByLabelText('昵称')).toBeInTheDocument();
    expect(screen.getByLabelText('校园邮箱')).toBeInTheDocument();
    expect(screen.getByLabelText('学院')).toBeInTheDocument();
    expect(screen.getByLabelText('班级')).toBeInTheDocument();

    await fillCredentials(user);
    await user.type(screen.getByLabelText('昵称'), '李同学');
    await user.type(screen.getByLabelText('校园邮箱'), '2023001@campus.edu');
    await user.type(screen.getByLabelText('学院'), '计算机学院');
    await user.type(screen.getByLabelText('班级'), '计科2301');

    await user.click(screen.getByRole('button', { name: '注册并登录' }));

    expect(await screen.findByText('首页占位')).toBeInTheDocument();
    expect(h.register).toHaveBeenCalledWith({
      username: '2023001',
      password: 'Campus2026',
      displayName: '李同学',
      email: '2023001@campus.edu',
      college: '计算机学院',
      className: '计科2301',
    });
    // 顺序不能反：先建账号拿到 id，再用同一组凭据登录
    expect(h.register.mock.invocationCallOrder[0]!).toBeLessThan(
      h.login.mock.invocationCallOrder[0]!,
    );
  });

  it('FE-28 被路由守卫拦截后，登录成功回到来源页面', async () => {
    const user = userEvent.setup();
    h.login.mockResolvedValueOnce(undefined);
    renderLogin({ from: '/questions/new' });

    await fillCredentials(user);
    await user.click(submitButton());

    expect(await screen.findByText('提问页占位')).toBeInTheDocument();
    expect(screen.queryByText('首页占位')).not.toBeInTheDocument();
  });

  it('FE-28b 来源不是站内路径时忽略，避免开放重定向', async () => {
    const user = userEvent.setup();
    h.login.mockResolvedValueOnce(undefined);
    renderLogin({ from: '//evil.example.com/phish' });

    await fillCredentials(user);
    await user.click(submitButton());

    expect(await screen.findByText('首页占位')).toBeInTheDocument();
  });

  it('FE-28c 密码框不回显明文', () => {
    renderLogin();

    expect(screen.getByLabelText('密码')).toHaveAttribute('type', 'password');
  });
});
