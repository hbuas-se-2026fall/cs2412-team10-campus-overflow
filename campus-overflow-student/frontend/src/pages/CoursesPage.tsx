import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { queryKeys } from '../queryKeys';
import type { Course, CourseMember } from '../types';

const ROLE_LABEL: Record<string, string> = {
  STUDENT: '学生',
  TA: '助教',
  TEACHER: '教师',
  ADMIN: '管理员',
};

const errorText = (e: unknown) =>
  e instanceof ApiError ? e.message : e instanceof Error ? e.message : String(e);

/**
 * 课程中心：课程列表、我的课程、加入课程、新建课程（教师/管理员）、
 * 课程成员及角色调整（课程教师/管理员）。对应后端 /v1/courses 系列接口。
 */
export function CoursesPage() {
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [form, setForm] = useState({ code: '', name: '', term: '' });
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');

  const coursesQuery = useQuery({
    queryKey: queryKeys.courses.list(),
    queryFn: () => api.courses(),
  });
  const mineQuery = useQuery({
    queryKey: queryKeys.courses.mine(),
    queryFn: () => api.myCourses(),
    enabled: me !== null,
  });
  const membersQuery = useQuery({
    queryKey: queryKeys.courses.members(selectedCourseId ?? 0),
    queryFn: () => api.courseMembers(selectedCourseId ?? 0),
    enabled: selectedCourseId !== null,
    retry: false,
  });

  const refreshCourses = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.courses.list() });
    await queryClient.invalidateQueries({ queryKey: queryKeys.courses.mine() });
    await queryClient.invalidateQueries({ queryKey: queryKeys.auth.me() });
  };

  const joinMutation = useMutation({
    mutationFn: (courseId: number) => api.joinCourse(courseId),
    onSuccess: refreshCourses,
    onError: (e) => setActionError(errorText(e)),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.createCourse({
        code: form.code.trim(),
        name: form.name.trim(),
        term: form.term.trim(),
      }),
    onSuccess: async ({ id }) => {
      setForm({ code: '', name: '', term: '' });
      setFormError('');
      await refreshCourses();
      setSelectedCourseId(id);
    },
    onError: (e) => setFormError(errorText(e)),
  });

  const roleMutation = useMutation({
    mutationFn: (vars: { userId: number; role: CourseMember['role'] }) =>
      api.assignMemberRole(selectedCourseId ?? 0, vars.userId, vars.role),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.courses.members(selectedCourseId ?? 0),
      });
      await refreshCourses();
    },
    onError: (e) => setActionError(errorText(e)),
  });

  const courses = coursesQuery.data ?? [];
  const mine = mineQuery.data ?? [];
  const selected = courses.find((c) => c.id === selectedCourseId) ?? null;
  const canCreate = me?.role === 'ADMIN' || me?.role === 'TEACHER';
  const canManageSelected =
    !!me && !!selected && (me.role === 'ADMIN' || selected.teacherId === me.id);

  const submitCreate = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError('');
    if (!form.code.trim() || !form.name.trim() || !form.term.trim()) {
      setFormError('课程代码、课程名称与学期均不能为空');
      return;
    }
    createMutation.mutate();
  };

  const selectCourse = (course: Course) => {
    setActionError('');
    setSelectedCourseId((current) => (current === course.id ? null : course.id));
  };

  return (
    <div className="form-page">
      <h1>课程</h1>

      {actionError && (
        <p className="error" role="alert">
          {actionError}
        </p>
      )}

      {me && (
        <section className="card">
          <h2>我的课程</h2>
          {mineQuery.isPending ? (
            <p className="muted">加载中…</p>
          ) : mineQuery.isError ? (
            <div>
              <p className="error" role="alert">
                加载失败：{errorText(mineQuery.error)}
              </p>
              <button onClick={() => void mineQuery.refetch()}>重试</button>
            </div>
          ) : mine.length === 0 ? (
            <p className="muted">还没有加入任何课程，可在下方全部课程中点击「加入课程」。</p>
          ) : (
            <ul className="plain">
              {mine.map((c) => (
                <li key={c.id}>
                  <b>{c.name}</b>
                  <span className="muted">
                    {' '}
                    · {c.code} · {c.term} · {c.teacherName ?? '未知教师'}
                  </span>
                  <span className="role"> {ROLE_LABEL[c.myRole ?? ''] ?? c.myRole}</span>
                  <button className="link" onClick={() => selectCourse(c)}>
                    {selectedCourseId === c.id ? '收起成员' : '查看成员'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="card">
        <h2>全部课程</h2>
        {coursesQuery.isPending ? (
          <p className="muted">加载中…</p>
        ) : coursesQuery.isError ? (
          <div>
            <p className="error" role="alert">
              加载失败：{errorText(coursesQuery.error)}
            </p>
            <button onClick={() => void coursesQuery.refetch()}>重试</button>
          </div>
        ) : courses.length === 0 ? (
          <p className="muted">暂无课程。</p>
        ) : (
          <table className="board">
            <thead>
              <tr>
                <th>课程</th>
                <th>代码</th>
                <th>学期</th>
                <th>教师</th>
                <th>我的角色</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {courses.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.code}</td>
                  <td>{c.term}</td>
                  <td>{c.teacherName ?? '-'}</td>
                  <td>{c.myRole ? ROLE_LABEL[c.myRole] : '未加入'}</td>
                  <td>
                    {c.myRole ? (
                      <button className="link" onClick={() => selectCourse(c)}>
                        {selectedCourseId === c.id ? '收起成员' : '查看成员'}
                      </button>
                    ) : me ? (
                      <button
                        disabled={joinMutation.isPending}
                        onClick={() => {
                          setActionError('');
                          joinMutation.mutate(c.id);
                        }}
                      >
                        加入课程
                      </button>
                    ) : (
                      <span className="muted">登录后可加入</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {selected && (
        <section className="card">
          <h2>课程成员 · {selected.name}</h2>
          {membersQuery.isPending ? (
            <p className="muted">加载中…</p>
          ) : membersQuery.isError ? (
            <div>
              <p className="error" role="alert">
                加载失败：{errorText(membersQuery.error)}
              </p>
              <button onClick={() => void membersQuery.refetch()}>重试</button>
            </div>
          ) : (
            <table className="board">
              <thead>
                <tr>
                  <th>成员</th>
                  <th>角色</th>
                </tr>
              </thead>
              <tbody>
                {(membersQuery.data ?? []).map((m) => (
                  <tr key={m.userId}>
                    <td>{m.displayName}</td>
                    <td>
                      {canManageSelected ? (
                        <select
                          aria-label={`调整 ${m.displayName} 的角色`}
                          value={m.role}
                          disabled={roleMutation.isPending}
                          onChange={(e) =>
                            roleMutation.mutate({
                              userId: m.userId,
                              role: e.target.value as CourseMember['role'],
                            })
                          }
                        >
                          <option value="STUDENT">学生</option>
                          <option value="TA">助教</option>
                          <option value="TEACHER">教师</option>
                        </select>
                      ) : (
                        (ROLE_LABEL[m.role] ?? m.role)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {canManageSelected && (
            <p className="muted">你是该课程的教师或管理员，可直接调整成员角色（如任命助教）。</p>
          )}
        </section>
      )}

      {canCreate && (
        <section className="card">
          <h2>新建课程</h2>
          <form className="toolbar" onSubmit={submitCreate}>
            <label>
              课程代码
              <input
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="如 CS2412"
              />
            </label>
            <label>
              课程名称
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="如 软件工程"
              />
            </label>
            <label>
              学期
              <input
                value={form.term}
                onChange={(e) => setForm({ ...form, term: e.target.value })}
                placeholder="如 2026-2027-1"
              />
            </label>
            <button className="primary" type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? '创建中…' : '创建课程'}
            </button>
          </form>
          {formError && (
            <p className="error" role="alert">
              {formError}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
