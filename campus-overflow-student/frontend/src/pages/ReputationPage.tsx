import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { queryKeys } from '../queryKeys';

const LEDGER_PAGE_SIZE = 10;

/** 个人声誉摘要：声誉值、积分（仅本人可见）、徽章与只追加账本流水。 */
export function ReputationPage() {
  const { me } = useAuth();
  const userId = me ? me.id : null;
  const [ledgerPage, setLedgerPage] = useState(1);

  const profileQuery = useQuery({
    queryKey: queryKeys.users.reputation(userId ?? 0),
    queryFn: async () => {
      if (userId === null) throw new Error('未登录');
      return api.reputation(userId);
    },
    enabled: userId !== null,
  });

  const ledgerQuery = useQuery({
    queryKey: queryKeys.users.ledger(userId ?? 0, ledgerPage),
    queryFn: async () => {
      if (userId === null) throw new Error('未登录');
      return api.ledger(userId, ledgerPage, LEDGER_PAGE_SIZE);
    },
    enabled: userId !== null,
    retry: false,
  });

  if (profileQuery.isPending) {
    return <p className="muted">加载中…</p>;
  }
  if (profileQuery.isError) {
    return (
      <div className="form-page">
        <h1>个人声誉摘要</h1>
        <p className="error" role="alert">
          加载失败：{profileQuery.error.message}
        </p>
        <button onClick={() => void profileQuery.refetch()}>重试</button>
      </div>
    );
  }

  const profile = profileQuery.data;
  if (!profile) return <p className="muted">加载中…</p>;

  const availablePoints = profile.availablePoints;
  const frozenPoints = profile.frozenPoints;
  const badges = profile.badges;
  const ledgerItems = ledgerQuery.data?.items ?? [];
  const ledgerTotal = ledgerQuery.data?.total ?? 0;
  const ledgerTotalPages = Math.max(1, Math.ceil(ledgerTotal / LEDGER_PAGE_SIZE));

  return (
    <div className="form-page">
      <h1>个人声誉摘要</h1>

      <table className="board">
        <tbody>
          <tr>
            <th scope="row">用户</th>
            <td>{profile.displayName}</td>
          </tr>
          <tr>
            <th scope="row">声誉</th>
            <td>{profile.reputation}</td>
          </tr>
          {typeof availablePoints === 'number' && (
            <tr>
              <th scope="row">可用积分</th>
              <td>{availablePoints}</td>
            </tr>
          )}
          {typeof frozenPoints === 'number' && (
            <tr>
              <th scope="row">冻结积分</th>
              <td>{frozenPoints}</td>
            </tr>
          )}
        </tbody>
      </table>

      <h2>徽章</h2>
      {badges.length === 0 ? (
        <p className="muted">还没有获得徽章，回答问题并采纳答案后可获得徽章。</p>
      ) : (
        <ul className="plain">
          {badges.map((badge) => (
            <li key={badge.code}>
              <b>{badge.name}</b>
              <span className="muted"> · {badge.description}</span>
              <div className="muted">
                授予于 {new Date(badge.awardedAt).toLocaleDateString('zh-CN')}
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2>声誉流水</h2>
      {ledgerQuery.isPending ? (
        <p className="muted">加载中…</p>
      ) : ledgerQuery.isError ? (
        <div>
          <p className="error" role="alert">
            流水加载失败：{ledgerQuery.error.message}
          </p>
          <button onClick={() => void ledgerQuery.refetch()}>重试</button>
        </div>
      ) : ledgerItems.length === 0 ? (
        <p className="muted">暂无流水记录。</p>
      ) : (
        <>
          <table className="board">
            <thead>
              <tr>
                <th>时间</th>
                <th>变动</th>
                <th>原因</th>
                <th>关联</th>
              </tr>
            </thead>
            <tbody>
              {ledgerItems.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Date(entry.createdAt).toLocaleString('zh-CN')}</td>
                  <td className={entry.delta >= 0 ? 'delta-plus' : 'delta-minus'}>
                    {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                  </td>
                  <td>{entry.reasonLabel || entry.reason}</td>
                  <td className="muted">
                    {entry.refType} #{entry.refId}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {ledgerTotalPages > 1 && (
            <div className="pagination">
              <button
                disabled={ledgerPage <= 1}
                onClick={() => setLedgerPage((p) => Math.max(1, p - 1))}
              >
                上一页
              </button>
              <span className="muted">
                第 {ledgerPage} / {ledgerTotalPages} 页（共 {ledgerTotal} 条）
              </span>
              <button
                disabled={ledgerPage >= ledgerTotalPages}
                onClick={() => setLedgerPage((p) => Math.min(ledgerTotalPages, p + 1))}
              >
                下一页
              </button>
            </div>
          )}
        </>
      )}

      <p className="muted">
        积分仅本人登录可见，他人查看时只显示声誉值与徽章。
        <Link to="/leaderboard">查看排行榜</Link>
      </p>
    </div>
  );
}
