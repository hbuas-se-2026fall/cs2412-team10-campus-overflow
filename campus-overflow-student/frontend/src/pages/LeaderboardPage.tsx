import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { queryKeys } from '../queryKeys';
import type { LeaderboardPeriod } from '../types';

const PERIODS: readonly { value: LeaderboardPeriod; label: string }[] = [
  { value: 'week', label: '本周' },
  { value: 'month', label: '本月' },
  { value: 'term', label: '本学期' },
  { value: 'all', label: '总榜' },
];

export function LeaderboardPage() {
  const [period, setPeriod] = useState<LeaderboardPeriod>('week');

  const topQuery = useQuery({
    queryKey: queryKeys.leaderboard.top(period),
    queryFn: () => api.leaderboard(period),
  });

  const rows = topQuery.data ?? [];

  return (
    <div className="form-page">
      <h1>声誉排行榜</h1>
      <div className="tabs">
        {PERIODS.map(({ value, label }) => (
          <button
            key={value}
            className={period === value ? 'active' : ''}
            onClick={() => setPeriod(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {topQuery.isPending ? (
        <p className="muted">加载中…</p>
      ) : topQuery.isError ? (
        <div>
          <p className="error" role="alert">
            加载失败：
            {topQuery.error instanceof Error ? topQuery.error.message : String(topQuery.error)}
          </p>
          <button onClick={() => void topQuery.refetch()}>重试</button>
        </div>
      ) : (
        <>
          <table className="board">
            <thead>
              <tr>
                <th>名次</th>
                <th>用户</th>
                <th>声誉</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.userId}>
                  <td>{r.rank}</td>
                  <td>
                    {r.displayName}
                    {r.verified && (
                      <span className="verified" title="已认证">
                        ✔
                      </span>
                    )}
                  </td>
                  <td>{r.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="muted">这个周期还没有数据。</p>}
        </>
      )}
    </div>
  );
}
