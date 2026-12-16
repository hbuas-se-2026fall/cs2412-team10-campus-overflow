import { request } from './api/http';
import type { components } from './api/generated/schema';
import type {
  AdminUser,
  Bounty,
  Course,
  CourseMember,
  LeaderboardEntry,
  LeaderboardPeriod,
  LedgerEntry,
  Me,
  Notification,
  Page,
  QuestionDetail,
  QuestionSort,
  QuestionSummary,
  ReputationMismatch,
  ReputationProfile,
  Role,
  SearchResult,
} from './types';

export { ApiError } from './api/http';

/** 由 openapi-typescript 生成的契约类型；后端改动字段后重跑 `pnpm gen:api` 会在此反映。 */
type Schema<K extends keyof components['schemas']> = components['schemas'][K];

const get = <T>(path: string, params?: Record<string, unknown>) =>
  request<T>({ method: 'GET', url: path, params });
const post = <T>(path: string, body?: unknown) =>
  request<T>({ method: 'POST', url: path, data: body });
const put = <T>(path: string, body?: unknown) =>
  request<T>({ method: 'PUT', url: path, data: body });
const del = <T>(path: string) => request<T>({ method: 'DELETE', url: path });

export interface SearchParams {
  courseId?: number;
  tag?: string;
  sort?: QuestionSort;
  unanswered?: boolean;
  bounty?: boolean;
  page?: number;
  size?: number;
}

export interface AdminUserQuery {
  verified?: boolean;
  page?: number;
  size?: number;
}

