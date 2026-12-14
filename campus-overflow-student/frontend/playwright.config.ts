import { defineConfig, devices } from '@playwright/test';

/**
 * 端到端（Lab 7「至少 1 条」）：真实浏览器 → nginx → Spring Boot → MySQL 全链路。
 *
 * 与 vitest 的分工：
 *   vitest（src 下的组件测试）证明单个组件、拦截器、纯函数各自正确；
 *   Playwright（e2e/）证明这四段串起来仍然通 —— 前端单测里全部是 mock，绕过了
 *   CSRF 双提交 Cookie、Spring Session 会话、nginx 反代与后端校验四道真实关卡。
 *
 * 不配 webServer：本套测试必须打在已经起好的完整栈上（docker compose 四个容器）。
 * 用 webServer 起 vite dev server 会绕过 nginx 与后端镜像，测出来的是另一套东西。
 * 起栈方式见 README 9.x；CI 里由「阶段 5b」负责 up/teardown。
 *
 * baseURL 可覆盖：E2E_BASE_URL=http://localhost:8080 之类，便于指向测试环境。
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost';

/**
 * 本机没有下载 Chromium 时可用系统浏览器：E2E_CHANNEL=chrome（或 msedge）。
 * CI 保持默认（用 playwright install 装好的 chromium），避免依赖 runner 自带浏览器。
 */
const channel = process.env.E2E_CHANNEL;

export default defineConfig({
  testDir: './e2e',
  // 用例之间共享同一份后端数据与登录态，串行执行避免相互踩数据
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
    : [['list']],
  outputDir: 'test-results',
  use: {
    baseURL,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    // 失败留证：trace 可在 playwright show-trace 里逐帧回看，截图便于直接贴进实验报告
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    // 录像默认关闭：它依赖 playwright 自带的 ffmpeg，未执行 install 的机器上会直接报
    // 「Executable doesn't exist …ffmpeg」，把失败原因引到无关的地方。需要时 E2E_VIDEO=1。
    video: process.env.E2E_VIDEO === '1' ? 'retain-on-failure' : 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) },
    },
  ],
});
