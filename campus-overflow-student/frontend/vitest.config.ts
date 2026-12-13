import { fileURLToPath, URL } from 'node:url';

import { defineConfig } from 'vitest/config';

// 单元测试配置单独成文件，而不是塞进 vite.config.ts：
//   vite.config.ts 的类型来自 vite 的 defineConfig，不带 test 字段，
//   混写要么报类型错、要么被迫加三斜线引用，两种都会让 CI 的 tsc 变红。
// environment 用 jsdom：http.ts 里读了 document.cookie、发了 window 事件，
//   纯 node 环境拿不到这些全局对象。
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    // 关掉全局注入：用例里显式 import { describe, it, expect }，
    // tsconfig 就不需要额外加 "types": ["vitest/globals"]，typecheck 直接过。
    globals: false,
  },
});
