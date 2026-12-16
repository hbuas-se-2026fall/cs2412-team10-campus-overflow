import { describe, expect, it } from 'vitest';

import {
  ANSWER_BODY_MAX,
  QUESTION_BODY_MAX,
  TITLE_MAX,
  messageOfError,
  parseTags,
  renderMarkdownPreview,
  validateAnswerBody,
  validateBounty,
  validateQuestionBody,
  validateTags,
  validateTitle,
} from './askRules';

/** 构造指定长度的字符串：避免用 'x'.repeat(n) 时看不出“中文按字数计”的意图。 */
const chars = (n: number): string => '字'.repeat(n);

describe('parseTags（与后端 Tags 值对象同口径）', () => {
  it('FE-01 中英文逗号、空格、换行混用都能切分', () => {
    expect(parseTags('数据结构, 红黑树，算法  树\n图论')).toEqual([
      '数据结构',
      '红黑树',
      '算法',
      '树',
      '图论',
    ]);
  });

  it('FE-02 去 # 前缀、忽略大小写后去重', () => {
    expect(parseTags('#DataStructure dataStructure  DATASTRUCTURE')).toEqual(['datastructure']);
  });

  it('FE-03 空输入与纯分隔符返回空数组', () => {
    expect(parseTags('')).toEqual([]);
    expect(parseTags('  , ，\n ')).toEqual([]);
  });
});

describe('validateTitle（10–150 字）', () => {
  it('FE-04 边界：9 字拦截、10 字通过、150 字通过、151 字拦截', () => {
    expect(validateTitle(chars(9))).toContain('至少 10 字');
    expect(validateTitle(chars(10))).toBe('');
    expect(validateTitle(chars(TITLE_MAX))).toBe('');
    expect(validateTitle(chars(TITLE_MAX + 1))).toContain('最多 150 字');
  });

  it('FE-04b 长度按 trim 后计算：前后空格不计入也不放松下限', () => {
    expect(validateTitle(`  ${chars(10)}  `)).toBe('');
    expect(validateTitle('   ')).toContain('至少 10 字');
  });
});

describe('validateQuestionBody（10–2000 字）', () => {
  it('FE-05 边界：9 / 10 / 2000 / 2001', () => {
    expect(validateQuestionBody(chars(9))).toContain('至少 10 字');
    expect(validateQuestionBody(chars(10))).toBe('');
    expect(validateQuestionBody(chars(QUESTION_BODY_MAX))).toBe('');
    expect(validateQuestionBody(chars(QUESTION_BODY_MAX + 1))).toContain('最多 2000 字');
  });
});

describe('validateAnswerBody（5–5000 字）', () => {
  it('FE-06 边界：4 / 5 / 5000 / 5001', () => {
    expect(validateAnswerBody(chars(4))).toContain('至少 5 字');
    expect(validateAnswerBody(chars(5))).toBe('');
    expect(validateAnswerBody(chars(ANSWER_BODY_MAX))).toBe('');
    expect(validateAnswerBody(chars(ANSWER_BODY_MAX + 1))).toContain('最多 5000 字');
  });
});

describe('validateTags（1–5 个，单个 ≤ 30 字）', () => {
  it('FE-07 数量与单标签长度', () => {
    expect(validateTags([])).toContain('至少添加 1 个标签');
    expect(validateTags(['a', 'b', 'c', 'd', 'e'])).toBe('');
    expect(validateTags(['a', 'b', 'c', 'd', 'e', 'f'])).toContain('最多 5 个');

    const tooLong = '标'.repeat(31);
    expect(validateTags([tooLong])).toBe(`标签「${tooLong}」超过 30 字`);
    expect(validateTags(['标'.repeat(30)])).toBe('');
  });
});

describe('messageOfError（后端错误码 → 字段提示）', () => {
  it('FE-08 已知码命中映射，未知码回退后端原文', () => {
    expect(messageOfError('QA-1001', 'fallback')).toContain('10–150 字');
    expect(messageOfError('QA-1002', 'fallback')).toContain('10–2000 字');
    expect(messageOfError('QA-1003', 'fallback')).toContain('5–5000 字');
    expect(messageOfError('QA-1004', 'fallback')).toContain('1–5 个');
    expect(messageOfError('QA-1008', 'fallback')).toContain('没有权限');
    expect(messageOfError('SYS-000', '后端原文')).toBe('后端原文');
  });
});

describe('renderMarkdownPreview（写作自查预览）', () => {
  it('FE-09 先转义 HTML，注入标签不会进入输出', () => {
    const html = renderMarkdownPreview('<img src=x onerror="alert(1)">');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('&quot;');
  });

  it('FE-10 代码块 / 行内代码 / 粗体 / 段落', () => {
    expect(renderMarkdownPreview('```\nconst a = 1;\n```')).toBe(
      '<pre><code>const a = 1;\n</code></pre>',
    );
    expect(renderMarkdownPreview('用 `pnpm test` 跑')).toContain('<code>pnpm test</code>');
    expect(renderMarkdownPreview('**关键**结论')).toContain('<strong>关键</strong>');
    expect(renderMarkdownPreview('第一段\n\n第二段')).toBe('<p>第一段</p><p>第二段</p>');
  });

  it('FE-10b 空段落不产生空标签，换行转为 <br />', () => {
    expect(renderMarkdownPreview('')).toBe('');
    expect(renderMarkdownPreview('a\n\n\n\nb')).toBe('<p>a</p><p>b</p>');
    expect(renderMarkdownPreview('第一行\n第二行')).toBe('<p>第一行<br />第二行</p>');
  });
});

describe('validateBounty（悬赏积分 10–500 整数、天数 1–14 整数）', () => {
  it('FE-42 边界值通过，越界与非整数被拦截', () => {
    expect(validateBounty(10, 1)).toBe('');
    expect(validateBounty(500, 14)).toBe('');
    expect(validateBounty(9, 7)).toContain('10–500');
    expect(validateBounty(501, 7)).toContain('10–500');
    expect(validateBounty(50.5, 7)).toContain('10–500');
    expect(validateBounty(50, 0)).toContain('1–14');
    expect(validateBounty(50, 15)).toContain('1–14');
    expect(validateBounty(50, 3.5)).toContain('1–14');
  });
});
