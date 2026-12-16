import { lazy, Suspense, type ReactElement } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { AuthProvider, useAuth } from './auth';
import { AppShell } from './shared/AppShell';

// 路由级懒加载：各页面按需拉取，首屏只加载外壳、列表页与共享依赖。
const QuestionListPage = lazy(() => import('./pages/QuestionListPage'));
const AskPage = lazy(() => import('./pages/AskPage').then((m) => ({ default: m.AskPage })));
const EditQuestionPage = lazy(() =>
  import('./pages/EditQuestionPage').then((m) => ({ default: m.EditQuestionPage })),
);
const QuestionDetailPage = lazy(() =>
  import('./pages/QuestionDetailPage').then((m) => ({ default: m.QuestionDetailPage })),
);
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const LeaderboardPage = lazy(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage })),
);
const ReputationPage = lazy(() =>
  import('./pages/ReputationPage').then((m) => ({ default: m.ReputationPage })),
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
);
const CoursesPage = lazy(() =>
  import('./pages/CoursesPage').then((m) => ({ default: m.CoursesPage })),
);
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));

function RequireAuth({ children }: { children: ReactElement }) {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="muted">加载中…</p>;
  return me ? (
    children
  ) : (
    // 记录来源路径：登录成功后回到被拦截的页面，而不是一律回列表
    <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  );
}

function RequireAdmin({ children }: { children: ReactElement }) {
  const { me, loading } = useAuth();
  if (loading) return <p className="muted">加载中…</p>;
  if (!me) return <Navigate to="/login" replace />;
  if (me.role !== 'ADMIN') {
    return (
      <div className="form-page">
        <h1>无权访问</h1>
        <p className="muted">管理后台仅管理员可见。</p>
      </div>
    );
  }
  return children;
}

const pageFallback = <p className="muted">加载中…</p>;

/**
 * 路由对齐 Lab 5 Step 4：/questions、/questions/new、/questions/:id。
 * 旧路径 / 与 /ask 保留为重定向，避免既有链接与书签失效。
 */
export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={pageFallback}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<Navigate to="/questions" replace />} />
              <Route path="/questions" element={<QuestionListPage />} />
              <Route
                path="/questions/new"
                element={
                  <RequireAuth>
                    <AskPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/questions/:id/edit"
                element={
                  <RequireAuth>
                    <EditQuestionPage />
                  </RequireAuth>
                }
              />
              <Route path="/questions/:id" element={<QuestionDetailPage />} />
              <Route path="/ask" element={<Navigate to="/questions/new" replace />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/courses" element={<CoursesPage />} />
              <Route
                path="/reputation"
                element={
                  <RequireAuth>
                    <ReputationPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/notifications"
                element={
                  <RequireAuth>
                    <NotificationsPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/admin"
                element={
                  <RequireAdmin>
                    <AdminPage />
                  </RequireAdmin>
                }
              />
              <Route path="*" element={<Navigate to="/questions" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
