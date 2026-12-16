import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ReputationPage } from './ReputationPage';

const h = vi.hoisted(() => ({
  reputation: vi.fn(),
  ledger: vi.fn(),
}));

vi.mock('../auth', () => ({
  useAuth: () => ({
    me: { id: 4, username: '2023001', displayName: '小明', role: 'STUDENT' },
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('../api', () => ({
  api: { reputation: h.reputation, ledger: h.ledger },
}));

const profile = {
  userId: 4,
  displayName: '小明',
  reputation: 12,
  availablePoints: 30,
  frozenPoints: 5,
  badges: [
    {
      code: 'FIRST_ANSWER',
      name: '初出茅庐',
      description: '完成第一次回答',
      awardedAt: '2026-12-10T00:00:00Z',
    },
  ],
};

const ledgerItems = [
  {
    id: 1,
    reason: 'ANSWER_ACCEPTED',
    reasonLabel: '回答被采纳',
    delta: 10,
    refType: 'ANSWER',
    refId: 3,
    createdAt: '2026-12-15T04:00:00Z',
  },
  {
    id: 2,
    reason: 'BOUNTY_CREATED',
    reasonLabel: '发起悬赏',
    delta: -5,
    refType: 'QUESTION',
    refId: 8,
    createdAt: '2026-12-14T04:00:00Z',
  },
];

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ReputationPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ReputationPage 声誉流水', () => {
  beforeEach(() => {
    h.reputation.mockReset();
    h.ledger.mockReset();
    h.reputation.mockResolvedValue(profile);
    h.ledger.mockResolvedValue({ items: ledgerItems, total: 2, page: 1, size: 10 });
  });

  it('FE-61 展示声誉摘要与账本流水（正负变动、原因与关联对象）', async () => {
    renderPage();

    expect(await screen.findByText('小明')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('初出茅庐')).toBeInTheDocument();

    expect(await screen.findByText('+10')).toHaveClass('delta-plus');
    expect(screen.getByText('-5')).toHaveClass('delta-minus');
    expect(screen.getByText('回答被采纳')).toBeInTheDocument();
    expect(screen.getByText('ANSWER #3')).toBeInTheDocument();
    expect(h.ledger).toHaveBeenCalledWith(4, 1, 10);
  });

  it('FE-62 流水加载失败不影响声誉摘要，重试后恢复', async () => {
    const user = userEvent.setup();
    h.ledger
      .mockRejectedValueOnce(new Error('账本暂时不可用'))
      .mockResolvedValueOnce({ items: ledgerItems, total: 2, page: 1, size: 10 });

    renderPage();

    expect(await screen.findByText(/流水加载失败：账本暂时不可用/)).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText('回答被采纳')).toBeInTheDocument();
  });

  it('FE-63 流水分页：点击下一页请求第 2 页', async () => {
    const user = userEvent.setup();
    h.ledger.mockResolvedValue({ items: ledgerItems, total: 15, page: 1, size: 10 });

    renderPage();

    expect(await screen.findByText('回答被采纳')).toBeInTheDocument();
    expect(screen.getByText('第 1 / 2 页（共 15 条）')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '下一页' }));

    await waitFor(() => expect(h.ledger).toHaveBeenLastCalledWith(4, 2, 10));
  });

  it('FE-64 无流水时展示空态', async () => {
    h.ledger.mockResolvedValue({ items: [], total: 0, page: 1, size: 10 });

    renderPage();

    expect(await screen.findByText('暂无流水记录。')).toBeInTheDocument();
  });

  it('FE-65 声誉档案加载失败展示错误与重试', async () => {
    const user = userEvent.setup();
    h.reputation.mockRejectedValueOnce(new Error('用户不存在')).mockResolvedValueOnce(profile);

    renderPage();

    expect(await screen.findByText(/加载失败：用户不存在/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '重试' }));

    expect(await screen.findByText('小明')).toBeInTheDocument();
  });
});
