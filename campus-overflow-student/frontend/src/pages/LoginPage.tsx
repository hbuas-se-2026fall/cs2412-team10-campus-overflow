import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { messageOfError } from '../lib/askRules';

type Mode = 'login' | 'register';

interface LoginForm {
  username: string;
  password: string;
  displayName: string;
  email: string;
  college: string;
  className: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 与后端 RegisterRequest / LoginRequest 的 Bean Validation 口径保持一致，前端先拦一道。 */
function validate(mode: Mode, form: LoginForm): string {
  const username = form.username.trim();
  if (!username) return '请输入学号或工号';
  if (mode === 'register' && (username.length < 4 || username.length > 20)) {
    return '学号/工号需为 4–20 个字符';
  }
  if (!form.password) return '请输入密码';
  if (mode === 'register' && (form.password.length < 8 || form.password.length > 64)) {
    return '密码需为 8–64 个字符';
  }
  if (mode === 'register') {
    const displayName = form.displayName.trim();
    if (displayName.length < 2 || displayName.length > 20) return '昵称需为 2–20 个字符';
    const email = form.email.trim();
    if (!email) return '请输入校园邮箱';
    if (!EMAIL_PATTERN.test(email)) return '邮箱格式不正确';
    if (form.college.trim().length > 50) return '学院最多 50 个字符';
    if (form.className.trim().length > 50) return '班级最多 50 个字符';
  }
  return '';
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  // 只接受站内路径，避免开放重定向
  const target = from && from.startsWith('/') && !from.startsWith('//') ? from : '/';
  const [mode, setMode] = useState<Mode>('login');
  const [form, setForm] = useState<LoginForm>({
    username: '',
    password: '',
    displayName: '',
    email: '',
    college: '',
    className: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
  };

  const submit = async () => {
    if (submitting) return;
    const invalid = validate(mode, form);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const username = form.username.trim();
      const password = form.password;
      if (mode === 'register') {
        await api.register({
          username,
          password,
          displayName: form.displayName.trim(),
          email: form.email.trim(),
          college: form.college.trim(),
          className: form.className.trim(),
        });
      }
      await login(username, password);
      navigate(target, { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? messageOfError(e.code, e.message) : (e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="form-page narrow">
      <div className="tabs">
        <button className={mode === 'login' ? 'active' : ''} onClick={() => switchMode('login')}>
          登录
        </button>
        <button
          className={mode === 'register' ? 'active' : ''}
          onClick={() => switchMode('register')}
        >
          注册
        </button>
      </div>
      <label>
        学号 / 工号
        <input value={form.username} onChange={set('username')} />
      </label>
      <label>
        密码
        <input type="password" value={form.password} onChange={set('password')} />
      </label>
      {mode === 'register' && (
        <>
          <label>
            昵称
            <input value={form.displayName} onChange={set('displayName')} />
          </label>
          <label>
            校园邮箱
            <input value={form.email} onChange={set('email')} />
          </label>
          <label>
            学院
            <input value={form.college} onChange={set('college')} />
          </label>
          <label>
            班级
            <input value={form.className} onChange={set('className')} />
          </label>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" onClick={submit} disabled={submitting}>
        {submitting ? '提交中…' : mode === 'login' ? '登录' : '注册并登录'}
      </button>
    </div>
  );
}
