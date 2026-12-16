import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

/**
 * 用例间隔离：
 *
 * 1) 卸载 RTL 渲染树 —— vitest 未开 globals，RTL 的自动 cleanup 不会注册，
 *    不显式调用会残留 DOM，getBy* 在第二个用例里会命中上一个用例的节点；
 * 2) 清空 cookie —— http 拦截器从 document.cookie 读 XSRF-TOKEN，残留会让下一个用例
 *    误判为“已预取”，从而跳过 GET /v1/auth/csrf 分支。
 * 3) getComputedStyle 去伪元素参数 —— antd Modal 挂载时测量滚动条宽度会传 pseudoElt，
 *    jsdom 未实现该分支，会在 stderr 刷 “Not implemented” 噪声（返回值本身用不到）。
 */
const rawGetComputedStyle = window.getComputedStyle.bind(window);
window.getComputedStyle = ((element: Element) =>
  rawGetComputedStyle(element)) as typeof window.getComputedStyle;
afterEach(() => {
  cleanup();

  document.cookie.split('; ').forEach((pair) => {
    const name = pair.split('=')[0];
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  });
});
