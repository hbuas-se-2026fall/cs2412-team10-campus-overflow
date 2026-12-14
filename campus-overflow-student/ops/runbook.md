# CampusOverflow 运维手册 v1.0

| 项目 | 内容 |
| --- | --- |
| 负责人 | PO 唐志烽（@luck970） |
| 复核 | SM 左焱之（@Flagg32） |
| 适用范围 | 测试机单机 Docker 部署（`deploy/docker-compose.prod.yml`）与本地全栈演示（`deploy/docker-compose.yml`） |
| 最近更新 | 2026-12-13 |
| 对应交付物 | Lab 8 · 部署与上线；覆盖 `docs/lab8/evidence/runbook-ref.md` 要求的四块内容 |

## 0. 拓扑与环境前提

| 服务（compose service） | 容器名（由项目名派生） | 镜像 | 宿主端口 | 说明 |
| --- | --- | --- | --- | --- |
| mysql | `campus-overflow-mysql-1` | `mysql:8.4` | `${DB_PORT:-3306}` | 库 `campus_overflow`，应用账号 `campus` |
| redis | `campus-overflow-redis-1` | `redis:7-alpine` | 6379 | 会话与缓存 |
| backend | `campus-overflow-backend-1` | `ghcr.io/…/backend:${IMAGE_TAG}` | 8080 | Spring Boot，jlink 裁剪 JRE，`USER app` |
| web | `campus-overflow-web-1` | `ghcr.io/…/web:${IMAGE_TAG}` | 80 | `nginx-unprivileged` 反代 `/api` → backend |

容器名由 compose 项目名派生，**编排里不写 `container_name`**：写死（历史版本的 `co-mysql`）会让多份检出、多套编排互相顶掉容器，报 `Conflict. The container name "/co-mysql" is already in use`。运维命令一律用服务名，不要依赖固定容器名：`docker compose ps` / `docker compose exec mysql …` / `docker compose logs -f backend`。

前提条件：

1. Docker Engine ≥ 24 且 `docker compose` 插件为 v2（`docker compose version`，不是 `docker-compose`）。
2. 部署目录（默认 `/opt/campus-overflow`，含 `deploy/` 与 `.env`）已存在；`.env` 由 PO 按 `.env.example` 生成，**不入库**。
3. 部署账号在 `docker` 组内，且能被 CI 以 `SSH_USER` 免密登录。

> 两条启动路线可以混用：`deploy/docker-compose.yml`（库 `campus_overflow`、用户 `campus`）用于容器全栈；仓库根目录的 `docker-compose.yml`（项目名 `campus-overflow-deps`）只提供 mysql + redis 两个依赖容器，供「后端在本机进程里跑」的场景使用，库名 / 账号 / MySQL 参数与全栈完全一致。两者都不写死 `container_name`，容器名不会冲突；同时启动时只需错开宿主端口（如 `DB_PORT=3308`）。
>
> 本地演示可用等价的短入口：`cd campus-overflow-student && docker compose up -d`。该目录的 `docker-compose.yml` 只做 `include: deploy/docker-compose.yml`，并显式声明 `name: campus-overflow`（`include` 会忽略被包含文件的顶层 name），因此与 `-f deploy/docker-compose.yml` 共用同一数据卷与容器名，不会重复初始化。

## 1. 发布流程

发布入口是 `deploy/scripts/deploy.sh`，它把「pull → up → 等 readiness → 冒烟」四步串成六段可观测时序，**任何一段失败都停在原地并保留现场，不做重试**（重试只会掩盖问题）。

```bash
cd /opt/campus-overflow
bash deploy/scripts/deploy.sh <git-sha>          # 或 IMAGE_TAG=<sha> bash deploy/scripts/deploy.sh
```

| 段 | 动作 | 参数 | 失败现象与处置 |
| --- | --- | --- | --- |
| 1/6 pull | `docker compose pull backend web` | 镜像 tag = 本次 commit sha | `pull access denied` / `manifest unknown`：确认阶段 7 已推送该 sha；在宿主机执行 `docker login ghcr.io -u <user> -p <GHCR_TOKEN>`（token 需 `read:packages`） |
| 2/6 up | `up -d --no-deps backend web` | `--no-deps` 是硬要求 | `port is already allocated`：见 4.4；`no space left on device`：清理 `docker system df` 后重试 |
| 3/6 wait | 轮询 `/actuator/health/readiness` | 默认 90s，5s 一次 | 超时即视为失败（不重试）。先看 `docker compose -f deploy/docker-compose.prod.yml logs --tail=100 backend`，常见原因见 4.3 |
| 4/6 smoke | `bash deploy/scripts/smoke.sh` 四条断言 | 端口取 `SMOKE_BASE_URL`，默认 `http://127.0.0.1` | 断言失败见 4.1 / 4.2；脚本退出码非 0 直接进入失败分支 |
| 5/6 ok | 写 `.last-good-tag` + `docs/lab8/evidence/deploy-<sha>.txt` | — | 这一步失败意味着证据没落盘，需手工补记录 |
| 6/6 fail | 自动回滚到上一个好版本 | 见第 2 节 | 无历史 tag 时打印「需人工介入」并退出，不猜版本 |

