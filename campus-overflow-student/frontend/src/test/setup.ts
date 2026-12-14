import { afterEach } from 'vitest';

/**
 * 用例间隔离：清空 cookie。
 * http 拦截器从 document.cookie 读 XSRF-TOKEN，上一个用例残留会让下一个用例
 * 误判为“已预取”，从而跳过 GET /v1/auth/csrf 分支。
 * （zustand store 是模块级单例，重置由 store.test.ts 的 beforeEach 负责。）
 */
afterEach(() => {
  document.cookie.split('; ').forEach((pair) => {
    const name = pair.split('=')[0];
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  });
});
