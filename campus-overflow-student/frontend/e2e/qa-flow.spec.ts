import { expect, test } from '@playwright/test';

/**
 * Lab 7 要求「至少 1 条端到端测试」。这里是两条：
 *   ① 未登录 → 受保护路由被守卫送回登录页；
 *   ② 登录 → 提问 → 详情 → 回列表看到新问题（提问链路的完整闭环）。
 *
 * 为什么非要有这一层：前端单测把 api 全部 mock 掉，后端集成测试不经过浏览器，
 * 于是「CSRF 双提交 Cookie → Spring Session → nginx 反代 → @Valid 校验」这四道
 * 真实关卡没有任何测试穿过。这条用例走的就是这四道关卡。
 */

const ADMIN = { username: 'admin01', password: 'Campus2026' };

/** 每次运行生成唯一标题：既避免历史数据干扰断言，失败时也能在库里直接定位本次记录。 */
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
const TITLE = `E2E 冒烟 · 红黑树插入为什么要向上回溯（${stamp}）`;
const BODY =
  '按教材插入 12 之后根节点变红，向上调整了两次才恢复平衡。想知道第二次回溯究竟由哪个条件触发。';
const TAGS = '数据结构 红黑树';

/**
 * antd 的 Button 对「两个汉字」会自动插入空格（渲染成「登 录」），
 * 于是 accessible name 不是「登录」。用正则容错，避免为了测试去关产品行为。
 */
const LOGIN_BTN = /登\s*录/;
const LOGOUT_BTN = /退\s*出/;

test.describe('校园问答全链路', () => {
  test('未登录访问提问页：路由守卫把用户送回登录页', async ({ page }) => {
    await page.goto('/questions/new');

    // RequireAuth 先渲染「加载中…」等 /auth/me 落地，再 Navigate 到 /login
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel(/学号|工号/)).toBeVisible();
    await expect(page.getByRole('button', { name: LOGIN_BTN }).first()).toBeVisible();
  });

  test('登录 → 提问 → 详情 → 回到列表看到新问题', async ({ page }) => {
    // 1. 打开首页：index 路由应重定向到 /questions，列表经 nginx 反代从后端取到数据
    await page.goto('/');
    await expect(page).toHaveURL(/\/questions$/);
    await expect(page.getByRole('link', { name: 'CampusOverflow' })).toBeVisible();

    // 2. 未登录态点「登录」（登录态下这里是「退出」）
    await page.getByRole('button', { name: LOGIN_BTN }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel(/学号|工号/).fill(ADMIN.username);
    await page.getByLabel('密码').fill(ADMIN.password);
    // 提交按钮与上方 tab 同名「登录」，用 class 区分：tab 是 .tabs button，提交是 button.primary
    await page.locator('button.primary').click();

    // 3. 登录成功：Cookie 会话建立，界面切到已登录态
    await expect(page).toHaveURL(/\/questions$/);
    await expect(page.getByRole('button', { name: LOGOUT_BTN })).toBeVisible();

    // 4. 进提问页（受保护路由，登录后应放行）
    await page.getByRole('link', { name: '我要求助' }).click();
    await expect(page).toHaveURL(/\/questions\/new$/);

    // 5. 填表：标题 / 正文 / 标签，对应后端 Title、MarkdownBody、TagName 三处校验
    await page.getByPlaceholder(/红黑树插入后为什么/).fill(TITLE);
    await page.locator('textarea').fill(BODY);
    await page.getByPlaceholder('数据结构 红黑树').fill(TAGS);
    await page.getByRole('button', { name: '发布问题' }).click();

    // 6. 发布成功 → 跳到详情页，标题与正文由后端渲染（Markdown → HTML + sanitizer）
    await expect(page).toHaveURL(/\/questions\/\d+$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);
    await expect(page.getByText(BODY.slice(0, 12))).toBeVisible();
    await expect(page.getByText('0 个回答')).toBeVisible();

    // 7. 回列表：AskPage 发布时失效了 lists 缓存，新问题应立即可见（T-016 回归点）
    await page.getByRole('link', { name: '问题' }).click();
    await expect(page).toHaveURL(/\/questions$/);
    await expect(page.getByRole('link', { name: TITLE })).toBeVisible();

    // 8. 搜索：前端搜索框调用全文检索接口，命中刚发布的问题
    await page.getByLabel('搜索问题').fill('红黑树插入');
    await page.getByRole('button', { name: '搜索' }).click();
    await expect(page.getByRole('status')).toContainText('共找到');
    await expect(page.getByRole('link', { name: TITLE })).toBeVisible();
  });
});
