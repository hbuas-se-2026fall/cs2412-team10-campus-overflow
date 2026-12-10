# ===== 构建阶段 =====
FROM node:20-alpine AS builder

# 固定 pnpm 9.15.9：与阶段 3 前端质量门的 pnpm 9 口径一致。
# 不用 pnpm@latest：pnpm 10+ 默认不执行依赖的构建脚本，esbuild 的 postinstall 不会跑，
# 镜像构建直接以 ERR_PNPM_IGNORED_BUILDS 失败（run #107/#108/#111/#133 都红在这一步）。
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

WORKDIR /app

# 镜像内没有 .git，husky 的 prepare 钩子无意义，显式关掉避免安装期报错
ENV HUSKY=0

# 先拷贝依赖文件利用缓存 (注意这里加上了 pnpm-lock.yaml)
COPY frontend/package.json frontend/pnpm-lock.yaml ./

# 安装依赖（--frozen-lockfile 保证不会修改 lockfile）
RUN pnpm install --frozen-lockfile

# 拷贝源码并构建
COPY frontend/ ./
RUN pnpm build

# ===== 运行阶段 =====
# 使用非 root 版本的 nginx 镜像
FROM nginxinc/nginx-unprivileged:1.27-alpine

# 拷贝 Nginx 配置
COPY deploy/nginx.conf /etc/nginx/nginx.conf

# 拷贝构建产物
COPY --from=builder /app/dist /usr/share/nginx/html

# 暴露 8080 端口（非 root 用户无法绑定 80 端口）
EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
