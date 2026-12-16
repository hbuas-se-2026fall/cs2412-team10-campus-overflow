import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from 'antd';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import {
  ANSWER_BODY_MAX,
  messageOfError,
  validateAnswerBody,
  validateBounty,
} from '../lib/askRules';
import { queryKeys } from '../queryKeys';
import type { BountyStatus } from '../types';

type VoteTarget = 'QUESTION' | 'ANSWER';

interface ConfirmState {
  title: string;
  content: string;
  okText: string;
  onOk: () => void;
}

const BOUNTY_STATUS_LABEL: Record<BountyStatus, string> = {
  OPEN: '进行中',
  CLOSED: '已关闭',
  EXPIRED: '已过期',
  AWARDED: '已结算',
};

const errorText = (e: unknown) =>
  e instanceof ApiError
    ? messageOfError(e.code, e.message)
    : e instanceof Error
      ? e.message
      : String(e);

export function QuestionDetailPage() {
  const { id } = useParams();
  const questionId = Number(id);
  const { me } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [answerTouched, setAnswerTouched] = useState(false);
  const [editingAnswerId, setEditingAnswerId] = useState<number | null>(null);
  const [answerEditDraft, setAnswerEditDraft] = useState('');
  const [answerEditTouched, setAnswerEditTouched] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [bountyModalOpen, setBountyModalOpen] = useState(false);
  const [bountyPoints, setBountyPoints] = useState('50');
  const [bountyDays, setBountyDays] = useState('7');
  const [bountyTouched, setBountyTouched] = useState(false);

  const detailQuery = useQuery({
    queryKey: queryKeys.questions.detail(questionId),
    queryFn: () => api.question(questionId),
  });

  const relatedQuery = useQuery({
    queryKey: queryKeys.questions.related(questionId),
    queryFn: () => api.related(questionId),
  });

  // 悬赏为补充信息：无悬赏时后端返回 204（空响应），这里归一为 null，不影响详情主体渲染。
  // 404 分支为防御性兼容（契约旧版本曾描述为 404）。
  const bountyQuery = useQuery({
    queryKey: queryKeys.questions.bounty(questionId),
    queryFn: async () => {
      try {
        return (await api.bountyOf(questionId)) || null;
      } catch (e) {
        if (e instanceof ApiError && (e.status === 404 || e.code === 'BOUNTY_NOT_FOUND')) {
          return null;
        }
        throw e;
      }
    },
    enabled: Number.isFinite(questionId),
    retry: false,
  });

  // 写操作统一失效：问题详情族 + 当前问题的相关推荐 + 列表族
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.questions.details() });
    await queryClient.invalidateQueries({ queryKey: queryKeys.questions.related(questionId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.questions.lists() });
  };

  const onMutationError = (e: Error) =>
    setError(e instanceof ApiError ? messageOfError(e.code, e.message) : e.message);

  const voteMutation = useMutation({
    mutationFn: (vars: { targetType: VoteTarget; targetId: number; value: -1 | 0 | 1 }) =>
      api.vote(vars.targetType, vars.targetId, vars.value),
    onSuccess: refresh,
    onError: onMutationError,
  });

  const bountyMutation = useMutation({
    mutationFn: (vars: { points: number; days: number }) =>
      api.bounty(questionId, vars.points, vars.days),
    onSuccess: async () => {
      setBountyModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.questions.bounty(questionId) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.questions.detail(questionId) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.questions.lists() });
    },
  });

  const acceptMutation = useMutation({
    mutationFn: (answerId: number) => api.accept(questionId, answerId),
    onSuccess: refresh,
    onError: onMutationError,
  });

  const endorseMutation = useMutation({
    mutationFn: (answerId: number) => api.endorse(answerId),
    onSuccess: refresh,
    onError: onMutationError,
  });

  const deleteAnswerMutation = useMutation({
    mutationFn: (answerId: number) => api.deleteAnswer(answerId),
    onSuccess: refresh,
    onError: onMutationError,
  });

  const deleteQuestionMutation = useMutation({
    mutationFn: () => api.deleteQuestion(questionId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.questions.lists() });
      navigate('/questions');
    },
    onError: onMutationError,
  });

  const updateAnswerMutation = useMutation({
    mutationFn: (vars: { answerId: number; body: string }) =>
      api.updateAnswer(vars.answerId, vars.body),
    onSuccess: async () => {
      setEditingAnswerId(null);
      setAnswerEditTouched(false);
      await refresh();
    },
    onError: onMutationError,
  });

  const answerMutation = useMutation({
    mutationFn: (body: string) => api.answer(questionId, body),
    onSuccess: async () => {
      setDraft('');
      await refresh();
    },
    onError: onMutationError,
  });

  if (!detailQuery.data) {
    const failure = detailQuery.error;
    // T-019：问题被删除后详情返回 404 / QUESTION_NOT_FOUND，页面不再提供回答入口
    if (
      failure instanceof ApiError &&
      (failure.status === 404 || failure.code === 'QUESTION_NOT_FOUND')
    ) {
      return (
        <div className="form-page">
          <h1>问题不存在或已被删除</h1>
          <p className="muted">该问题可能已被作者删除或被管理员下架，不能再回答、评论或投票。</p>
          <Link to="/questions">返回问题列表</Link>
        </div>
      );
    }
    const message = failure?.message || error;
    return <p className="muted">{message || '加载中…'}</p>;
  }

  const q = detailQuery.data;
  const related = relatedQuery.data ?? [];
  const bounty = bountyQuery.data ?? null;
  const bountyFormError = validateBounty(Number(bountyPoints), Number(bountyDays));
  const canManage = q.permissions.canManage;
  // 管理员对任意问题都有管理权（包括未关联课程的问题）；课程教师/助教由后端 canManage 给出
  const canTakedownAnswer = !!me && (me.role === 'ADMIN' || canManage);
  const canEditQuestion = q.permissions.canEdit || canManage;
  // 与 Question.softDelete 对齐：提问者只有在尚无回答时才能删除，管理者不受限
  const questionDeleteBlocked = q.permissions.canEdit && !canManage && q.answerCount > 0;
  const questionDeleteLabel = canManage && !q.permissions.canEdit ? '下架问题' : '删除问题';
  const answerError = validateAnswerBody(draft);
  const answerEditError = validateAnswerBody(answerEditDraft);

  return (
    <>
      <div className="layout">
        <article>
          <h1>{q.title}</h1>
          <p className="muted">
            {q.author.displayName} · {new Date(q.createdAt).toLocaleString('zh-CN')} · {q.viewCount}{' '}
            次浏览
            {q.course && <> · 课程 {q.course.name}</>}
          </p>

          <div className="post">
            <div className="votebox">
              <button
                disabled={!me}
                onClick={() =>
                  voteMutation.mutate({
                    targetType: 'QUESTION',
                    targetId: q.id,
                    value: q.myVote === 1 ? 0 : 1,
                  })
                }
              >
                ▲
              </button>
              <b>{q.score}</b>
              <button
                disabled={!me}
                onClick={() =>
                  voteMutation.mutate({
                    targetType: 'QUESTION',
                    targetId: q.id,
                    value: q.myVote === -1 ? 0 : -1,
                  })
                }
              >
                ▼
              </button>
            </div>
            <div className="body">
              {/* 正文由后端渲染并经 commonmark + OWASP Sanitizer 双重净化 */}
              <div dangerouslySetInnerHTML={{ __html: q.bodyHtml }} />
              <div className="tagrow">
                {q.tags.map((t) => (
                  <span key={t} className="tag">
                    {t}
                  </span>
                ))}
              </div>
              {bounty && (
                <div className="bounty-card" aria-label="悬赏信息">
                  <b>悬赏 {bounty.points} 积分</b>
                  <span className="muted">
                    {' '}
                    · 状态：{BOUNTY_STATUS_LABEL[bounty.status]} · 发起人 {bounty.sponsorName} ·
                    截止 {new Date(bounty.expiresAt).toLocaleString('zh-CN')}
                  </span>
                </div>
              )}
              {(canEditQuestion || q.permissions.canDelete) && (
                <div className="actions">
                  {canEditQuestion && (
                    <button className="link" onClick={() => navigate(`/questions/${q.id}/edit`)}>
                      编辑问题
                    </button>
                  )}
                  {q.permissions.canDelete && (
                    <button
                      className="danger"
                      disabled={questionDeleteBlocked || deleteQuestionMutation.isPending}
                      title={questionDeleteBlocked ? '已有回答的问题不能由提问者删除' : undefined}
                      onClick={() => {
                        if (questionDeleteBlocked) return;
                        const isTakedown = questionDeleteLabel === '下架问题';
                        setConfirm({
                          title: isTakedown ? '确认下架该问题？' : '确认删除该问题？',
                          content: '删除后普通用户不可见。',
                          okText: isTakedown ? '确认下架' : '确认删除',
                          onOk: () => {
                            setError('');
                            deleteQuestionMutation.mutate();
                          },
                        });
                      }}
                    >
                      {questionDeleteLabel}
                    </button>
                  )}
                </div>
              )}
              <CommentList
                comments={q.comments}
                targetType="QUESTION"
                targetId={q.id}
                onDone={refresh}
                canComment={!!me}
              />
              {canManage && (
                <button
                  className="link"
                  onClick={() => {
                    setBountyPoints('50');
                    setBountyDays('7');
                    setBountyTouched(false);
                    bountyMutation.reset();
                    setBountyModalOpen(true);
                  }}
                >
                  发起悬赏
                </button>
              )}
            </div>
          </div>

          <h2>{q.answerCount} 个回答</h2>
          {q.answers.map((a) => {
            const isOwnAnswer = !!me && me.id === a.author.id;
            const canEditAnswer = a.canEdit || canManage;
            const ownAnswerAccepted = isOwnAnswer && q.acceptedAnswerId === a.id;
            const canDeleteAnswer =
              canTakedownAnswer || (isOwnAnswer && q.acceptedAnswerId !== a.id);
            const answerDeleteLabel = canTakedownAnswer && !isOwnAnswer ? '下架回答' : '删除回答';
            const editing = editingAnswerId === a.id;
            return (
              <div
                className={`post ${q.acceptedAnswerId === a.id ? 'is-accepted' : ''}`}
                key={a.id}
                id={`answer-${a.id}`}
              >
                <div className="votebox">
                  <button
                    disabled={!me}
                    onClick={() =>
                      voteMutation.mutate({
                        targetType: 'ANSWER',
                        targetId: a.id,
                        value: a.myVote === 1 ? 0 : 1,
                      })
                    }
                  >
                    ▲
                  </button>
                  <b>{a.score}</b>
                  <button
                    disabled={!me}
                    onClick={() =>
                      voteMutation.mutate({
                        targetType: 'ANSWER',
                        targetId: a.id,
                        value: a.myVote === -1 ? 0 : -1,
                      })
                    }
                  >
                    ▼
                  </button>
                  {q.acceptedAnswerId === a.id && (
                    <span className="check-mark" title="已采纳">
                      ✔
                    </span>
                  )}
                </div>
                <div className="body">
                  {editing ? (
                    <div className="answer-edit">
                      <textarea
                        rows={8}
                        value={answerEditDraft}
                        maxLength={ANSWER_BODY_MAX}
                        onChange={(e) => setAnswerEditDraft(e.target.value)}
                        aria-label="编辑回答内容"
                        aria-invalid={answerEditTouched && Boolean(answerEditError)}
                      />
                      <span className="muted">
                        {answerEditDraft.trim().length}/{ANSWER_BODY_MAX}
                      </span>
                      {answerEditTouched && answerEditError && (
                        <p className="error">{answerEditError}</p>
                      )}
                      <div className="actions">
                        <button
                          className="primary"
                          disabled={
                            updateAnswerMutation.isPending ||
                            (answerEditTouched && Boolean(answerEditError))
                          }
                          onClick={() => {
                            setAnswerEditTouched(true);
                            setError('');
                            if (answerEditError) return;
                            updateAnswerMutation.mutate({
                              answerId: a.id,
                              body: answerEditDraft,
                            });
                          }}
                        >
                          {updateAnswerMutation.isPending ? '保存中…' : '保存修改'}
                        </button>
                        <button
                          onClick={() => {
                            setEditingAnswerId(null);
                            setAnswerEditTouched(false);
                            setError('');
                          }}
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div dangerouslySetInnerHTML={{ __html: a.bodyHtml }} />
                  )}
                  <p className="muted">
                    {a.author.displayName}
                    {a.endorsedBy && (
                      <span className="endorsed">教师认证 · {a.endorsedBy.displayName}</span>
                    )}
                    · {new Date(a.createdAt).toLocaleString('zh-CN')}
                  </p>
                  <div className="actions">
                    {q.permissions.canAccept && !q.acceptedAnswerId && (
                      <button onClick={() => acceptMutation.mutate(a.id)}>采纳此回答</button>
                    )}
                    {canManage && !a.endorsedBy && (
                      <button onClick={() => endorseMutation.mutate(a.id)}>教师认证</button>
                    )}
                    {!editing && canEditAnswer && (
                      <button
                        onClick={() => {
                          setEditingAnswerId(a.id);
                          setAnswerEditDraft(a.body);
                          setAnswerEditTouched(false);
                          setError('');
                        }}
                      >
                        编辑回答
                      </button>
                    )}
                    {!editing && canDeleteAnswer && (
                      <button
                        className="danger"
                        disabled={deleteAnswerMutation.isPending}
                        onClick={() => {
                          const isTakedown = answerDeleteLabel === '下架回答';
                          setConfirm({
                            title: isTakedown ? '确认下架该回答？' : '确认删除该回答？',
                            content: '删除后普通用户不可见。',
                            okText: isTakedown ? '确认下架' : '确认删除',
                            onOk: () => {
                              setError('');
                              deleteAnswerMutation.mutate(a.id);
                            },
                          });
                        }}
                      >
                        {answerDeleteLabel}
                      </button>
                    )}
                    {!editing && !canTakedownAnswer && ownAnswerAccepted && (
                      <button className="link" disabled title="已被采纳的回答不能由作者删除">
                        删除回答
                      </button>
                    )}
                  </div>
                  <CommentList
                    comments={a.comments}
                    targetType="ANSWER"
                    targetId={a.id}
                    onDone={refresh}
                    canComment={!!me}
                  />
                </div>
              </div>
            );
          })}

          {me ? (
            <section className="answer-form">
              <h3>写回答</h3>
              <textarea
                rows={8}
                value={draft}
                maxLength={ANSWER_BODY_MAX}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="支持 Markdown，代码请使用 ``` 包裹"
                aria-invalid={answerTouched && Boolean(answerError)}
              />
              <span className="muted">
                {draft.trim().length}/{ANSWER_BODY_MAX}
              </span>
              {answerTouched && answerError && <p className="error">{answerError}</p>}
              <button
                className="primary"
                disabled={answerMutation.isPending || (answerTouched && Boolean(answerError))}
                onClick={() => {
                  setAnswerTouched(true);
                  setError('');
                  if (answerError) return;
                  answerMutation.mutate(draft);
                }}
              >
                {answerMutation.isPending ? '提交中…' : '提交回答'}
              </button>
            </section>
          ) : (
            <p className="muted">
              <Link to="/login">登录</Link>后可以回答与投票。
            </p>
          )}
          {error && <p className="error">{error}</p>}
        </article>

        <aside>
          <h3>相关问题</h3>
          <ul className="plain">
            {related.map((r) => (
              <li key={r.id}>
                <Link to={`/questions/${r.id}`}>{r.title}</Link>
              </li>
            ))}
            {related.length === 0 && <li className="muted">暂无</li>}
          </ul>
        </aside>
      </div>

      <Modal
        open={confirm !== null}
        title={confirm?.title}
        okText={confirm?.okText ?? '确认'}
        cancelText="取消"
        okButtonProps={confirm ? { danger: true } : undefined}
        onOk={() => {
          const action = confirm?.onOk;
          setConfirm(null);
          action?.();
        }}
        onCancel={() => setConfirm(null)}
      >
        <p>{confirm?.content}</p>
      </Modal>

      <Modal
        open={bountyModalOpen}
        title="发起悬赏"
        okText={bountyMutation.isPending ? '提交中…' : '确认发起'}
        cancelText="取消"
        confirmLoading={bountyMutation.isPending}
        onCancel={() => setBountyModalOpen(false)}
        onOk={() => {
          setBountyTouched(true);
          if (bountyFormError) return;
          bountyMutation.mutate({
            points: Number(bountyPoints),
            days: Number(bountyDays),
          });
        }}
      >
        <div className="form-page bounty-form">
          <label>
            悬赏积分（10–500）
            <input
              type="number"
              min={10}
              max={500}
              value={bountyPoints}
              onChange={(e) => setBountyPoints(e.target.value)}
            />
          </label>
          <label>
            有效天数（1–14）
            <input
              type="number"
              min={1}
              max={14}
              value={bountyDays}
              onChange={(e) => setBountyDays(e.target.value)}
            />
          </label>
          {bountyTouched && bountyFormError && (
            <p className="error" role="alert">
              {bountyFormError}
            </p>
          )}
          {bountyMutation.error && (
            <p className="error" role="alert">
              {errorText(bountyMutation.error)}
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}

function CommentList({
  comments,
  targetType,
  targetId,
  onDone,
  canComment,
}: {
  comments: { id: number; author: { displayName: string }; body: string; createdAt: string }[];
  targetType: 'QUESTION' | 'ANSWER';
  targetId: number;
  onDone: () => void;
  canComment: boolean;
}) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);

  const commentMutation = useMutation({
    mutationFn: (body: string) => api.comment(targetType, targetId, body),
    onSuccess: () => {
      setText('');
      setOpen(false);
      onDone();
    },
  });

  return (
    <div className="comments">
      {comments.map((c) => (
        <div className="comment" key={c.id}>
          <span>{c.body}</span>
          <span className="muted"> — {c.author.displayName}</span>
        </div>
      ))}
      {canComment &&
        (open ? (
          <div className="comment-form">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="评论，可用 @昵称 提醒他人"
            />
            <button onClick={() => commentMutation.mutate(text)}>发表</button>
          </div>
        ) : (
          <button className="link" onClick={() => setOpen(true)}>
            添加评论
          </button>
        ))}
    </div>
  );
}
