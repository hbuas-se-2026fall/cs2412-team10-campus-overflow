import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LeaderboardPage } from './LeaderboardPage';

const h = vi.hoisted(() => ({ leaderboard: vi.fn() }));

vi.mock('../api', () => ({
  api: { leaderboard: h.leaderboard },
}));

const rows = [
  { rank: 1, userId: 4, displayName: '小明', verified: true, score: 120 },
  { rank: 2, userId: 5, displayName: '小红', verified: false, score: 80 },
];

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LeaderboardPage />
    </QueryClientProvider>,
  );
}

describe('LeaderboardPage 排行榜', () => {
  beforeEach(() => {
    h.leaderboard.mockReset();
  });

  it('FE-48 默认加载本周榜，切换周期后按新周期重新请求', async () => {
    const user = userEvent.setup();
    h.leaderboard.mockResolvedValue(rows);

    renderPage();

    expect(await screen.findByText('小明')).toBeInTheDocument();
    expect(h.leaderboard).toHaveBeenCalledWith('week');
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('80')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '本月' }));

    await waitFor(() => expect(h.leaderboard).toHaveBeenCalledWith('month'));
  });

  it('FE-49 空榜展示周期无数据提示', async () => {
    h.leaderboard.mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText('这个周期还没有数据。')).toBeInTheDocument();
  });

  it('FE-50 加载失败展示错误与重试，重试成功后渲染表格', async () => {
    const user = userEvent.setup();
    h.leaderboard.mockRejectedValueOnce(new Error('排行榜服务异常')).mockResolvedValueOnce(rows);

    renderPage();

    expect(await screen.findByText(/加载失败：排行榜服务异常/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '重试' }));

    expect(await screen.findByText('小明')).toBeInTheDocument();
  });
});
