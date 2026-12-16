import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// 开发期把 /api 代理到后端，避免跨域，也让会话 Cookie 与 CSRF 双提交在同源下正常工作。
// path alias：@ 指向 src，与 tsconfig.json 的 paths 保持一致。
// 测试相关配置独立放在 vitest.config.ts：生产构建不需要引入 vitest。
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8080', // 指向你的后端地址
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        // 第三方依赖按稳定维度拆包：页面本身已路由级懒加载，
        // 这里让 react / antd / 数据层的更新互不牵连浏览器缓存。
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          antd: ['antd'],
          data: ['@tanstack/react-query', 'axios'],
        },
      },
    },
  },
});