`--no-deps` 不能省：不加它 compose 会连带重建 mysql / redis，一次发布就清空内置数据。数据库升级属于独立变更，不走应用发布流程。

冒烟断言（`smoke.sh`，四条，少一条就漏一类故障）：

| 断言 | 请求 | 期望 | 漏掉会怎样 |
| --- | --- | --- | --- |
| 1 | `GET /actuator/health` | 200 且 `status=UP` | 后端起不来也能判绿 |
| 2 | `GET /` | 200 | 前端容器挂了照样上线 |
| 3 | `POST /api/v1/auth/login` 空体（带 CSRF） | 400 | 参数校验链断裂无人发现 |
| 4 | 同上，不带 CSRF | 403 | CSRF 防护被关掉无人发现 |

> CI 阶段 6 的容器冒烟是**五条**（多一条「经反代取 `/api/v1/questions` 且响应含 `items`」），用于验证 nginx 反代链路；`smoke.sh` 的四条用于部署后验证。

## 2. 回滚流程

```bash
bash deploy/scripts/rollback.sh              # 回退到 deploy/.last-good-tag
bash deploy/scripts/rollback.sh <git-sha>    # 回退到指定版本
```

- **回退目标来源优先级**：命令行参数 > `deploy/.last-good-tag` > 报错退出。没有历史版本时脚本拒绝瞎猜。
- **只动应用层**：`up -d --no-deps backend web`，mysql / redis 不重建，库内数据不受影响。
- **回滚后如何复核**：脚本会自动等 readiness（18 次 × 5s）+ 复跑 `smoke.sh`；两条都通过才打印「回滚成功：当前运行版本 `<tag>`」。
- **复核仍失败**：脚本会打印 `compose ps` 与 `logs --tail=100 backend` 后以退出码 1 结束，此时保留现场，按第 4 节人工介入，不要反复重试。

`.last-good-tag` 由 `deploy.sh` 在冒烟通过后写入，因此它永远是「最近一次真正跑通过的版本」，不会因为一次失败发布被污染。

## 3. Secrets 说明

| Secret | 用途 | 配置位置 | 获取 / 生成方式 | 缺失后果 |
| --- | --- | --- | --- | --- |
| `GHCR_TOKEN` | 在宿主机或本地拉取 GHCR 镜像 | 宿主机 `docker login`；不进 GitHub Secrets（阶段 7 用内置 `GITHUB_TOKEN` 推送） | GitHub → Settings → Developer settings → Tokens (classic) → 勾 `read:packages` | `pull access denied`，无法回滚 |
| `SSH_HOST` | 测试机地址 | GitHub 仓库 Settings → Secrets → Actions | 由 SM 提供 | 阶段 8 打印「部署已跳过，缺少 Secrets」并 skip，阶段 9 随之 skip |
| `SSH_USER` | 部署账号（须在 `docker` 组） | 同上 | 由 SM 提供 | 同上 |
| `SSH_KEY` | 部署私钥 | 同上 | `ssh-keygen -t ed25519 -f deploy_key -N ""`；公钥追加到测试机 `~/.ssh/authorized_keys` | 同上 |
| `DB_PASSWORD` | MySQL 应用账号 `campus` 的密码 | 测试机 `.env`（与 `MYSQL_PASSWORD` 同值） | 与 DBA 约定，写入 `.env`；**不要写进 GitHub Secrets** | 后端 `Access denied for user 'campus'`，readiness 永不 UP |
| `CO_FIELD_KEY` | 字段加密密钥（Base64，32 字节） | 测试机 `.env` | `openssl rand -base64 32` | 后端启动即失败（`co.security.field-key 必须是 Base64 编码的 32 字节密钥`） |

`CO_FIELD_KEY` 的关键约束：**首次生成后必须长期固定**。它加密的是学号等敏感字段，换钥会导致历史密文无法解密，表现为老用户登录或资料读取异常。轮换需单独走数据迁移，不随发布进行。

阶段 8/9 需要 `SSH_HOST` / `SSH_USER` / `SSH_KEY` 三者齐备才会真正执行；缺任意一个，CI 会显式打印跳过原因并将该阶段标为 skipped（门禁对 skipped 放行，因此「九阶段全绿」不等于「部署成功」，需另看阶段 8 的日志）。

## 4. 故障排查

### 4.1 502 Bad Gateway（web 起了，backend 不可用）

