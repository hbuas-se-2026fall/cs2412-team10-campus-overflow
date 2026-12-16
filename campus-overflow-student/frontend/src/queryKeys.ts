/** 查询键集中定义：所有 useQuery 与缓存失效都从这里取键，避免字面量散落导致漏失效。 */

export interface QuestionListFilters {
  keyword: string;
  tag?: string;
  sort: string;
  unanswered: boolean;
  page: number;
}

export const queryKeys = {
  auth: {
    all: () => ['auth'] as const,
    me: () => [...queryKeys.auth.all(), 'me'] as const,
    csrf: () => [...queryKeys.auth.all(), 'csrf'] as const,
  },
  questions: {
    all: () => ['questions'] as const,
    // lists 是 list 的前缀：失效整个列表族时无需关心当前筛选条件
    lists: () => [...queryKeys.questions.all(), 'list'] as const,
    list: (filters: QuestionListFilters) => [...queryKeys.questions.lists(), filters] as const,
    details: () => [...queryKeys.questions.all(), 'detail'] as const,
    detail: (questionId: number) => [...queryKeys.questions.details(), questionId] as const,
    related: (questionId: number) => [...queryKeys.questions.all(), 'related', questionId] as const,
    popularTags: () => [...queryKeys.questions.all(), 'popular-tags'] as const,
    bounties: () => [...queryKeys.questions.all(), 'bounty'] as const,
    bounty: (questionId: number) => [...queryKeys.questions.bounties(), questionId] as const,
  },
  users: {
    all: () => ['users'] as const,
    // reputations 是 reputation 的前缀：需要整体刷新声誉档案时按前缀失效
    reputations: () => [...queryKeys.users.all(), 'reputation'] as const,
    reputation: (userId: number) => [...queryKeys.users.reputations(), userId] as const,
    ledgers: () => [...queryKeys.users.all(), 'ledger'] as const,
    ledger: (userId: number, page: number) => [...queryKeys.users.ledgers(), userId, page] as const,
  },
  notifications: {
    all: () => ['notifications'] as const,
    unread: () => [...queryKeys.notifications.all(), 'unread'] as const,
    lists: () => [...queryKeys.notifications.all(), 'list'] as const,
    list: (page: number) => [...queryKeys.notifications.lists(), page] as const,
  },
  leaderboard: {
    all: () => ['leaderboard'] as const,
    top: (period: string) => [...queryKeys.leaderboard.all(), period] as const,
  },
  courses: {
    all: () => ['courses'] as const,
    list: () => [...queryKeys.courses.all(), 'list'] as const,
    mine: () => [...queryKeys.courses.all(), 'mine'] as const,
    members: (courseId: number) => [...queryKeys.courses.all(), 'members', courseId] as const,
  },
  admin: {
    all: () => ['admin'] as const,
    users: (query: { verified: boolean; page: number }) =>
      [...queryKeys.admin.all(), 'users', query] as const,
    reconciliation: () => [...queryKeys.admin.all(), 'reconciliation'] as const,
  },
};
