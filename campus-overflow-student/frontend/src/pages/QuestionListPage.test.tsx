import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import QuestionListPage from './QuestionListPage';

const h = vi.hoisted(() => ({
  questions: vi.fn(),
  search: vi.fn(),
  popularTags: vi.fn(),
}));

vi.mock('../api', () => ({
  api: { questions: h.questions, search: h.search, popularTags: h.popularTags },
}));

const listQuestion = {
  id: 20,
  title: '线程池的 corePoolSize 满了之后新任务会去哪里？',
  excerpt: '是先排队还是先扩到最大线程数？',
  tags: ['java', '操作系统'],
  courseId: 1,
  author: { id: 5, displayName: '小红', role: 'STUDENT', verified: true },
  score: 0,
  answerCount: 0,
  viewCount: 2,
  accepted: false,
  createdAt: '2026-12-15T04:10:39Z',
};

const searchQuestion = {
  ...listQuestion,
  id: 19,
  title: '红黑树插入后为什么要向上回溯？',
  excerpt: '插入 12 之后根节点变红，向上调整了两次才恢复平衡。',
  tags: ['数据结构', '红黑树'],
  bountyOpen: false,
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <QuestionListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('QuestionListPage 搜索', () => {
  beforeEach(() => {
    h.questions.mockReset();
    h.search.mockReset();
    h.popularTags.mockReset();
    h.popularTags.mockResolvedValue([]);
  });

  it('FE-29 关键词为空时加载普通问题列表', async () => {
    h.questions.mockResolvedValueOnce({ items: [listQuestion], total: 1, page: 1, size: 20 });
    renderPage();

    expect(await screen.findByText(listQuestion.title)).toBeInTheDocument();
    expect(h.questions).toHaveBeenCalledWith(1);
    expect(screen.getByLabelText('搜索问题')).toBeInTheDocument();
  });

  it('FE-30 提交关键词后调用全文检索接口并展示搜索结果', async () => {
    const user = userEvent.setup();
    h.questions.mockResolvedValueOnce({ items: [listQuestion], total: 1, page: 1, size: 20 });
    h.search.mockResolvedValueOnce({ items: [searchQuestion], total: 1, page: 1, size: 20 });
    renderPage();

    await screen.findByText(listQuestion.title);
    await user.type(screen.getByLabelText('搜索问题'), ' 红黑树 ');
    await user.click(screen.getByRole('button', { name: '搜索' }));

    await waitFor(() =>
      expect(h.search).toHaveBeenCalledWith('红黑树', { sort: 'relevance', page: 1 }),
    );
    expect(await screen.findByText(searchQuestion.title)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('关键词「红黑树」共找到 1 条结果');
    expect(screen.queryByText(listQuestion.title)).not.toBeInTheDocument();
  });

  it('FE-31 搜索无结果时给出提示，清除后恢复全部问题', async () => {
    const user = userEvent.setup();
    h.questions.mockResolvedValue({ items: [listQuestion], total: 1, page: 1, size: 20 });
    h.search.mockResolvedValueOnce({ items: [], total: 0, page: 1, size: 20 });
    renderPage();

    await screen.findByText(listQuestion.title);
    await user.type(screen.getByLabelText('搜索问题'), '不存在的关键词');
    await user.click(screen.getByRole('button', { name: '搜索' }));

    expect(await screen.findByText(/没有找到与「不存在的关键词」匹配的问题/)).toBeInTheDocument();
    expect(h.search).toHaveBeenCalledWith('不存在的关键词', { sort: 'relevance', page: 1 });

    await user.click(screen.getByRole('button', { name: '清除搜索条件' }));

    expect(await screen.findByText(listQuestion.title)).toBeInTheDocument();
    expect(screen.getByLabelText('搜索问题')).toHaveValue('');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