1. `docker compose -f deploy/docker-compose.prod.yml ps` —— 看 `backend` 服务是否 `healthy`。
2. `docker compose ... logs --tail=100 backend` —— 找 `Application run failed` 或 `Caused by`。
3. 若容器 `Restarting`：按 4.5 处理。
4. 若容器在跑但 nginx 报 502：确认 `web` 的 `proxy_pass` 目标为 `http://backend:8080`，且 backend 确实监听 8080（`docker compose -f deploy/docker-compose.prod.yml exec backend wget -qO- http://localhost:8080/actuator/health`）。

### 4.2 500 Internal Server Error（请求已到后端）

1. 从响应体取 `traceId`，在日志中 `grep <traceId>`，拿到异常栈。
2. 常见成因是参数校验异常未被 `GlobalExceptionHandler` 覆盖，或领域不变式被违反后直接抛出未映射异常。
3. 用最小请求复现（`curl -i`），确认是业务分支还是通用兜底。

### 4.3 readiness 超时（容器在跑但一直不 UP）

按依赖顺序排查，不要跳步：

1. `docker compose ... ps` —— `mysql` / `redis` 是否都 `healthy`（compose 里 `depends_on` 用 `service_healthy`，任一个不健康 backend 根本不会启动）。
2. `docker compose ... logs --tail=50 mysql` —— 看是否 `Access denied`（1044 / 1045）：说明 `.env` 的 `DB_NAME` 与卷初始化时的 `MYSQL_DATABASE` 不一致。旧卷只能改回原库名或 `down -v` 重建。
3. `logs backend | grep Flyway` —— 迁移未跑完或迁移失败都会卡住就绪。
4. `logs backend | grep "field-key"` —— `CO_FIELD_KEY` 非法会直接退出。
5. `curl -s localhost:8080/actuator/health` 看 `components` 里哪一项 DOWN。

### 4.4 端口冲突

`Bind for 0.0.0.0:3306 failed: port is already allocated`

- 宿主机已有 MySQL：在 `.env` 里把 `DB_PORT` 改成 3307（`deploy/docker-compose.yml` 的 mysql 映射为 `${DB_PORT:-3306}:3306`）。容器内后端始终连 `mysql:3306`，不受影响。
- 80 / 8080 被占：停掉占用进程（`ss -ltnp | grep -E ':(80|8080)'`），或临时用 `SMOKE_BASE_URL` 指向别的端口做验证。

### 4.5 容器反复重启

`docker compose ... logs --tail=200 backend` 的**第一段**异常才是根因，后面的都是连锁反应。已知两类：

1. `Unknown database` / `Access denied` —— 库名或口令与数据卷不一致，见 4.3。
2. `Deadlock found when trying to get lock; try restarting transaction` + `INSERT INTO outbox_event` —— 演示数据初始化与发件箱中继在 `outbox_event` 的待投递区间上成环。修复方式是把中继的认领事务改为 `READ COMMITTED`（PR #97）。未合入前若偶发出现，重启一次通常能过，但必须记入回归单，不能当成偶发环境问题。

## 5. 常用命令

```bash
# 状态
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env ps

# 日志（后端最近 200 行）
docker compose -f deploy/docker-compose.prod.yml logs --tail=200 backend

# 当前运行版本
cat deploy/.last-good-tag

# 只重建应用层（不碰 mysql / redis）
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --no-deps backend web

# 手工冒烟
SMOKE_BASE_URL=http://127.0.0.1 bash deploy/scripts/smoke.sh

# 本地全栈演示（含前端构建，首次 10–15 分钟）
docker compose --env-file .env -f deploy/docker-compose.yml up -d --build
```

## 6. 本地全栈演示（验收用）

```bash
cd campus-overflow-student
cp .env.example .env                 # 样例自带可用的开发密钥（与 compose 默认一致），复制即可启动
                                     # 正式对外前再把 CO_FIELD_KEY 换成 openssl rand -base64 32 的输出
docker compose --env-file .env -f deploy/docker-compose.yml up -d --build
```

- `CO_FIELD_KEY` 必须是 Base64 编码、解码后正好 32 字节（`openssl rand -base64 32`，44 字符）。
  写成 `openssl rand -base64 48` 会解出 36 字节，backend 启动即退出

- 访问：前端 `http://localhost`，后端 `http://localhost:8080/actuator/health`
- 演示账号：`admin01` / `Campus2026`（`demo` profile 写入；正式环境去掉 `SPRING_PROFILES` 里的 `demo`）
- 宿主机 3306 已占用时，`.env` 设 `DB_PORT=3307`
- 需要监控栈：追加 `--profile observability`（Prometheus 9090 / Alertmanager 9093 / Grafana 3000）
- **局域网/其他机器访问（`http://<IP>`）必须保持 `COOKIE_SECURE=false`**：明文 HTTP 下浏览器会丢弃带 `Secure` 的会话 Cookie，表现为登录成功但刷新即掉线。上了 HTTPS 域名再设 `COOKIE_SECURE=true`
