import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { QuestionDetail } from '../types';
import { EditQuestionPage } from './EditQuestionPage';

const h = vi.hoisted(() => ({
  question: vi.fn(),
  updateQuestion: vi.fn(),
}));

vi.mock('../api', () => ({
  ApiError: class ApiError extends Error {
    code = '';
    status = 0;
  },
  api: {
    question: h.question,
    updateQuestion: h.updateQuestion,
  },
}));

function detail(overrides: Partial<QuestionDetail> = {}): QuestionDetail {
  return {
    id: 4,
    title: '红黑树插入后为什么需要向上回溯两次？',
    body: '这是原始正文，长度足够用于编辑测试。',
    bodyHtml: '<p>这是原始正文，长度足够用于编辑测试。</p>',
    tags: ['数据结构', '红黑树'],
    course: { id: 1, code: 'CS2001', name: '数据结构' },
    author: { id: 4, displayName: '小明', role: 'STUDENT', verified: true },
    score: 0,
    answerCount: 0,
    viewCount: 1,
    myVote: 0,
    createdAt: '2026-12-15T04:00:00Z',
    permissions: { canEdit: true, canDelete: true, canAccept: false, canManage: false },
    comments: [],
    answers: [],
    ...overrides,
  };
}

function renderEdit() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/questions/4/edit']}>
        <Routes>
          <Route path="/questions/:id/edit" element={<EditQuestionPage />} />
          <Route path="/questions/:id" element={<div>问题详情页</div>} />
          <Route path="/questions" element={<div>问题列表页</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('EditQuestionPage 编辑问题页', () => {
  beforeEach(() => {
    h.question.mockReset();
    h.updateQuestion.mockReset();
  });

  it('FE-41 预填原标题/正文/标签，保存后调用更新接口并回到详情页', async () => {
    const user = userEvent.setup();
    h.question.mockResolvedValue(detail());
    h.updateQuestion.mockResolvedValueOnce(undefined);

    renderEdit();

    const titleInput = await screen.findByDisplayValue('红黑树插入后为什么需要向上回溯两次？');
    expect(screen.getByDisplayValue('这是原始正文，长度足够用于编辑测试。')).toBeInTheDocument();
    expect(screen.getByDisplayValue('数据结构 红黑树')).toBeInTheDocument();
    expect(screen.getByText(/所属课程：数据结构/)).toBeInTheDocument();

    await user.clear(titleInput);
    await user.type(titleInput, '红黑树插入后需要回溯两次的原因与证明');
    await user.click(screen.getByRole('button', { name: '保存修改' }));

    await waitFor(() =>
      expect(h.updateQuestion).toHaveBeenCalledWith(4, {
        title: '红黑树插入后需要回溯两次的原因与证明',
        body: '这是原始正文，长度足够用于编辑测试。',
        tags: ['数据结构', '红黑树'],
      }),
    );
    expect(await screen.findByText('问题详情页')).toBeInTheDocument();
  });

  it('FE-42 非作者且非管理者访问时显示无权限，不渲染保存按钮', async () => {
    h.question.mockResolvedValue(
      detail({
        permissions: { canEdit: false, canDelete: false, canAccept: false, canManage: false },
      }),
    );

    renderEdit();

    expect(await screen.findByText('无法编辑该问题')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '保存修改' })).not.toBeInTheDocument();
  });

  it('FE-43 管理者（课程教师/助教）也可进入编辑页', async () => {
    h.question.mockResolvedValue(
      detail({
        permissions: { canEdit: false, canDelete: true, canAccept: true, canManage: true },
      }),
    );

    renderEdit();

    expect(await screen.findByRole('button', { name: '保存修改' })).toBeInTheDocument();
  });

  it('FE-44 标题不合规时前端拦截，不调用更新接口', async () => {
    const user = userEvent.setup();
    h.question.mockResolvedValue(detail());

    renderEdit();

    const titleInput = await screen.findByDisplayValue('红黑树插入后为什么需要向上回溯两次？');
    await user.clear(titleInput);
    await user.type(titleInput, '太短');
    await user.click(screen.getByRole('button', { name: '保存修改' }));

    expect(await screen.findByText('标题至少 10 字，请把问题说具体')).toBeInTheDocument();
    expect(h.updateQuestion).not.toHaveBeenCalled();
  });
});
