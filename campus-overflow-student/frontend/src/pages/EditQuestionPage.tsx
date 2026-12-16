import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import {
  QUESTION_BODY_MAX,
  TITLE_MAX,
  messageOfError,
  parseTags,
  renderMarkdownPreview,
  validateQuestionBody,
  validateTags,
  validateTitle,
} from '../lib/askRules';
import { queryKeys } from '../queryKeys';

/**
 * 编辑问题页：提问者本人或课程管理者可用。
 * 字段与发布一致（标题 / Markdown 正文 / 标签），所属课程发布后不可变更。
 * 保存后失效详情、相关问题与列表缓存，并回到问题详情页。
 */
export function EditQuestionPage() {
  const { id } = useParams();
  const questionId = Number(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const [preview, setPreview] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [initialized, setInitialized] = useState(false);

  const detailQuery = useQuery({
    queryKey: queryKeys.questions.detail(questionId),
    queryFn: () => api.question(questionId),
    enabled: Number.isFinite(questionId),
  });

  const question = detailQuery.data;

  useEffect(() => {
    if (question && !initialized) {
      setTitle(question.title);
      setBody(question.body);
      setTags(question.tags.join(' '));
      setInitialized(true);
    }
  }, [question, initialized]);

  const parsedTags = useMemo(() => parseTags(tags), [tags]);
  const errors = {
    title: validateTitle(title),
    body: validateQuestionBody(body),
    tags: validateTags(parsedTags),
  };
  const invalid = Boolean(errors.title || errors.body || errors.tags);

  const updateQuestion = useMutation({
    mutationFn: () =>
      api.updateQuestion(questionId, {
        title: title.trim(),
        body,
        tags: parsedTags,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.questions.detail(questionId),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.questions.related(questionId),
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.questions.lists() });
      navigate(`/questions/${questionId}`);
    },
  });

  const submitError = updateQuestion.error
    ? updateQuestion.error instanceof ApiError
      ? messageOfError(updateQuestion.error.code, updateQuestion.error.message)
      : updateQuestion.error.message
    : '';

  const submit = () => {
    setSubmitted(true);
    if (invalid) return;
    updateQuestion.mutate();
  };

  const showError = (key: 'title' | 'body' | 'tags') => (submitted ? errors[key] : '');

  if (detailQuery.isPending) {
    return <p className="muted">加载中…</p>;
  }

  if (detailQuery.isError || !question) {
    const failure = detailQuery.error;
    const notFound =
      failure instanceof ApiError &&
      (failure.status === 404 || failure.code === 'QUESTION_NOT_FOUND');
    return (
      <div className="form-page">
        <h1>{notFound ? '问题不存在或已被删除' : '加载失败'}</h1>
        {!notFound && <p className="error">{failure?.message || '无法加载问题，请稍后重试。'}</p>}
        <Link to="/questions">返回问题列表</Link>
      </div>
    );
  }

  const canEdit = question.permissions.canEdit || question.permissions.canManage;
  if (!canEdit) {
    return (
      <div className="form-page">
        <h1>无法编辑该问题</h1>
        <p className="muted">只有提问者本人或课程管理者可以编辑问题。</p>
        <Link to={`/questions/${questionId}`}>返回问题</Link>
      </div>
    );
  }

  return (
    <div className="form-page">
      <h1>编辑问题</h1>
      {question.course && (
        <p className="muted">所属课程：{question.course.name}（发布后不可变更）</p>
      )}

      <label>
        标题（{errors.title ? '需 ' : ''}10–150 字，尽量具体）
        <input
          value={title}
          maxLength={TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={Boolean(showError('title'))}
        />
        <span className="muted">
          {title.trim().length}/{TITLE_MAX}
        </span>
        {showError('title') && <span className="error">{errors.title}</span>}
      </label>

      <label>
        正文（Markdown，至少 10 字）
        <div className="actions">
          <button type="button" className="link" onClick={() => setPreview((v) => !v)}>
            {preview ? '返回编辑' : '预览 Markdown'}
          </button>
        </div>
        {preview ? (
          <div
            className="post preview"
            dangerouslySetInnerHTML={{ __html: renderMarkdownPreview(body) }}
          />
        ) : (
          <textarea
            rows={12}
            value={body}
            maxLength={QUESTION_BODY_MAX}
            onChange={(e) => setBody(e.target.value)}
            aria-invalid={Boolean(showError('body'))}
          />
        )}
        <span className="muted">
          {body.trim().length}/{QUESTION_BODY_MAX}
        </span>
        {showError('body') && <span className="error">{errors.body}</span>}
      </label>

      <label>
        标签（1–5 个，用空格或逗号分隔）
        <input
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          aria-invalid={Boolean(showError('tags'))}
        />
        <span className="muted">
          {parsedTags.length}/5{parsedTags.length > 0 && <> · {parsedTags.join(' / ')}</>}
        </span>
        {showError('tags') && <span className="error">{errors.tags}</span>}
      </label>

      {submitError && <p className="error">{submitError}</p>}
      <div className="actions">
        <button
          className="primary"
          onClick={submit}
          disabled={updateQuestion.isPending || (submitted && invalid)}
        >
          {updateQuestion.isPending ? '保存中…' : '保存修改'}
        </button>
        <Link to={`/questions/${questionId}`}>取消</Link>
      </div>
    </div>
  );
}
