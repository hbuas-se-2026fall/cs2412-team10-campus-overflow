import { beforeEach, describe, expect, it } from 'vitest';

import { useQuestionFilterStore } from './store';

/**
 * zustand store 是模块级单例：每个用例前显式 reset，
 * 否则上一个用例的筛选条件会当作初始值，掩盖“reset 不完整”这类缺陷。
 */
describe('useQuestionFilterStore（客户端筛选状态）', () => {
  beforeEach(() => {
    useQuestionFilterStore.getState().reset();
  });

  it('FE-15 初始值：关键词空、排序 newest、只看未解决为 false、无激活标签', () => {
    const state = useQuestionFilterStore.getState();
    expect(state.keyword).toBe('');
    expect(state.sort).toBe('newest');
    expect(state.unanswered).toBe(false);
    expect(state.activeTag).toBeUndefined();
  });

  it('FE-16 单字段更新不污染其它字段', () => {
    useQuestionFilterStore.getState().setKeyword('红黑树');
    expect(useQuestionFilterStore.getState()).toMatchObject({
      keyword: '红黑树',
      sort: 'newest',
      unanswered: false,
    });

    useQuestionFilterStore.getState().setSort('votes');
    useQuestionFilterStore.getState().setActiveTag('数据结构');
    useQuestionFilterStore.getState().setUnanswered(true);

    expect(useQuestionFilterStore.getState()).toMatchObject({
      keyword: '红黑树',
      sort: 'votes',
      activeTag: '数据结构',
      unanswered: true,
    });
  });

  it('FE-17 reset 恢复初始值，activeTag 回到 undefined 而不是空串', () => {
    const { setKeyword, setActiveTag, setSort, setUnanswered, reset } =
      useQuestionFilterStore.getState();
    setKeyword('算法');
    setActiveTag('图论');
    setSort('unanswered');
    setUnanswered(true);

    reset();

    const state = useQuestionFilterStore.getState();
    expect(state.keyword).toBe('');
    expect(state.sort).toBe('newest');
    expect(state.unanswered).toBe(false);
    expect(state.activeTag).toBeUndefined();
  });
});
