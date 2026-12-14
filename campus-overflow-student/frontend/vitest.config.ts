import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * 单测配置独立于 vite.config.ts：生产构建（pnpm build / 镜像 builder 阶段）不引入 vitest。
 * alias 与 vite.config.ts 保持一致，页面里 `@/api` 这类导入在测试中同样可用。
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      // 只统计业务规则与请求层这类无渲染成本的模块；页面组件不进阈值，
      // 避免为了数字写只跑一遍 render 的空断言。
      include: ['src/lib/**', 'src/shared/store.ts', 'src/api/http.ts', 'src/queryKeys.ts'],
      thresholds: { lines: 85, functions: 85, branches: 75, statements: 85 },
    },
  },
});
