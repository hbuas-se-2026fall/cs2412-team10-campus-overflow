# ===== 构建阶段 =====
FROM node:20-alpine AS builder

# 开启 corepack 并使用 pnpm
RUN corepack enable && corepack prepare pnpm@9 --activate
# 固定为 pnpm 9：与 .github/workflows/ci.yml 前端 job 的 pnpm/action-setup version 一致。
# 不用 pnpm@latest：pnpm 10+ 默认忽略依赖构建脚本，CI 中会以 ERR_PNPM_IGNORED_BUILDS 判错，
# 导致 esbuild 的 postinstall 未执行、镜像构建失败（run #107/#108/#111）。

WORKDIR /app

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
#
# 注意：deploy/nginx.conf 的内容只是单个 server{} 块（站点配置），不是完整的
# 主配置。必须落到 conf.d/ 由主配置的 include 引入，不能覆盖 /etc/nginx/nginx.conf
# —— 主配置缺了 events{} 与 http{} 外层，nginx 启动即报
#   [emerg] "server" directive is not allowed here in /etc/nginx/nginx.conf:1
# 并退出，容器 Exited。此前 CI 的镜像 job 只 build 不 run，所以这个缺陷一直没暴露
# （阶段 6 的容器冒烟接上后立刻抓到：GET / 返回 000）。
# 镜像自带 conf.d/default.conf 会抢 8080 端口的 location /，先删掉再放自己的。
RUN rm -f /etc/nginx/conf.d/default.conf
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf

# 拷贝构建产物
COPY --from=builder /app/dist /usr/share/nginx/html

# 暴露 8080 端口（非 root 用户无法绑定 80 端口）
EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]