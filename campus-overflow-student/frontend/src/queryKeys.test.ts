import { describe, expect, it } from 'vitest';

import { queryKeys } from './queryKeys';

/** React Query 的失效是前缀匹配：isPrefix(['questions','list'], ['questions','list',f]) === true。 */
function isPrefix(prefix: readonly unknown[], key: readonly unknown[]): boolean {
  return prefix.length <= key.length && prefix.every((segment, index) => segment === key[index]);
}

describe('queryKeys（缓存键层级约束）', () => {
  it('FE-18 lists() 必须是任意筛选条件 list() 的前缀，否则发布后列表不刷新', () => {
    const lists = queryKeys.questions.lists();
    const keys = [
      queryKeys.questions.list({ keyword: '', sort: 'newest', unanswered: false, page: 1 }),
      queryKeys.questions.list({ keyword: '红黑树', sort: 'votes', unanswered: true, page: 3 }),
      queryKeys.questions.list({
        keyword: 'x',
        tag: '数据结构',
        sort: 'newest',
        unanswered: false,
        page: 2,
      }),
    ];

    for (const key of keys) {
      expect(isPrefix(lists, key)).toBe(true);
    }
    // 反向不成立：单条筛选键不应反过来覆盖整个族
    expect(isPrefix(keys[0] ?? [], lists)).toBe(false);
  });

  it('FE-19 键族互不互为前缀，避免一次写操作误伤无关缓存', () => {
    const detail = queryKeys.questions.detail(1);
    const related = queryKeys.questions.related(1);
    const popularTags = queryKeys.questions.popularTags();

    expect(isPrefix(detail, related)).toBe(false);
    expect(isPrefix(related, detail)).toBe(false);
    expect(isPrefix(popularTags, detail)).toBe(false);
    expect(isPrefix(detail, popularTags)).toBe(false);

    // 同族内部：details() 是 detail(id) 的前缀，questions.all() 覆盖全部
    expect(isPrefix(queryKeys.questions.details(), detail)).toBe(true);
    expect(isPrefix(queryKeys.questions.all(), detail)).toBe(true);
    expect(isPrefix(queryKeys.questions.all(), queryKeys.questions.lists())).toBe(true);
  });

  it('FE-19b 声誉与未读消息同样按前缀设计', () => {
    expect(isPrefix(queryKeys.users.reputations(), queryKeys.users.reputation(7))).toBe(true);
    expect(isPrefix(queryKeys.notifications.all(), queryKeys.notifications.unread())).toBe(true);
    expect(isPrefix(['notifications', 'unread'], queryKeys.notifications.all())).toBe(false);
  });
});
