import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { queryKeys } from '../queryKeys';

const PAGE_SIZE = 10;

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * 通知页：列表与未读角标都走 TanStack Query。
 * 单条已读 / 全部已读成功后同时失效通知列表与未读计数，侧边栏角标立即回落。
 */
export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const listQuery = useQuery({
    queryKey: queryKeys.notifications.list(page),
    queryFn: () => api.notifications(page, PAGE_SIZE),
  });

  const invalidateAfterRead = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.notifications.lists() });
    await queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unread() });
  };

  const readAllMutation = useMutation({
    mutationFn: () => api.readAll(),
    onSuccess: invalidateAfterRead,
  });
  const readOneMutation = useMutation({
    mutationFn: (id: number) => api.readNotification(id),
    onSuccess: invalidateAfterRead,
  });

  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasUnread = items.some((n) => !n.read);
  const mutationError = readAllMutation.error ?? readOneMutation.error;

  return (
    <div className="form-page">
      <h1>通知</h1>

      <div className="actions">
        <button
          onClick={() => readAllMutation.mutate()}
          disabled={readAllMutation.isPending || !hasUnread}
        >
          {readAllMutation.isPending ? '处理中…' : '全部标记为已读'}
        </button>
        {total > 0 && (
          <span className="muted">
            共 {total} 条，第 {page} / {totalPages} 页
          </span>
        )}
      </div>

      {mutationError && (
        <p className="error" role="alert">
          操作失败：{errorText(mutationError)}
        </p>
      )}

      {listQuery.isPending ? (
        <p className="muted">加载中…</p>
      ) : listQuery.isError ? (
        <div>
          <p className="error" role="alert">
            加载失败：{errorText(listQuery.error)}
          </p>
          <button onClick={() => void listQuery.refetch()}>重试</button>
        </div>
      ) : items.length === 0 ? (
        <p className="muted">暂无通知。</p>
      ) : (
        <ul className="plain">
          {items.map((n) => {
            // D-QA-08：关联问题已删除时后端会清空 link，这里不再渲染跳转，避免点进去 404
            const isDeleted = n.invalidated || n.link === null;
            const link = n.link ?? '/notifications';
            return (
              <li key={n.id} className={n.read || isDeleted ? 'muted' : ''}>
                {isDeleted ? (
                  <span title="关联问题已删除">{n.title}</span>
                ) : n.read ? (
                  <Link to={link}>{n.title}</Link>
                ) : (
                  <Link to={link} onClick={() => readOneMutation.mutate(n.id)}>
                    {n.title}
                  </Link>
                )}
                {!n.read && !isDeleted && (
                  <span className="unread-tag" aria-label="未读">
                    未读
                  </span>
                )}
                {!n.read && isDeleted && (
                  <button
                    className="link"
                    onClick={() => readOneMutation.mutate(n.id)}
                    disabled={readOneMutation.isPending}
                  >
                    标记已读
                  </button>
                )}
                <span className="muted"> · {new Date(n.createdAt).toLocaleString('zh-CN')}</span>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="pagination">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            上一页
          </button>
          <span className="muted">
            {page} / {totalPages}
          </span>
          <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            下一页
          </button>
        </div>
      )}
    </div>
  );
}
