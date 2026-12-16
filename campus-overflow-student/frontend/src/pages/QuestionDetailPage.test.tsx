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
  deleteQuestion: vi.fn(),
  deleteAnswer: vi.fn(),
  updateAnswer: vi.fn(),
  vote: vi.fn(),
  bounty: vi.fn(),
  bountyOf: vi.fn(),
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
    deleteQuestion: h.deleteQuestion,
    deleteAnswer: h.deleteAnswer,
    updateAnswer: h.updateAnswer,
    vote: h.vote,
    bounty: h.bounty,
    bountyOf: h.bountyOf,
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
          <Route path="/questions/:id/edit" element={<div>编辑问题页</div>} />
          <Route path="/questions/:id" element={<QuestionDetailPage />} />
          <Route path="/questions" element={<div>问题列表页</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function authorDetail(overrides: Partial<QuestionDetail> = {}): QuestionDetail {
  const base = answerDetail(false);
  return {
    ...base,
    answerCount: 1,
    permissions: { canEdit: true, canDelete: true, canAccept: true, canManage: false },
    answers: [
      {
        id: 3,
        body: '这是我自己的回答，内容足够长。',
        bodyHtml: '<p>这是我自己的回答，内容足够长。</p>',
        author: { id: 4, displayName: '小明', role: 'STUDENT', verified: true },
        score: 0,
        accepted: false,
        myVote: 0,
        canEdit: true,
        createdAt: '2026-12-15T04:01:00Z',
        comments: [],
      },
    ],
    ...overrides,
  };
}

describe('QuestionDetailPage 管理员下架回答', () => {
  beforeEach(() => {
    h.me = null;
    h.question.mockReset();
    h.related.mockReset();
    h.deleteQuestion.mockReset();
    h.deleteAnswer.mockReset();
    h.updateAnswer.mockReset();
    h.bountyOf.mockReset();
    h.bounty.mockReset();
    h.bountyOf.mockResolvedValue(null);
    h.related.mockResolvedValue([]);
  });

  it('FE-32 管理员看到「下架回答」按钮，确认后调用删除接口', async () => {
    const user = userEvent.setup();
    h.me = ADMIN;
    h.question.mockResolvedValue(answerDetail(false));
    h.deleteAnswer.mockResolvedValueOnce(undefined);

    renderDetail();

    expect(await screen.findByText(/违规广告/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '下架回答' }));

    // 统一使用 antd Modal 确认：先出现弹窗与提示文案，再点确认才发请求
    expect(await screen.findByText('确认下架该回答？')).toBeInTheDocument();
    expect(screen.getByText('删除后普通用户不可见。')).toBeInTheDocument();
    expect(h.deleteAnswer).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '确认下架' }));
    await waitFor(() => expect(h.deleteAnswer).toHaveBeenCalledWith(3));
  });

  it('FE-33 取消确认时不调用删除接口', async () => {
    const user = userEvent.setup();
    h.me = ADMIN;
    h.question.mockResolvedValue(answerDetail(false));

    renderDetail();

    await user.click(await screen.findByRole('button', { name: '下架回答' }));
    expect(await screen.findByText('确认下架该回答？')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /取\s*消/ }));
    expect(h.deleteAnswer).not.toHaveBeenCalled();
  });

  it('FE-34 无管理权限的普通学生看不到「下架回答」按钮', async () => {
    h.me = STUDENT;
    h.question.mockResolvedValue(answerDetail(false));

    renderDetail();

    expect(await screen.findByText(/违规广告/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '下架回答' })).not.toBeInTheDocument();
  });
});

