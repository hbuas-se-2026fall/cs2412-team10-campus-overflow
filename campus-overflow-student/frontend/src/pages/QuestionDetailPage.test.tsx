import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Me, QuestionDetail } from '../types';
import { QuestionDetailPage } from './QuestionDetailPage';

const h = vi.hoisted(() => ({
  me: null as Me | null,
  question: vi.fn(),
  related: vi.fn(),
  deleteAnswer: vi.fn(),
  vote: vi.fn(),
  bounty: vi.fn(),
  accept: vi.fn(),
  endorse: vi.fn(),
  answer: vi.fn(),
  comment: vi.fn(),
}));

vi.mock('../auth', () => ({
  useAuth: () => ({
    me: h.me,
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('../api', () => ({
  ApiError: class ApiError extends Error {
    code = '';
    status = 0;
  },
  api: {
    question: h.question,
    related: h.related,
    deleteAnswer: h.deleteAnswer,
    vote: h.vote,
    bounty: h.bounty,
    accept: h.accept,
    endorse: h.endorse,
    answer: h.answer,
    comment: h.comment,
  },
}));

const ADMIN: Me = {
  id: 1,
  username: 'admin01',
  displayName: '系统管理员',
  email: 'admin@campus.edu.cn',
  role: 'ADMIN',
  verified: true,
  courses: [],
};

const STUDENT: Me = { ...ADMIN, id: 4, username: '2023001', displayName: '小明', role: 'STUDENT' };

function answerDetail(canManage: boolean): QuestionDetail {
  return {
    id: 4,
    title: '演示素材：此问题下有一条待下架的违规回答',
    body: '这是为现场演示准备的素材问题。',
    bodyHtml: '<p>这是为现场演示准备的素材问题。</p>',
    tags: ['数据结构'],
    course: { id: 1, code: 'CS2001', name: '数据结构' },
    author: { id: 4, displayName: '小明', role: 'STUDENT', verified: true },
    score: 0,
    answerCount: 1,
    viewCount: 1,
    myVote: 0,
    createdAt: '2026-12-15T04:00:00Z',
    permissions: { canEdit: false, canDelete: false, canAccept: false, canManage },
    comments: [],
    answers: [
      {
        id: 3,
        body: '【违规广告】加我微信代写作业、代考，价格私聊。',
        bodyHtml: '<p>【违规广告】加我微信代写作业、代考，价格私聊。</p>',
        author: { id: 5, displayName: '小红', role: 'STUDENT', verified: true },
        score: 0,
        accepted: false,
        myVote: 0,
        canEdit: false,
        createdAt: '2026-12-15T04:01:00Z',
        comments: [],
      },
    ],
  };
}

function renderDetail() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/questions/4']}>
        <Routes>
          <Route path="/questions/:id" element={<QuestionDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('QuestionDetailPage 管理员下架回答', () => {
  beforeEach(() => {
    h.me = null;
    h.question.mockReset();
    h.related.mockReset();
    h.deleteAnswer.mockReset();
    h.related.mockResolvedValue([]);
  });

  it('FE-32 管理员看到「下架回答」按钮，确认后调用删除接口', async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    h.me = ADMIN;
    h.question.mockResolvedValue(answerDetail(false));
    h.deleteAnswer.mockResolvedValueOnce(undefined);

    renderDetail();

    expect(await screen.findByText(/违规广告/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '下架回答' }));

    await waitFor(() => expect(h.deleteAnswer).toHaveBeenCalledWith(3));
    expect(confirmSpy).toHaveBeenCalledWith('确认下架该回答？下架后普通用户不可见。');
    confirmSpy.mockRestore();
  });

  it('FE-33 取消确认时不调用删除接口', async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    h.me = ADMIN;
    h.question.mockResolvedValue(answerDetail(false));

    renderDetail();

    await user.click(await screen.findByRole('button', { name: '下架回答' }));
    expect(h.deleteAnswer).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('FE-34 无管理权限的普通学生看不到「下架回答」按钮', async () => {
    h.me = STUDENT;
    h.question.mockResolvedValue(answerDetail(false));

    renderDetail();

    expect(await screen.findByText(/违规广告/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '下架回答' })).not.toBeInTheDocument();
  });
});
