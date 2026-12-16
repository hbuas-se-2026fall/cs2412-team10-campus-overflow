export type Role = 'STUDENT' | 'TA' | 'TEACHER' | 'ADMIN';

export interface Author {
  id: number;
  displayName: string;
  role: string;
  verified: boolean;
}
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
}

export interface Me {
  id: number;
  username: string;
  displayName: string;
  email: string;
  role: Role;
  verified: boolean;
  college?: string;
  className?: string;
  courses: { id: number; code: string; name: string; term: string; teacherName: string }[];
}

export interface QuestionSummary {
  id: number;
  title: string;
  excerpt: string;
  tags: string[];
  courseId?: number;
  author: Author;
  score: number;
  answerCount: number;
  viewCount: number;
  accepted: boolean;
  createdAt: string;
}

export interface Comment {
  id: number;
  author: Author;
  parentId?: number;
  body: string;
  createdAt: string;
}

export interface Answer {
  id: number;
  body: string;
  bodyHtml: string;
  author: Author;
  score: number;
  accepted: boolean;
  endorsedBy?: Author;
  myVote: number;
  canEdit: boolean;
  createdAt: string;
  comments: Comment[];
}

export interface QuestionDetail {
  id: number;
  title: string;
  body: string;
  bodyHtml: string;
  tags: string[];
  course?: { id: number; code: string; name: string };
  author: Author;
  score: number;
  answerCount: number;
  viewCount: number;
  acceptedAnswerId?: number;
  myVote: number;
  createdAt: string;
  permissions: { canEdit: boolean; canDelete: boolean; canAccept: boolean; canManage: boolean };
  comments: Comment[];
  answers: Answer[];
}

export interface SearchResult extends QuestionSummary {
  bountyOpen: boolean;
}
export interface LeaderboardEntry {
  rank: number;
  userId: number;
  displayName: string;
  verified: boolean;
  score: number;
}
export type LeaderboardPeriod = 'week' | 'month' | 'term' | 'all';

export interface Notification {
  id: number;
  type: string;
  title: string;
  link: string | null;
  read: boolean;
  /** 关联问题已被删除：标题带删除标记，link 为空，前端不再渲染跳转。 */
  invalidated: boolean;
  createdAt: string;
}
export interface ReputationProfile {
  userId: number;
  displayName: string;
  reputation: number;
  availablePoints?: number;
  frozenPoints?: number;
  badges: { code: string; name: string; description: string; awardedAt: string }[];
}

/** 声誉流水（只追加账本的一条记录）。 */
export interface LedgerEntry {
  id: number;
  reason: string;
  reasonLabel: string;
  delta: number;
  refType: string;
  refId: number;
  createdAt: string;
}

export type BountyStatus = 'OPEN' | 'CLOSED' | 'EXPIRED' | 'AWARDED';

/** 问题最新悬赏；无悬赏时接口返回 204，前端归一为 null。 */
export interface Bounty {
  id: number;
  questionId: number;
  sponsorId: number;
  sponsorName: string;
  points: number;
  status: BountyStatus;
  createdAt: string;
  expiresAt: string;
  winnerId?: number | null;
  answerId?: number | null;
}

export interface Course {
  id: number;
  code: string;
  name: string;
  term: string;
  teacherId?: number;
  teacherName?: string;
  myRole?: 'STUDENT' | 'TA' | 'TEACHER' | null;
}

export interface CourseMember {
  userId: number;
  displayName: string;
  role: 'STUDENT' | 'TA' | 'TEACHER';
}

export interface AdminUser {
  id: number;
  maskedUsername: string;
  displayName: string;
  role: Role;
  verified: boolean;
  college?: string | null;
  className?: string | null;
  createdAt: string;
}

export interface ReputationMismatch {
  userId: number;
  accountReputation: number;
  ledgerSum: number;
}

/** 搜索/筛选统一排序口径（后端 sort 枚举）。 */
export type QuestionSort = 'relevance' | 'newest' | 'active' | 'hot';