describe('QuestionDetailPage 作者自服务（编辑/删除）', () => {
  beforeEach(() => {
    h.me = null;
    h.question.mockReset();
    h.related.mockReset();
    h.deleteQuestion.mockReset();
    h.deleteAnswer.mockReset();
    h.updateAnswer.mockReset();
    h.bountyOf.mockReset();
    h.bounty.mockReset();
    h.bountyOf.mockResolvedValue(null);
    h.related.mockResolvedValue([]);
  });

  it('FE-35 提问者点击「编辑问题」进入编辑页', async () => {
    const user = userEvent.setup();
    h.me = STUDENT;
    h.question.mockResolvedValue(authorDetail());

    renderDetail();

    await user.click(await screen.findByRole('button', { name: '编辑问题' }));
    expect(await screen.findByText('编辑问题页')).toBeInTheDocument();
  });

  it('FE-36 无回答时提问者可删除自己的问题，确认后调用接口并回到列表', async () => {
    const user = userEvent.setup();
    h.me = STUDENT;
    h.question.mockResolvedValue(authorDetail({ answerCount: 0, answers: [] }));
    h.deleteQuestion.mockResolvedValueOnce(undefined);

    renderDetail();

    await user.click(await screen.findByRole('button', { name: '删除问题' }));
    expect(await screen.findByText('确认删除该问题？')).toBeInTheDocument();
    expect(screen.getByText('删除后普通用户不可见。')).toBeInTheDocument();
    expect(h.deleteQuestion).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '确认删除' }));
    await waitFor(() => expect(h.deleteQuestion).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('问题列表页')).toBeInTheDocument();
  });

  it('FE-37 已有回答时提问者的删除问题按钮禁用（与后端 QA-1009 一致）', async () => {
    h.me = STUDENT;
    h.question.mockResolvedValue(authorDetail());

    renderDetail();

    const button = await screen.findByRole('button', { name: '删除问题' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', '已有回答的问题不能由提问者删除');
  });

  it('FE-38 回答者可编辑自己的回答并保存', async () => {
    const user = userEvent.setup();
    h.me = STUDENT;
    h.question.mockResolvedValue(authorDetail());
    h.updateAnswer.mockResolvedValueOnce(undefined);

    renderDetail();

    await user.click(await screen.findByRole('button', { name: '编辑回答' }));
    const editor = screen.getByLabelText('编辑回答内容');
    await user.clear(editor);
    await user.type(editor, '修改后的回答内容');
    await user.click(screen.getByRole('button', { name: '保存修改' }));

    await waitFor(() => expect(h.updateAnswer).toHaveBeenCalledWith(3, '修改后的回答内容'));
  });

  it('FE-39 回答者可删除自己未被采纳的回答，确认后调用接口', async () => {
    const user = userEvent.setup();
    h.me = STUDENT;
    h.question.mockResolvedValue(authorDetail());
    h.deleteAnswer.mockResolvedValueOnce(undefined);

    renderDetail();

    await user.click(await screen.findByRole('button', { name: '删除回答' }));
    expect(await screen.findByText('确认删除该回答？')).toBeInTheDocument();
    expect(screen.getByText('删除后普通用户不可见。')).toBeInTheDocument();
    expect(h.deleteAnswer).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '确认删除' }));
    await waitFor(() => expect(h.deleteAnswer).toHaveBeenCalledWith(3));
  });

  it('FE-40 被采纳的回答对作者只显示禁用的删除按钮（与后端 QA-2004 一致）', async () => {
    h.me = STUDENT;
    const detail = authorDetail({ acceptedAnswerId: 3 });
    h.question.mockResolvedValue(detail);

    renderDetail();

    const button = await screen.findByRole('button', { name: '删除回答' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', '已被采纳的回答不能由作者删除');
  });
});

describe('QuestionDetailPage 悬赏', () => {
  beforeEach(() => {
    h.me = ADMIN;
    h.question.mockReset();
    h.related.mockReset();
    h.bountyOf.mockReset();
    h.bounty.mockReset();
    h.related.mockResolvedValue([]);
    h.bountyOf.mockResolvedValue(null);
  });

  it('FE-66 有进行中悬赏时展示悬赏卡片（积分、状态、发起人）', async () => {
    h.question.mockResolvedValue(authorDetail());
    h.bountyOf.mockResolvedValue({
      id: 1,
      questionId: 4,
      sponsorId: 1,
      sponsorName: '系统管理员',
      points: 80,
      status: 'OPEN',
      createdAt: '2026-12-15T04:00:00Z',
      expiresAt: '2026-12-22T04:00:00Z',
    });

    renderDetail();

    const card = await screen.findByLabelText('悬赏信息');
    expect(card).toHaveTextContent('悬赏 80 积分');
    expect(card).toHaveTextContent('状态：进行中');
    expect(card).toHaveTextContent('发起人 系统管理员');
  });

  it('FE-67 无悬赏（204 归一为 null）时不渲染悬赏卡片', async () => {
    h.question.mockResolvedValue(authorDetail());

    renderDetail();

    expect(await screen.findByText(/这是为现场演示准备的素材问题/)).toBeInTheDocument();
    expect(screen.queryByLabelText('悬赏信息')).not.toBeInTheDocument();
  });

  it('FE-68 发起悬赏：越界积分本地拦截，合法后提交并关闭弹窗', async () => {
    const user = userEvent.setup();
    h.question.mockResolvedValue(answerDetail(true));
    h.bounty.mockResolvedValue({ id: 9 });

    renderDetail();

    await user.click(await screen.findByRole('button', { name: '发起悬赏' }));
    expect(
      await screen.findByText('发起悬赏', { selector: '.ant-modal-title' }),
    ).toBeInTheDocument();

    const points = screen.getByLabelText('悬赏积分（10–500）');
    await user.clear(points);
    await user.type(points, '5');
    await user.click(screen.getByRole('button', { name: '确认发起' }));

    expect(await screen.findByText('悬赏积分需为 10–500 的整数')).toBeInTheDocument();
    expect(h.bounty).not.toHaveBeenCalled();

    await user.clear(points);
    await user.type(points, '100');
    await user.click(screen.getByRole('button', { name: '确认发起' }));

    await waitFor(() => expect(h.bounty).toHaveBeenCalledWith(4, 100, 7));
  });
});
