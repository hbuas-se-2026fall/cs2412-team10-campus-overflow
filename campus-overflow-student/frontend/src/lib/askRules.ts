/**
 * 提问与回答的前端校验规则：与后端领域对象保持同一口径，前后端各拦一道。
 * 后端为准（QA-1001 标题、QA-1002 问题正文、QA-1003 回答正文），这里只做提前提示。
 */

export const TITLE_MIN = 10;
export const TITLE_MAX = 150;
export const QUESTION_BODY_MIN = 10;
export const QUESTION_BODY_MAX = 2000;
export const ANSWER_BODY_MIN = 5;
export const ANSWER_BODY_MAX = 5000;
export const TAG_MAX_COUNT = 5;
export const TAG_MAX_LENGTH = 30;
export const BOUNTY_POINTS_MIN = 10;
export const BOUNTY_POINTS_MAX = 500;
export const BOUNTY_DAYS_MIN = 1;
export const BOUNTY_DAYS_MAX = 14;

/** 悬赏表单校验：与后端 BountyRequest 的 @Min/@Max 一致（积分 10–500、天数 1–14）。 */
export function validateBounty(points: number, days: number): string {
  if (!Number.isInteger(points) || points < BOUNTY_POINTS_MIN || points > BOUNTY_POINTS_MAX) {
    return `悬赏积分需为 ${BOUNTY_POINTS_MIN}–${BOUNTY_POINTS_MAX} 的整数`;
  }
  if (!Number.isInteger(days) || days < BOUNTY_DAYS_MIN || days > BOUNTY_DAYS_MAX) {
    return `悬赏有效天数需为 ${BOUNTY_DAYS_MIN}–${BOUNTY_DAYS_MAX} 的整数`;
  }
  return '';
}

/** 标签解析：逗号/空格分隔，去 #、去重、小写，与后端 Tags 值对象一致。 */
export function parseTags(raw: string): string[] {
  const seen = new Set<string>();
  raw
    .split(/[,，\s]+/)
    .map((tag) => tag.trim().replace(/^#+/, '').toLowerCase())
    .filter((tag) => tag.length > 0)
    .forEach((tag) => seen.add(tag));
  return Array.from(seen);
}

/** 标题：10–150 字。 */
export function validateTitle(title: string): string {
  const value = title.trim();
  if (value.length < TITLE_MIN) return `标题至少 ${TITLE_MIN} 字，请把问题说具体`;
  if (value.length > TITLE_MAX) return `标题最多 ${TITLE_MAX} 字，当前 ${value.length} 字`;
  return '';
}

/** 问题正文：10–2000 字。 */
export function validateQuestionBody(body: string): string {
  const value = body.trim();
  if (value.length < QUESTION_BODY_MIN)
    return `正文至少 ${QUESTION_BODY_MIN} 字：说明你尝试过什么、卡在哪里`;
  if (value.length > QUESTION_BODY_MAX)
    return `正文最多 ${QUESTION_BODY_MAX} 字，当前 ${value.length} 字`;
  return '';
}

/** 标签：1–5 个，单个不超过 30 字。 */
export function validateTags(tags: string[]): string {
  if (tags.length === 0) return '至少添加 1 个标签，方便同学检索';
  if (tags.length > TAG_MAX_COUNT) return `标签最多 ${TAG_MAX_COUNT} 个，当前 ${tags.length} 个`;
  const tooLong = tags.find((tag) => tag.length > TAG_MAX_LENGTH);
  if (tooLong) return `标签「${tooLong}」超过 ${TAG_MAX_LENGTH} 字`;
  return '';
}

/** 回答正文：5–5000 字。 */
export function validateAnswerBody(body: string): string {
  const value = body.trim();
  if (value.length < ANSWER_BODY_MIN) return `回答至少 ${ANSWER_BODY_MIN} 字`;
  if (value.length > ANSWER_BODY_MAX)
    return `回答最多 ${ANSWER_BODY_MAX} 字，当前 ${value.length} 字`;
  return '';
}

/** 后端错误码 → 字段提示，避免把 Problem Details 原文直接抛给用户。 */
const CODE_MESSAGES: Record<string, string> = {
  'QA-1001': '标题不符合要求（10–150 字）',
  'QA-1002': '正文不符合要求（10–2000 字）',
  'QA-1003': '回答正文不符合要求（5–5000 字）',
  'QA-1004': '标签不符合要求（1–5 个）',
  'QA-1008': '你没有权限执行该操作',
};

export function messageOfError(code: string, fallback: string): string {
  return CODE_MESSAGES[code] ?? fallback;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 极简 Markdown 预览：只处理代码块、行内代码、粗体与段落。
 * 正式渲染以服务端 commonmark + sanitizer 为准（见 ADR-007），预览仅用于写作时自查。
 */
export function renderMarkdownPreview(raw: string): string {
  const blocks = raw.split(/```/);
  return blocks
    .map((block, index) => {
      const escaped = escapeHtml(block);
      if (index % 2 === 1) {
        return `<pre><code>${escaped.replace(/^\n/, '')}</code></pre>`;
      }
      return escaped
        .split(/\n{2,}/)
        .filter((paragraph) => paragraph.trim().length > 0)
        .map((paragraph) => {
          const html = paragraph
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\n/g, '<br />');
          return `<p>${html}</p>`;
        })
        .join('');
    })
    .join('');
}
