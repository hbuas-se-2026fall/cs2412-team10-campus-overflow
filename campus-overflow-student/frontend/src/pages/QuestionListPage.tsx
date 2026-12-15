import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { queryKeys } from '../queryKeys';
import type { QuestionSummary } from '../types';

export default function QuestionListPage() {
  const [input, setInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const isSearching = keyword.length > 0;

  // 键落在 queryKeys.questions.lists() 族下：AskPage 发布后失效 lists 才能命中本页；
  // 关键词为空走普通列表，非空走全文检索接口（后端 MySQL ngram 支持中文）。
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: queryKeys.questions.list({
      keyword,
      sort: isSearching ? 'relevance' : 'newest',
      unanswered: false,
      page: 1,
    }),
    queryFn: () => (isSearching ? api.search(keyword, { page: 1 }) : api.questions(1)),
  });

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setKeyword(input.trim());
  };

  const clearSearch = () => {
    setInput('');
    setKeyword('');
  };

  const items: QuestionSummary[] = data?.items ?? [];
  const total = data?.total ?? items.length;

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
        {(keyword || input) && (
          <button type="button" onClick={clearSearch}>
            清除
          </button>
        )}
      </form>
      {isSearching && !isLoading && !error && (
        <p className="muted" role="status">
          关键词「{keyword}」共找到 {total} 条结果{isFetching ? '（更新中…）' : ''}
        </p>
      )}
      {isLoading ? (
        <div>加载中...</div>
      ) : error ? (
        <div>
          加载失败，请检查后端是否启动。报错：
          {error instanceof Error ? error.message : String(error)}
        </div>
      ) : items.length > 0 ? (
        <ul>
          {items.map((q) => (
            <li
              key={q.id}
              style={{
                marginBottom: '10px',
                borderBottom: '1px solid #eee',
                paddingBottom: '10px',
              }}
            >
              <h3 style={{ margin: '5px 0' }}>
                <Link to={`/questions/${String(q.id)}`}>{q.title}</Link>
              </h3>
              <p style={{ margin: '5px 0', color: '#666' }}>{q.excerpt}</p>
              <p style={{ margin: '5px 0', color: '#888' }}>
                标签：{q.tags.join('、')} ｜ 回答 {q.answerCount} ｜ 得分 {q.score}
              </p>
            </li>
          ))}
        </ul>
      ) : isSearching ? (
        <div style={{ padding: '20px', background: '#f5f5f5', color: '#888', borderRadius: '4px' }}>
          没有找到与「{keyword}」匹配的问题，换个关键词或
          <button type="button" className="link" onClick={clearSearch}>
            清除搜索条件
          </button>
          查看全部问题。
        </div>
      ) : (
        <div style={{ padding: '20px', background: '#f5f5f5', color: '#888', borderRadius: '4px' }}>
          暂无问题，可前往 <Link to="/questions/new">提问</Link> 发起第一个讨论。
        </div>
      )}
    </div>
  );
}
