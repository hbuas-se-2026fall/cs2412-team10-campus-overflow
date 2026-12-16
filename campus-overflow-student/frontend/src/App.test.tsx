import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './App';

/**
 * 只把 useAuth 换成可控状态，App / RequireAuth / 各页面都用真实实现：
 * 断言的是「守卫本身的行为」，而不是被 mock 掉的守卫。
 */
const h = vi.hoisted(() => ({
  auth: {
    me: null as null | Record<string, unknown>,
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  },
  unreadCount: vi.fn(async () => 0),
}));

vi.mock('./auth', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => h.auth,
}));

// 页面外壳会拉未读数；不打真实网络，避免用例出现与主题无关的 4xx 噪声。
vi.mock('./api', () => ({
  ApiError: class ApiError extends Error {},
  api: { unreadCount: h.unreadCount, ask: vi.fn() },
}));

const ME = {
  id: 1,
  username: '2023001',
  displayName: '李同学',
  email: '2023001@campus.edu',
  role: 'STUDENT',
  verified: true,
  courses: [],
};

function renderAt(path: string) {
  window.history.pushState({}, '', path);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
}

describe('RequireAuth 路由守卫', () => {
  beforeEach(() => {
    h.auth.me = null;
    h.auth.loading = false;
    h.unreadCount.mockResolvedValue(0);
  });

  it('FE-22 未登录访问 /questions/new 时跳转登录页，且不渲染受保护内容', async () => {
    renderAt('/questions/new');

    expect(await screen.findByLabelText('学号 / 工号')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '提出一个问题' })).not.toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
  });

  it('FE-23 登录态仍在加载时显示「加载中…」，不提前跳转也不放行', () => {
    h.auth.loading = true;
    renderAt('/questions/new');

    expect(screen.getByText('加载中…')).toBeInTheDocument();
    expect(screen.queryByLabelText('学号 / 工号')).not.toBeInTheDocument();
    // 关键：加载期不能把尚未确认的用户踢去登录页，否则刷新即被登出
    expect(window.location.pathname).toBe('/questions/new');
  });

  it('FE-24 已登录时放行，渲染受保护页面', async () => {
    h.auth.me = ME;
    renderAt('/questions/new');

    // 路由级懒加载：页面 chunk 异步解析完成后才出现标题
    expect(await screen.findByRole('heading', { name: '提出一个问题' })).toBeInTheDocument();
  });
});