export const api = {
  csrf: () => get<{ token: string }>('/v1/auth/csrf'),
  register: (body: Schema<'RegisterRequest'>) => post<{ id: number }>('/v1/auth/register', body),
  login: (username: string, password: string) =>
    request<Me>({
      method: 'POST',
      url: '/v1/auth/login',
      data: { username, password } satisfies Schema<'LoginRequest'>,
    }),
  logout: () => request<void>({ method: 'POST', url: '/v1/auth/logout' }),
  me: () => get<Me>('/v1/auth/me'),

  questions: (page = 1, courseId?: number, size = 20) =>
    get<Page<QuestionSummary>>(`/v1/questions`, {
      page,
      size,
      ...(courseId ? { courseId } : {}),
    }),
  question: (id: number) => get<QuestionDetail>(`/v1/questions/${id}`),
  ask: (body: Schema<'AskQuestionRequest'>) => post<{ id: number }>('/v1/questions', body),
  /** 编辑问题：提问者本人或课程管理者；请求体与发布一致（courseId 不参与修改）。 */
  updateQuestion: (id: number, body: Schema<'AskQuestionRequest'>) =>
    put<void>(`/v1/questions/${id}`, body),
  deleteQuestion: (id: number) => del(`/v1/questions/${id}`),
  answer: (questionId: number, body: string) =>
    post<{ id: number }>(`/v1/questions/${questionId}/answers`, {
      body,
    } satisfies Schema<'AnswerRequest'>),
  /** 编辑回答：回答作者本人或课程管理者。 */
  updateAnswer: (answerId: number, body: string) =>
    put<void>(`/v1/answers/${answerId}`, {
      body,
    } satisfies Schema<'AnswerRequest'>),
  accept: (questionId: number, answerId: number) =>
    put<void>(`/v1/questions/${questionId}/accepted-answer`, {
      answerId,
    } satisfies Schema<'AcceptRequest'>),
  endorse: (answerId: number) => post<void>(`/v1/answers/${answerId}/endorsement`),
  /** 删除/下架回答（软删除）：回答作者或课程管理者（含管理员）可调用。 */
  deleteAnswer: (answerId: number) => del<void>(`/v1/answers/${answerId}`),
  vote: (targetType: 'QUESTION' | 'ANSWER', targetId: number, value: -1 | 0 | 1) =>
    put<{ myVote: number; scoreDelta: number }>('/v1/votes', {
      targetType,
      targetId,
      value,
    } satisfies Schema<'VoteRequest'>),
  comment: (targetType: 'QUESTION' | 'ANSWER', targetId: number, body: string, parentId?: number) =>
    post<{ id: number }>('/v1/comments', {
      targetType,
      targetId,
      body,
      parentId,
    } satisfies Schema<'CommentRequest'>),

  /**
   * 搜索与筛选：q 可为空字符串（仅按 tag / unanswered / bounty / sort 筛选）。
   * 后端 SearchQuery 会把空白关键词归一为 null，`relevance` 无关键词时退化为最新。
   */
  search: (q: string, params: SearchParams = {}) => {
    const search = new URLSearchParams({ page: String(params.page ?? 1) });
    if (q.trim()) search.set('q', q.trim());
    if (params.courseId) search.set('courseId', String(params.courseId));
    if (params.tag) search.set('tag', params.tag);
    if (params.sort) search.set('sort', params.sort);
    if (params.unanswered) search.set('unanswered', 'true');
    if (params.bounty) search.set('bounty', 'true');
    if (params.size) search.set('size', String(params.size));
    return get<Page<SearchResult>>(`/v1/search/questions?${search}`);
  },
  related: (questionId: number) =>
    get<{ id: number; title: string; answerCount: number; accepted: boolean }[]>(
      `/v1/questions/${questionId}/related`,
    ),
  popularTags: () => get<{ name: string; questionCount: number }[]>('/v1/tags/popular?limit=15'),

  leaderboard: (period: LeaderboardPeriod, limit = 20) =>
    get<LeaderboardEntry[]>(`/v1/leaderboard`, { period, limit }),
  reputation: (userId: number) => get<ReputationProfile>(`/v1/users/${userId}/reputation`),
  ledger: (userId: number, page = 1, size = 10) =>
    get<Page<LedgerEntry>>(`/v1/users/${userId}/reputation/ledger`, { page, size }),
  /** 问题最新悬赏；无悬赏时后端返回 204（空响应），调用方归一为 null。 */
  bountyOf: (questionId: number) => get<Bounty | null>(`/v1/questions/${questionId}/bounty`),
  bounty: (questionId: number, points: number, days: number) =>
    post<{ id: number }>(`/v1/questions/${questionId}/bounty`, {
      points,
      days,
    } satisfies Schema<'BountyRequest'>),

  notifications: (page = 1, size = 20) =>
    get<Page<Notification>>('/v1/notifications', { page, size }),
  unreadCount: () => get<{ count: number }>('/v1/notifications/unread-count'),
  readNotification: (id: number) => post<void>(`/v1/notifications/${id}/read`, {}),
  readAll: () => post<{ updated: number }>('/v1/notifications/read-all', {}),

  courses: () => get<Course[]>('/v1/courses'),
  myCourses: () => get<Course[]>('/v1/courses/mine'),
  createCourse: (body: Schema<'CreateCourseRequest'>) => post<{ id: number }>('/v1/courses', body),
  joinCourse: (courseId: number) => post<void>(`/v1/courses/${courseId}/join`, {}),
  courseMembers: (courseId: number) => get<CourseMember[]>(`/v1/courses/${courseId}/members`),
  assignMemberRole: (courseId: number, userId: number, role: CourseMember['role']) =>
    put<void>(`/v1/courses/${courseId}/members/${userId}`, {
      role,
    } satisfies Schema<'AssignRoleRequest'>),

  adminUsers: (params: AdminUserQuery = {}) =>
    get<Page<AdminUser>>('/v1/admin/users', {
      page: params.page ?? 1,
      size: params.size ?? 20,
      ...(params.verified ? { verified: true } : {}),
    }),
  createStaff: (body: Schema<'CreateStaffRequest'>) =>
    post<{ id: number }>('/v1/admin/users', body),
  verifyUser: (userId: number) => post<void>(`/v1/admin/users/${userId}/verify`, {}),
  changeUserRole: (userId: number, role: Role) =>
    put<void>(`/v1/admin/users/${userId}/role`, {
      role,
    } satisfies Schema<'ChangeRoleRequest'>),
  reconciliation: () => get<ReputationMismatch[]>('/v1/admin/reputation/reconciliation'),
};
