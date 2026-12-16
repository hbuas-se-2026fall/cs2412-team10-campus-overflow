import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { queryKeys } from '../queryKeys';
import type { QuestionSort, QuestionSummary, SearchResult } from '../types';

const SORTS: readonly { value: QuestionSort; label: string }[] = [
  { value: 'newest', label: '最新' },
  { value: 'active', label: '最近活跃' },
  { value: 'hot', label: '最热' },
];

const isSort = (value: string | null): value is QuestionSort =>
  value === 'relevance' || value === 'newest' || value === 'active' || value === 'hot';

/**
 * 问题列表：筛选条件全部写入 URL 查询参数（可分享、刷新不丢、浏览器后退可复原）。
 * — 无筛选时调用普通分页列表 /v1/questions；
 * — 有关键词 / 标签 / 只看未解决 / 非默认排序时调用 /v1/search/questions（空关键词即筛选列表）。
 */
export default function QuestionListPage() {
  const [params, setParams] = useSearchParams();

  const q = (params.get('q') ?? '').trim();
  const tag = (params.get('tag') ?? '').trim();
  const unanswered = params.get('unanswered') === '1';
  const rawSort = params.get('sort');
  const sort: QuestionSort = isSort(rawSort) ? rawSort : q ? 'relevance' : 'newest';
  const rawPage = Number(params.get('page') ?? '1');
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const [input, setInput] = useState(q);
  useEffect(() => {
    setInput(q);
  }, [q]);

  const updateParams = (next: {
    q?: string;
    tag?: string;
    sort?: QuestionSort;
    unanswered?: boolean;
    page?: number;
  }) => {
    const merged = new URLSearchParams(params);
    if ('q' in next) {
      const value = (next.q ?? '').trim();
      if (value) merged.set('q', value);
      else merged.delete('q');
      // 关键词被清空时，相关度排序失去意义，退回最新
      if (!value && merged.get('sort') === 'relevance') merged.delete('sort');
    }
    if ('tag' in next) {
      if (next.tag) merged.set('tag', next.tag);
      else merged.delete('tag');
    }
    if ('sort' in next) {
      if (next.sort && next.sort !== 'newest') merged.set('sort', next.sort);
      else merged.delete('sort');
    }
    if ('unanswered' in next) {
      if (next.unanswered) merged.set('unanswered', '1');
      else merged.delete('unanswered');
    }
    if ('page' in next) {
      if (next.page && next.page > 1) merged.set('page', String(next.page));
      else merged.delete('page');
    } else if ('q' in next || 'tag' in next || 'sort' in next || 'unanswered' in next) {
      // 改筛选条件时回到第 1 页
      merged.delete('page');
    }
    setParams(merged);
  };

  // 有效排序：无关键词时 relevance 退化为最新（后端同样会退化，这里同步到请求与展示）
  const effectiveSort: QuestionSort = sort === 'relevance' && !q ? 'newest' : sort;
  const usingSearch = Boolean(q || tag || unanswered || effectiveSort !== 'newest');

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: queryKeys.questions.list({
      keyword: q,
      tag: tag || undefined,
      sort: effectiveSort,
      unanswered,
      page,
    }),
    queryFn: () =>
      usingSearch
        ? api.search(q, {
            sort: effectiveSort,
            ...(tag ? { tag } : {}),
            ...(unanswered ? { unanswered: true } : {}),
            page,
          })
        : api.questions(page),
  });

  // 热门标签是增强信息：失败不影响主列表，静默隐藏
  const tagsQuery = useQuery({
    queryKey: queryKeys.questions.popularTags(),
    queryFn: () => api.popularTags(),
    retry: false,
  });

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    updateParams({ q: input });
  };

  const clearAll = () => {
    setInput('');
    setParams(new URLSearchParams());
  };

  const toggleTag = (name: string) => updateParams({ tag: tag === name ? undefined : name });

  const items: (QuestionSummary | SearchResult)[] = data?.items ?? [];
  const total = data?.total ?? items.length;
  const size = data?.size ?? 20;
  const totalPages = Math.max(1, Math.ceil(total / size));
  const isFiltering = Boolean(q || tag);

  const statusText = q
    ? `关键词「${q}」共找到 ${total} 条结果`
    : tag
      ? `标签「${tag}」共找到 ${total} 条结果`
      : `共 ${total} 条问题`;

  const sortOptions: readonly { value: QuestionSort; label: string }[] = q
    ? [{ value: 'relevance', label: '相关度' }, ...SORTS]
    : SORTS;

  return (
    <div>
      <h2>问题列表</h2>
      <form className="toolbar" role="search" onSubmit={onSubmit}>
        <input
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="搜索问题标题或正文，例如：红黑树"
          aria-label="搜索问题"
        />
        <button type="submit" className="primary">
          搜索
        </button>
        {(q || input || tag || unanswered) && (
          <button type="button" onClick={clearAll}>
            清除
          </button>
        )}
      </form>

      <div className="toolbar filters">
        <label className="check">
          <input
            type="checkbox"
            checked={unanswered}
            onChange={(e) => updateParams({ unanswered: e.target.checked })}
          />
          只看未解决
        </label>
        <label>
          排序
          <select
            aria-label="排序方式"
            value={effectiveSort}
            onChange={(e) => updateParams({ sort: e.target.value as QuestionSort })}
          >
            {sortOptions.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        {tag && (
          <span className="tag">
            标签：{tag}
            <button type="button" className="link" onClick={() => updateParams({ tag: undefined })}>
              移除
            </button>
          </span>
        )}
      </div>

      {tagsQuery.data && tagsQuery.data.length > 0 && (
        <div className="tagrow popular-tags" aria-label="热门标签">
          <span className="muted">热门标签：</span>
          {tagsQuery.data.map((t) => (
            <button
              key={t.name}
              type="button"
              className={tag === t.name ? 'tag active' : 'tag'}
              onClick={() => toggleTag(t.name)}
            >
              {t.name}
              <span className="count">{t.questionCount}</span>
            </button>
          ))}
        </div>
      )}

      {isFiltering && !isLoading && !error && (
        <p className="muted" role="status">
          {statusText}
          {isFetching ? '（更新中…）' : ''}
        </p>
      )}

      {isLoading ? (
        <p className="muted">加载中…</p>
      ) : error ? (
        <div>
          <p className="error" role="alert">
            加载失败：{error instanceof Error ? error.message : String(error)}
          </p>
          <button onClick={() => void refetch()}>重试</button>
        </div>
      ) : items.length > 0 ? (
        <>
          <ul className="qlist">
            {items.map((item) => (
              <li key={item.id}>
                <div className="qmain">
                  <h3 className="qtitle">
                    <Link to={`/questions/${String(item.id)}`}>{item.title}</Link>
                  </h3>
                  <p className="excerpt">{item.excerpt}</p>
                  <div className="tagrow">
                    {item.tags.map((t) => (
                      <span key={t} className="tag">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="stats">
                  <span>{item.score} 分</span>
                  <span>{item.answerCount} 回答</span>
                  <span>{item.viewCount} 浏览</span>
                  {item.accepted && <span className="accepted">已解决</span>}
                  {'bountyOpen' in item && item.bountyOpen && (
                    <span className="accepted">有悬赏</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {totalPages > 1 && (
            <div className="pagination">
              <button
                disabled={page <= 1}
                onClick={() => updateParams({ page: Math.max(1, page - 1) })}
              >
                上一页
              </button>
              <span className="muted">
                第 {page} / {totalPages} 页
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => updateParams({ page: Math.min(totalPages, page + 1) })}
              >
                下一页
              </button>
            </div>
          )}
        </>
      ) : isFiltering ? (
        <div className="empty-state">
          没有找到与「{q || tag}」匹配的问题，换个关键词或
          <button type="button" className="link" onClick={clearAll}>
            清除搜索条件
          </button>
          查看全部问题。
        </div>
      ) : (
        <div className="empty-state">
          暂无问题，可前往 <Link to="/questions/new">提问</Link> 发起第一个讨论。
        </div>
      )}
    </div>
  );
}
