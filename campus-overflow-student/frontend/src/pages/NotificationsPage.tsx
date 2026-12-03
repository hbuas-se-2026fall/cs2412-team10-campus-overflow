import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { Notification } from '../types';

export function NotificationsPage() {
  const [items, setItems] = useState<Notification[]>([]);

  const load = () =>
    api
      .notifications()
      .then((p) => setItems(p.items))
      .catch(() => undefined);
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="form-page">
      <h1>通知</h1>
      <button onClick={() => api.readAll().then(load)}>全部标记为已读</button>
      <ul className="plain">
        {items.map((n) => {
          // D-QA-08：关联问题已删除时后端会清空 link，这里不再渲染跳转，避免点进去 404
          const isDeleted = n.invalidated || n.link === null;
          return (
            <li key={n.id} className={n.read || isDeleted ? 'muted' : ''}>
              {isDeleted ? (
                <span className="muted" title="关联问题已删除">
                  {n.title}
                </span>
              ) : (
                <Link to={(n.link ?? '/').replace(/^\//, '/')}>{n.title}</Link>
              )}
              <span className="muted"> · {new Date(n.createdAt).toLocaleString('zh-CN')}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
