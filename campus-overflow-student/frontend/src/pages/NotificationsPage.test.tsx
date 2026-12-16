import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationsPage } from './NotificationsPage';

const h = vi.hoisted(() => ({
  notifications: vi.fn(),
  readNotification: vi.fn(),
  readAll: vi.fn(),
}));

vi.mock('../api', () => ({
  api: {
    notifications: h.notifications,
    readNotification: h.readNotification,
    readAll: h.readAll,
  },
}));

const unreadNotice = {
  id: 1,
  type: 'ANSWER',
  title: '有人回答了你的问题',
  link: '/questions/1',
  read: false,
  invalidated: false,
  createdAt: '2026-12-15T04:00:00Z',
};

const readNotice = {
  ...unreadNotice,
  id: 2,
  type: 'ACCEPT',
  title: '你的回答被采纳了',
  link: '/questions/1',
  read: true,
  createdAt: '2026-12-15T03:00:00Z',
};

const deletedNotice = {
  ...unreadNotice,
  id: 3,
  type: 'COMMENT',
  title: '关联问题已删除的通知',
  link: null,
  invalidated: true,
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <NotificationsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('NotificationsPage 通知已读', () => {
  beforeEach(() => {
    h.notifications.mockReset();
    h.readNotification.mockReset();
    h.readAll.mockReset();
  });

  it('FE-43 展示通知列表与未读标记，点击未读通知调用单条已读', async () => {
    const user = userEvent.setup();
    h.notifications.mockResolvedValue({
      items: [unreadNotice, readNotice],
      total: 2,
      page: 1,
      size: 10,
    });
    h.readNotification.mockResolvedValue(undefined);

    renderPage();

    const unreadLink = await screen.findByRole('link', { name: unreadNotice.title });
    expect(screen.getByLabelText('未读')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: readNotice.title })).toBeInTheDocument();
    expect(h.notifications).toHaveBeenCalledWith(1, 10);

    await user.click(unreadLink);

    await waitFor(() => expect(h.readNotification).toHaveBeenCalledWith(1));
    // 已读成功后列表与未读角标都要失效重取
    await waitFor(() => expect(h.notifications).toHaveBeenCalledTimes(2));
  });

  it('FE-44 「全部标记为已读」调用批量接口并刷新列表', async () => {
    const user = userEvent.setup();
    h.notifications.mockResolvedValue({
      items: [unreadNotice],
      total: 1,
      page: 1,
      size: 10,
    });
    h.readAll.mockResolvedValue({ updated: 1 });

    renderPage();

    await user.click(await screen.findByRole('button', { name: '全部标记为已读' }));

    await waitFor(() => expect(h.readAll).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(h.notifications).toHaveBeenCalledTimes(2));
  });

  it('FE-45 关联问题已删除的通知不渲染跳转链接，但仍可标记已读', async () => {
    const user = userEvent.setup();
    h.notifications.mockResolvedValue({
      items: [deletedNotice],
      total: 1,
      page: 1,
      size: 10,
    });
    h.readNotification.mockResolvedValue(undefined);

    renderPage();

    expect(await screen.findByText(deletedNotice.title)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '标记已读' }));

    await waitFor(() => expect(h.readNotification).toHaveBeenCalledWith(3));
  });

  it('FE-46 列表加载失败展示错误与重试，重试成功后恢复', async () => {
    const user = userEvent.setup();
    h.notifications
      .mockRejectedValueOnce(new Error('服务暂时不可用'))
      .mockResolvedValueOnce({ items: [readNotice], total: 1, page: 1, size: 10 });

    renderPage();

    expect(await screen.findByText(/加载失败：服务暂时不可用/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '重试' }));

    expect(await screen.findByRole('link', { name: readNotice.title })).toBeInTheDocument();
  });

  it('FE-47 没有通知时展示空态，批量已读按钮禁用', async () => {
    h.notifications.mockResolvedValue({ items: [], total: 0, page: 1, size: 10 });

    renderPage();

    expect(await screen.findByText('暂无通知。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '全部标记为已读' })).toBeDisabled();
  });
});
