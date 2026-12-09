import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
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

type AskQuestionInput = Parameters<typeof api.ask>[0];

/** 提问页：T-014（表单与 Markdown 输入）、T-015（标题/标签规则与错误提示）、T-016（发布后列表刷新）。 */
export function AskPage() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const [courseId, setCourseId] = useState<string>('');
  const [preview, setPreview] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const parsedTags = useMemo(() => parseTags(tags), [tags]);
  const errors = {
    title: validateTitle(title),
    body: validateQuestionBody(body),
    tags: validateTags(parsedTags),
  };
  const invalid = Boolean(errors.title || errors.body || errors.tags);

  const createQuestion = useMutation({
    mutationFn: (input: AskQuestionInput) => api.ask(input),
    onSuccess: async ({ id }) => {
      // 列表缓存失效：发布后返回首页就能看到刚提的问题（T-016）
      await queryClient.invalidateQueries({ queryKey: queryKeys.questions.lists() });
      navigate(`/questions/${id}`);
    },
  });

  const submitError = createQuestion.error
    ? createQuestion.error instanceof ApiError
      ? messageOfError(createQuestion.error.code, createQuestion.error.message)
      : createQuestion.error.message
    : '';

  const submit = () => {
    setSubmitted(true);
    if (invalid) return;
    createQuestion.mutate({
      courseId: courseId ? Number(courseId) : undefined,
      title: title.trim(),
      body,
      tags: parsedTags,
    });
  };

  const showError = (key: 'title' | 'body' | 'tags') => (submitted ? errors[key] : '');

  return (
    <div className="form-page">
      <h1>提出一个问题</h1>
      <label>
        标题（{errors.title ? '需 ' : ''}10–150 字，尽量具体）
        <input
          value={title}
          maxLength={TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="例如：红黑树插入后为什么需要向上回溯两次？"
          aria-invalid={Boolean(showError('title'))}
        />
        <span className="muted">
          {title.trim().length}/{TITLE_MAX}
        </span>
        {showError('title') && <span className="error">{errors.title}</span>}
      </label>

      <label>
        正文（Markdown，至少 10 字：说明你尝试过什么、卡在哪里）
        <div className="actions">
          <button type="button" className="link" onClick={() => setPreview((v) => !v)}>
            {preview ? '返回编辑' : '预览 Markdown'}
          </button>
        </div>
        {preview ? (
          // 预览只做本地简化渲染，正式内容仍由服务端 commonmark + sanitizer 生成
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
            placeholder={'贴上报错信息与关键代码：\n```java\n// 你的代码\n```'}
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
          placeholder="数据结构 红黑树"
          aria-invalid={Boolean(showError('tags'))}
        />
        <span className="muted">
          {parsedTags.length}/5{parsedTags.length > 0 && <> · {parsedTags.join(' / ')}</>}
        </span>
        {showError('tags') && <span className="error">{errors.tags}</span>}
      </label>

      <label>
        所属课程（可选）
        <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="">不关联课程</option>
          {me?.courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} {c.name}
            </option>
          ))}
        </select>
      </label>

      {submitError && <p className="error">{submitError}</p>}
      <button
        className="primary"
        onClick={submit}
        disabled={createQuestion.isPending || (submitted && invalid)}
      >
        {createQuestion.isPending ? '发布中…' : '发布问题'}
      </button>
    </div>
  );
}
