import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { queryKeys } from '../queryKeys';
import type { Role } from '../types';

const PAGE_SIZE = 10;

const ROLE_LABEL: Record<Role, string> = {
  STUDENT: '学生',
  TA: '助教',
  TEACHER: '教师',
  ADMIN: '管理员',
};

const errorText = (e: unknown) =>
  e instanceof ApiError ? e.message : e instanceof Error ? e.message : String(e);

type StaffRole = 'TA' | 'TEACHER' | 'ADMIN';

const emptyStaffForm = {
  username: '',
  displayName: '',
  email: '',
  password: '',
  role: 'TA' as StaffRole,
  college: '',
};

/**
 * 管理后台（仅管理员）：
 * 1) 用户分页（按认证状态筛选）、通过认证、调整角色、创建教职工账号；
 * 2) 声誉账本对账（账户余额 vs 流水合计）。
 */
export function AdminPage() {
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const [verified, setVerified] = useState(false);
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState('');
  const [staffForm, setStaffForm] = useState(emptyStaffForm);
  const [staffError, setStaffError] = useState('');

  const usersQuery = useQuery({
    queryKey: queryKeys.admin.users({ verified, page }),
    queryFn: () => api.adminUsers({ verified, page, size: PAGE_SIZE }),
    enabled: me?.role === 'ADMIN',
  });

  const reconciliationQuery = useQuery({
    queryKey: queryKeys.admin.reconciliation(),
    queryFn: () => api.reconciliation(),
    enabled: me?.role === 'ADMIN',
    retry: false,
  });

  const invalidateAdmin = () => queryClient.invalidateQueries({ queryKey: queryKeys.admin.all() });

  const verifyMutation = useMutation({
    mutationFn: (userId: number) => api.verifyUser(userId),
    onSuccess: async () => {
      setActionError('');
      await invalidateAdmin();
    },
    onError: (e) => setActionError(errorText(e)),
  });

  const roleMutation = useMutation({
    mutationFn: (vars: { userId: number; role: Role }) =>
      api.changeUserRole(vars.userId, vars.role),
    onSuccess: async () => {
      setActionError('');
      await invalidateAdmin();
      // 被调整的可能是当前登录账号（虽然界面会提示），刷新登录态兜底
      await queryClient.invalidateQueries({ queryKey: queryKeys.auth.me() });
    },
    onError: (e) => setActionError(errorText(e)),
  });

  const createStaffMutation = useMutation({
    mutationFn: () =>
      api.createStaff({
        username: staffForm.username.trim(),
        displayName: staffForm.displayName.trim(),
        email: staffForm.email.trim(),
        password: staffForm.password,
        role: staffForm.role,
        college: staffForm.college.trim() || undefined,
      }),
    onSuccess: async () => {
      setStaffForm(emptyStaffForm);
      setStaffError('');
      await invalidateAdmin();
    },
    onError: (e) => setStaffError(errorText(e)),
  });

  const submitStaff = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStaffError('');
    if (
      !staffForm.username.trim() ||
      !staffForm.displayName.trim() ||
      !staffForm.email.trim() ||
      !staffForm.password
    ) {
      setStaffError('工号、昵称、邮箱与初始密码均不能为空');
      return;
    }
    if (staffForm.password.length < 8) {
      setStaffError('初始密码至少 8 位');
      return;
    }
    createStaffMutation.mutate();
  };

  if (me?.role !== 'ADMIN') {
    return (
      <div className="form-page">
        <h1>管理后台</h1>
        <p className="muted">仅管理员可访问该页面。</p>
      </div>
    );
  }

  const users = usersQuery.data?.items ?? [];
  const total = usersQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const mismatches = reconciliationQuery.data ?? [];

  return (
    <div className="form-page">
      <h1>管理后台</h1>

      {actionError && (
        <p className="error" role="alert">
          操作失败：{actionError}
        </p>
      )}

      <section className="card">
        <h2>用户管理</h2>
        <div className="tabs">
          <button
            className={!verified ? 'active' : ''}
            onClick={() => {
              setVerified(false);
              setPage(1);
            }}
          >
            待认证
          </button>
          <button
            className={verified ? 'active' : ''}
            onClick={() => {
              setVerified(true);
              setPage(1);
            }}
          >
            已认证
          </button>
        </div>

        {usersQuery.isPending ? (
          <p className="muted">加载中…</p>
        ) : usersQuery.isError ? (
          <div>
            <p className="error" role="alert">
              加载失败：{errorText(usersQuery.error)}
            </p>
            <button onClick={() => void usersQuery.refetch()}>重试</button>
          </div>
        ) : users.length === 0 ? (
          <p className="muted">{verified ? '暂无已认证用户。' : '暂无待认证用户。'}</p>
        ) : (
          <>
            <table className="board">
              <thead>
                <tr>
                  <th>账号</th>
                  <th>昵称</th>
                  <th>角色</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.maskedUsername}</td>
                    <td>{u.displayName}</td>
                    <td>
                      <select
                        aria-label={`调整 ${u.displayName} 的角色`}
                        value={u.role}
                        disabled={roleMutation.isPending}
                        onChange={(e) =>
                          roleMutation.mutate({
                            userId: u.id,
                            role: e.target.value as Role,
                          })
                        }
                      >
                        {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{u.verified ? '已认证' : '未认证'}</td>
                    <td>
                      {!u.verified && (
                        <button
                          disabled={verifyMutation.isPending}
                          onClick={() => verifyMutation.mutate(u.id)}
                        >
                          通过认证
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div className="pagination">
                <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  上一页
                </button>
                <span className="muted">
                  第 {page} / {totalPages} 页（共 {total} 人）
                </span>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  下一页
                </button>
              </div>
            )}
          </>
        )}
      </section>

      <section className="card">
        <h2>创建教职工账号</h2>
        <form className="form-grid" onSubmit={submitStaff}>
          <label>
            工号
            <input
              value={staffForm.username}
              onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })}
            />
          </label>
          <label>
            昵称
            <input
              value={staffForm.displayName}
              onChange={(e) => setStaffForm({ ...staffForm, displayName: e.target.value })}
            />
          </label>
          <label>
            校园邮箱
            <input
              value={staffForm.email}
              onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
            />
          </label>
          <label>
            初始密码（至少 8 位）
            <input
              type="password"
              value={staffForm.password}
              onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
            />
          </label>
          <label>
            角色
            <select
              value={staffForm.role}
              onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as StaffRole })}
            >
              <option value="TA">助教</option>
              <option value="TEACHER">教师</option>
              <option value="ADMIN">管理员</option>
            </select>
          </label>
          <label>
            学院（可选）
            <input
              value={staffForm.college}
              onChange={(e) => setStaffForm({ ...staffForm, college: e.target.value })}
            />
          </label>
          <div className="actions">
            <button className="primary" type="submit" disabled={createStaffMutation.isPending}>
              {createStaffMutation.isPending ? '创建中…' : '创建账号'}
            </button>
          </div>
        </form>
        {staffError && (
          <p className="error" role="alert">
            {staffError}
          </p>
        )}
      </section>

      <section className="card">
        <h2>声誉账本对账</h2>
        <div className="actions">
          <button onClick={() => void reconciliationQuery.refetch()}>
            {reconciliationQuery.isFetching ? '对账中…' : '重新对账'}
          </button>
          <span className="muted">校验每个账户余额是否等于流水合计。</span>
        </div>
        {reconciliationQuery.isPending ? (
          <p className="muted">加载中…</p>
        ) : reconciliationQuery.isError ? (
          <p className="error" role="alert">
            对账失败：{errorText(reconciliationQuery.error)}
          </p>
        ) : mismatches.length === 0 ? (
          <p className="muted">账本一致，未发现异常账户。</p>
        ) : (
          <table className="board">
            <thead>
              <tr>
                <th>用户 ID</th>
                <th>账户声誉</th>
                <th>流水合计</th>
                <th>差额</th>
              </tr>
            </thead>
            <tbody>
              {mismatches.map((m) => (
                <tr key={m.userId}>
                  <td>{m.userId}</td>
                  <td>{m.accountReputation}</td>
                  <td>{m.ledgerSum}</td>
                  <td className="delta-minus">{m.accountReputation - m.ledgerSum}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
