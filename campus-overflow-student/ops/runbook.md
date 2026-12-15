# CampusOverflow 运维手册 v1.0

| 项目 | 内容 |
| --- | --- |
| 负责人 | PO 唐志烽（@luck970） |
| 复核 | SM 左焱之（@Flagg32） |
| 适用范围 | 测试机单机 Docker 部署（`deploy/docker-compose.prod.yml`）与本地全栈演示（`deploy/docker-compose.yml`） |
| 最近更新 | 2026-12-15（按 main 当前内容逐项核对命令、路径、变量与行为） |
| 对应交付物 | Lab 8 · 部署与上线；覆盖 `docs/lab8/evidence/runbook-ref.md` 要求的四块内容 |

> 本手册的命令都在仓库当前 main 上核对过。仓库里有两套编排、三个入口文件、两个项目名，混用是最常见的出错来源，第 0 节先把它们分清。

## 0. 拓扑与环境前提

### 0.1 两套编排

| 项 | 本地 / 演示编排 `deploy/docker-compose.yml` | 生产编排 `deploy/docker-compose.prod.yml` |
| --- | --- | --- |
| 顶层项目名 | `name: campus-overflow` | 未声明，由 compose 文件所在目录派生（`deploy/` → 容器名 `deploy-*`）；以 `docker compose ps` 为准 |
| 镜像来源 | 本地 `build:`（`backend.Dockerfile` / `frontend.Dockerfile`） | `ghcr.io/hbuas-se-2026fall/cs2412-team10-campus-overflow/{backend,web}:${IMAGE_TAG:-latest}` |
| MySQL | `mysql:8.0.39`，宿主 `${DB_PORT:-3306}:3306` | `mysql:8.4`，只在容器网络内 `expose 3306`，**不映射宿主机** |
| Redis | `redis:7-alpine`，宿主 `6379:6379` | `redis:7-alpine`，只 `expose 6379` |
| backend | 宿主 `8080:8080` | 只 `expose 8080`（由 `web` 反代） |
| web | `80:8080`（容器内 nginx 监听 8080） | `80:8080` |
| 环境变量来源 | 显式传入 + 各变量默认值；可用 `--env-file .env` 覆盖 | `env_file: .env`（即 `deploy/.env`），`DB_PASSWORD` 必填（缺失直接报错退出） |
| 观测栈 | `--profile observability` 附带 prometheus / alertmanager / grafana | 不含观测栈 |

服务**一律不写 `container_name`**，容器名由项目名派生（本地全栈为 `campus-overflow-mysql-1`、`campus-overflow-backend-1` 等）。写死名字会让多份检出、多套编排互相顶掉容器，报 `Conflict. The container name "/co-mysql" is already in use`。运维命令一律用服务名：`docker compose ps` / `docker compose exec mysql …` / `docker compose logs -f backend`。

### 0.2 入口文件与两个项目名

| 入口文件 | 项目名 | 作用 |
| --- | --- | --- |
| `campus-overflow-student/docker-compose.yml` | `campus-overflow` | 一键全栈入口：只有 `name:` 与 `include: deploy/docker-compose.yml`，与 `-f deploy/docker-compose.yml` 操作同一套容器与数据卷 |
| `campus-overflow-student/deploy/docker-compose.yml` | `campus-overflow` | 服务定义的唯一事实来源（全栈 + 可选观测栈） |
| 仓库根 `docker-compose.yml` | `campus-overflow-deps` | 只含 `mysql` + `redis`，供「后端在本机进程里跑」的路线使用 |
| `campus-overflow-student/backend/docker-compose.yml` | `campus-overflow-deps` | `include: ../../docker-compose.yml` 的入口，在 `backend/` 下执行 `docker compose up -d` 等价于仓库根入口 |

三处入口的库名 / 账号 / MySQL 参数（`--ngram-token-size=2`、`--default-time-zone=+00:00` 等）完全一致：库 `campus_overflow`、应用账号 `campus` / `campus_dev_pwd`。`campus-overflow` 与 `campus-overflow-deps` 项目名不同，容器名不冲突；同时启动只需错开宿主端口，例如给依赖入口加 `DB_PORT=3308`（它有 `REDIS_PORT`，全栈入口的 `6379` 是写死的）。

> `include:` 需要 Docker Compose **≥ 2.20**；低于该版本会报 `additional property include is not allowed`。

### 0.3 前提条件

1. Docker Engine ≥ 24，`docker compose` 插件为 v2（`docker compose version`，不是旧版 `docker-compose`）。
2. 测试机上 `/opt/campus-overflow/` 存在，`deploy/` 下**预先放好 `deploy/.env`**（由 PO 按 `deploy/.env.example` 填写）。CI 阶段 8 每次只 scp 覆盖 `scripts/`、`docker-compose.prod.yml`、`nginx.conf`、`.env.example` 四项，**不覆盖、也不会创建 `.env`**。
3. 部署账号在 `docker` 组内，且能被 CI 以 `SSH_USER` 免密登录。
4. 测试机已登录 GHCR：`docker login ghcr.io -u <GitHub 用户>`（口令用带 `read:packages` 的 PAT）。CI 阶段 8 把 `GHCR_TOKEN` / `GHCR_USER` 注入的是 GitHub 侧步骤的环境变量，并没有经 ssh 透传到测试机，所以首次部署前需人工登录一次，凭据落在 `~/.docker/config.json`。

```text
# 测试机上的目录约定（deploy.sh 的默认值，全部可按实际位置覆盖）
/opt/campus-overflow/
├── deploy/
│   ├── .env                   # 真实变量，不入库
│   ├── .env.example
│   ├── docker-compose.prod.yml
│   ├── nginx.conf
│   ├── scripts/{deploy.sh,rollback.sh,smoke.sh}
│   ├── logs/                  # deploy.sh 写 deploy-<时间>.log
│   └── .last-good-tag         # smoke 通过后写入
└── docs/lab8/evidence/        # deploy-<sha>.txt 默认落在这里
```

## 1. 发布流程

发布入口是 `deploy/scripts/deploy.sh`，把「pull → up → 等 readiness → 冒烟」串成六段，**任何一段失败都停在原地并保留现场，不做重试**（重试只会掩盖问题）。

```bash
cd /opt/campus-overflow
bash deploy/scripts/deploy.sh <git-sha>          # 或 IMAGE_TAG=<sha> bash deploy/scripts/deploy.sh
```

| 段 | 动作 | 失败现象与处置 |
| --- | --- | --- |
| 1/6 pull | `docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env pull backend web` | `pull access denied`：测试机未 `docker login ghcr.io` 或无 `read:packages`；`manifest unknown`：阶段 7 未推该 sha，查 Actions「阶段 7/9 镜像推送」 |
| 2/6 up | `up -d --no-deps backend web` | `port is already allocated` 见 4.4；`no space left on device` 先 `docker system df` 清理 |
| 3/6 wait | 轮询 `/actuator/health/readiness`，默认 90s、每 5s 一次 | 超时即失败，不重试；看 `logs --tail=100 backend`，原因见 4.3 |
| 4/6 smoke | `bash deploy/scripts/smoke.sh` 四条断言 | 失败直接进 6/6；断言含义见下表，定位见 4.1 / 4.2 |
| 5/6 ok | 写 `deploy/.last-good-tag` 与 `<APP_DIR>/docs/lab8/evidence/deploy-<sha>.txt` | 证据未落盘需手工补记录 |
| 6/6 fail | 自动回滚到上一个好版本（`PREV_TAG`） | 没有历史 tag（首次部署）时打印「需人工介入」并退出，不猜版本 |

`--no-deps` 不能省：不加它 compose 会连带重建 mysql / redis，一次发布就清空内置数据。数据库升级属于独立变更，不走应用发布流程。

`smoke.sh` 四条断言：

| 断言 | 请求 | 期望 | 漏掉会怎样 |
| --- | --- | --- | --- |
| 1 | `GET /actuator/health`（路径可由 `SMOKE_HEALTH_PATH` 覆盖） | 200 且 `"status":"UP"` | 后端起不来也能判绿 |
| 2 | `GET /` | 200 | 前端容器挂了照样上线 |
| 3 | `POST /api/v1/auth/login` 空体（先取 CSRF token 再带） | 400 | 参数校验链断裂无人发现 |
| 4 | 同上，不带 CSRF | 403 | CSRF 双提交防护被关掉无人发现 |

CI 侧对应三段，别与 `smoke.sh` 混为一谈：

- **阶段 5b 端到端冒烟（Playwright）**：起本地全栈后用真实浏览器走前端页面，`pnpm e2e`（`campus-overflow-student/frontend`），与阶段 1 并行启动，不依赖测试机。
- **阶段 6/9 镜像构建 job 内的容器冒烟（五条，CI 自带）**：① `/actuator/health/readiness` 200 且 `status=UP`；② 前端首页 200；③ 经 nginx 反代 `GET /api/v1/questions` 200 且响应含 `items`；④ 空体登录 400；⑤ 无 CSRF 写请求 403。它在临时容器网络 `co-smoke` 上跑，不依赖测试机。
- **阶段 8/9 部署**：在 `main` 分支的 push 或手动触发且勾选部署时执行；scp 四个文件到 `/opt/campus-overflow/.deploy-staging/`，`mv` 进 `deploy/` 后执行 `deploy.sh <GITHUB_SHA>`。
- **阶段 9/9 冒烟**：ssh 到测试机跑 `smoke.sh`，失败时自动 ssh 执行 `rollback.sh`（见第 2 节），并把冒烟/回滚输出写进 Step Summary。

> 「九阶段全绿」不等于「部署成功」：阶段 8 在缺少 `SSH_HOST` / `SSH_USER` / `SSH_KEY` 时只打印跳过原因并标为 **skipped**，门禁对 skipped 放行。要看阶段 8 的日志与 `deploy-<sha>.txt` 是否真的产出。

## 2. 回滚流程

```bash
bash deploy/scripts/rollback.sh              # 回退到 deploy/.last-good-tag
bash deploy/scripts/rollback.sh <git-sha>    # 回退到指定版本
```

- **触发方式**：① CI 阶段 9 冒烟失败时自动 ssh 调用；② 人工执行。
- **回退目标来源优先级**：命令行参数 > `deploy/.last-good-tag` > 报错退出。没有历史版本时脚本拒绝猜测。
- **只动应用层**：`up -d --no-deps backend web`，mysql / redis 不重建，库内数据不受影响。
- **回滚后如何复核**：脚本自动轮询 readiness（18 次 × 5s）并复跑 `smoke.sh`；两者都过才打印「回滚成功：当前运行版本 `<tag>`」并退出 0。
- **仍失败**：打印 `compose ps` 与 `logs --tail=100 backend` 后以退出码 1 结束，保留现场，按第 4 节人工介入，不要反复重试。

`.last-good-tag` 由 `deploy.sh` 在冒烟通过后写入（回滚脚本不改写它），因此它始终是「最近一次真正跑通过的版本」。

## 3. Secrets 说明

先分清两层：**GitHub 侧**只放连接测试机所必需的凭据；**测试机 `deploy/.env`** 放应用运行变量。两者不要互填。

### 3.1 GitHub 仓库配置（Settings → Secrets and variables → Actions）

| 名称 | 类型 | 用途 | 缺失后果 |
| --- | --- | --- | --- |
| `SSH_HOST` | Secret | 阶段 8/9 登录测试机的地址 | 阶段 8 前置检查标 `skipped=true`，阶段 9 随之 skip |
| `SSH_USER` | Secret | 部署账号（须在 `docker` 组） | 同上 |
| `SSH_KEY` | Secret | 部署私钥（`ssh-keygen -t ed25519 -f deploy_key -N ""`，公钥写进测试机 `~/.ssh/authorized_keys`） | 同上 |
| `APP_URL` | Variable | 阶段 8 的 `environment.url` 显示地址 | 仅影响展示，不阻断部署 |

阶段 8 的前置检查只检查 `SSH_HOST` / `SSH_USER` / `SSH_KEY` 三项。镜像推送（阶段 7）与部署时登录 GHCR 都用 Actions 内置的 `GITHUB_TOKEN`（workflow 已声明 `permissions: packages: write`），**不需要**再配 `GHCR_TOKEN` Secret。

### 3.2 测试机 `deploy/.env`（不入库）

| 变量 | 用途 | 获取 / 生成方式 | 缺失或写错的现象 |
| --- | --- | --- | --- |
| `DB_PASSWORD` | MySQL 口令；生产编排同时用作 `MYSQL_ROOT_PASSWORD` 与 `MYSQL_PASSWORD`（应用账号 `campus`） | `openssl rand -base64 24` 等自定义；**必填**，缺失时 compose 直接报错退出 | 后端 `Access denied for user 'campus'`，readiness 永不 UP |
| `DB_NAME` | 库名，同时决定 `MYSQL_DATABASE` 与 backend 的 `DB_NAME` | 默认 `campus_overflow`，与数据卷初始化值保持一致 | 与旧卷不一致时 `Unknown database` |
| `DB_USER` | 应用账号 | 默认 `campus` | 账号与卷内授权不一致时 `Access denied` |
| `CO_FIELD_KEY` | 字段加密密钥（学号等） | `openssl rand -base64 32`（Base64 解码后正好 32 字节） | 非 Base64 或长度不对，后端启动即退出 |
| `SPRING_PROFILES_ACTIVE` | 生产 profile | `prod`（关闭 Swagger、严格校验、Cookie 默认 `Secure=true`）；本地编排读 `.env` 的 `SPRING_PROFILES`（如 `prod,demo`）并映射到它 | 写成 dev 会带调试端点上线 |
| `IMAGE_TAG` | 仅手工执行 `deploy.sh` 时可省略；由脚本或 CI 传入 | 本次提交 sha | 缺 tag 时 compose 用 `latest`，可能拉到非本次构建 |
| `GRAFANA_PASSWORD` | 仅本地 `observability` profile 的 Grafana 管理口令 | 默认 `admin`；生产编排不含 Grafana | — |

`CO_FIELD_KEY` 的关键约束：**首次生成后必须长期固定**。它加密学号等敏感字段，换钥会导致历史密文无法解密，表现为老用户登录或资料读取异常。轮换需单独走数据迁移，不随发布进行。仓库 `.env.example` 里的公开开发密钥仅限本地演示使用。

### 3.3 原分工表中的六个 Secret 名称对应关系

`docs/lab8/evidence/runbook-ref.md` 按旧口径列了六项，按当前实现对应如下：

| 名称 | 实际放在哪 | 说明 |
| --- | --- | --- |
| `GHCR_TOKEN` | **测试机**（`docker login` 用，带 `read:packages` 的 PAT） | 不再作为 GitHub Secret；阶段 7 用 `GITHUB_TOKEN` 推送 |
| `SSH_HOST` | GitHub Secret | 见 3.1 |
| `SSH_USER` | GitHub Secret | 见 3.1 |
| `SSH_KEY` | GitHub Secret | 见 3.1 |
| `DB_PASSWORD` | 测试机 `deploy/.env` | 不写进 GitHub Secrets，CI 不注入 |
| `CO_FIELD_KEY` | 测试机 `deploy/.env` | 同上；格式要求见 3.2 |

## 4. 故障排查

统一先拿三样现场，再动手：

```bash
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env ps
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env logs --tail=100 backend
curl -sS -i http://127.0.0.1/actuator/health/readiness
```

### 4.1 502 Bad Gateway（web 起了，backend 不可用）

1. `docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env ps`：看 `backend` 服务是否 `healthy`（prod 的 `web` 依赖 `backend` `service_healthy`，backend 起不来则 web 也不会起）。
2. `logs --tail=100 backend`：找 `Application run failed` 或 `Caused by`；容器 `Restarting` 转 4.5。
3. 容器在跑但 nginx 返回 502：核对 `deploy/nginx.conf` 的 `proxy_pass` 指向 `http://backend:8080`，并在容器内自查 `docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env exec backend wget -qO- http://localhost:8080/actuator/health`。

### 4.2 500 Internal Server Error（请求已到后端）

1. 取响应头 `X-Request-Id`（或请求时带上的同名头），这就是 `TraceIdFilter` 写进 MDC 的 `traceId`；在日志里 `grep <traceId>` 拿完整异常栈，不要从中间的包装异常猜。
2. 常见成因：参数校验异常未被全局异常处理器映射成 400；领域不变式被违反后直接抛出未映射异常。
3. 用最小请求 `curl -i` 复现，确认是业务分支还是兜底异常；同时看响应体里的 Problem Details `code` / `detail`。

### 4.3 readiness 超时（容器在跑但一直不 UP）

按依赖顺序排查，不要跳步：

1. `docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env ps`：`mysql` 是否 `healthy`、`redis` 是否在运行。生产编排里 backend 等 mysql `service_healthy`、redis `service_started`；本地编排两者都等 `service_healthy`。
2. `logs --tail=50 mysql`：看 `Access denied`（1044/1045）多为 `.env` 的 `DB_NAME` / `DB_USER` / `DB_PASSWORD` 与数据卷初始化时不一致（旧卷只能改回原值或 `down -v` 重建，注意 `down -v` 会清库）。
3. `logs backend | grep -i flyway`：表结构只由 Flyway 管理（`ddl-auto: none`），迁移未跑完或失败会卡住就绪。
4. `logs backend | grep -i "field-key\|字段解密"`：`CO_FIELD_KEY` 非 32 字节密钥会直接退出；改过密钥会导致演示数据初始化阶段报「字段解密失败（密钥是否被更换？）」。
5. `curl -s http://127.0.0.1/actuator/health` 看 `components` 里哪一项 DOWN；容器内自查用 `exec backend wget -qO- http://localhost:8080/actuator/health/readiness`，排除 nginx 与宿主网络因素。

### 4.4 端口冲突

- `Bind for 0.0.0.0:3306 failed`：本机已有 MySQL。在 `campus-overflow-student/.env` 设 `DB_PORT=3307`（`deploy/docker-compose.yml` 的 mysql 为 `${DB_PORT:-3306}:3306`；容器内后端始终连 `mysql:3306`）。仓库根依赖入口同样支持 `DB_PORT`。
- 6379 被占：`deploy/docker-compose.yml` 的 redis 端口写死 `6379:6379`（只有仓库根 `docker-compose.yml` 支持 `REDIS_PORT`），需停掉宿主 Redis；本机路线可直接 `REDIS_PORT=6380` 起依赖容器并让后端连新端口。
- 80 / 8080 被占（本地编排映射了这两个宿主端口）：`ss -ltnp | grep -E ':(80|8080)'` 停掉占用进程。生产编排只映射 80，backend 的 8080 不落到宿主机。

### 4.5 容器反复重启

`logs --tail=200 backend` 的**第一段**异常才是根因，其余是连锁反应。已知三类：

1. `Unknown database` / `Access denied`：库名或口令与数据卷不一致，见 4.3。
2. `co.security.field-key 必须是 Base64 编码的 32 字节密钥`：`CO_FIELD_KEY` 格式不对（`openssl rand -base64 32` 才是 32 字节；`-base64 48` 是 36 字节）。
3. `Deadlock found when trying to get lock … INSERT INTO outbox_event`：造数事务与发件箱中继在待投递区间上成环。**已在 PR #97 修复**（中继认领事务改为 `READ COMMITTED`，造数改为等待投递完成）。若仍出现，先确认运行镜像是否包含 #97 之后的提交，再查中继事务隔离级别是否被改回。

### 4.6 CI 阶段 3（静态质量）失败速查

| 日志关键字 | 原因 | 处置 |
| --- | --- | --- |
| `ERROR  packages field missing or empty` | `frontend/` 下存在缺 `packages` 字段的 `pnpm-workspace.yaml`，pnpm 9 把它当 workspace 根 | 删除该文件；esbuild 的构建许可写在 `package.json` 的 `pnpm.onlyBuiltDependencies` 即可 |
| `Cannot find module 'vitest'` | 加了 `*.test.ts` 但 `package.json` 没有对应依赖 | 补依赖并更新 `pnpm-lock.yaml`（CI 用 `--frozen-lockfile`） |
| `ERR_PNPM_OUTDATED_LOCKFILE` | 本地 pnpm 与锁文件版本不一致或改了依赖未提交锁文件 | 用与 CI 一致的 pnpm 9 重新生成锁文件 |

## 5. 常用命令

```bash
# 生产编排状态 / 日志（在 /opt/campus-overflow 下）
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env ps
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env logs --tail=200 backend

# 当前运行版本
cat deploy/.last-good-tag

# 只重建应用层（不碰 mysql / redis）
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --no-deps backend web

# 手工冒烟 / 回滚
SMOKE_BASE_URL=http://127.0.0.1 bash deploy/scripts/smoke.sh
bash deploy/scripts/rollback.sh

# 本地全栈演示（在 campus-overflow-student/ 下，含前端构建，首次 10–15 分钟）
docker compose --env-file .env -f deploy/docker-compose.yml up -d --build

# 前端单元测试与端到端冒烟（在 campus-overflow-student/frontend/ 下）
pnpm test
pnpm e2e
```

## 6. 本地全栈演示（验收用）

```bash
cd campus-overflow-student
cp .env.example .env                 # 样例自带与 compose 默认一致的开发密钥，复制即可启动
                                     # 正式对外前再把 CO_FIELD_KEY 换成 openssl rand -base64 32 的输出
docker compose --env-file .env -f deploy/docker-compose.yml up -d --build
# 等价短入口（项目名同为 campus-overflow，共用同一套容器与数据卷）：
# docker compose up -d --build
```

- `CO_FIELD_KEY` 必须是 Base64 编码、解码后正好 32 字节（`openssl rand -base64 32`，44 字符）。
- 访问：前端 `http://localhost`，后端 `http://localhost:8080/actuator/health`。
- 演示账号：`admin01` / `Campus2026`，另有教师 `T2001`、助教 `TA3001`、学生 `2023001`–`2023003`（`demo` profile 由 `DemoDataSeeder` 写入；正式环境去掉 `SPRING_PROFILES` 里的 `demo`）。
- 宿主机 3306 已占用时，`.env` 设 `DB_PORT=3307`。
- 需要监控栈：追加 `--profile observability`（见第 7 节）。
- **局域网 / 其他机器访问（`http://<IP>`）必须保持 `COOKIE_SECURE=false`**：明文 HTTP 下浏览器会丢弃带 `Secure` 的会话 Cookie，表现为登录成功但刷新即掉线。上了 HTTPS 域名再设 `COOKIE_SECURE=true`（生产 `prod` profile 默认即 `true`）。
- 改了 `CO_FIELD_KEY` 又想沿用旧数据卷，会导致演示数据初始化报「字段解密失败」：要么沿用原密钥，要么 `docker compose down -v` 清库重来（会清空数据）。

## 7. 监控与告警（本地 `observability` profile）

```bash
cd campus-overflow-student
docker compose --env-file .env -f deploy/docker-compose.yml --profile observability up -d
# 没有 .env 时可省略 --env-file，按 compose 默认值启动
```

| 组件 | 宿主端口 | 作用 |
| --- | --- | --- |
| Prometheus | 9090 | 抓取 `backend:8080/actuator/prometheus`（job `campus-overflow`），加载 `deploy/alerts.yml`，把告警推给 `alertmanager:9093` |
| Alertmanager | 9093 | 去重、分组、投递。默认读入库的占位 `deploy/alertmanager.yml`；存在 `deploy/alertmanager.local.yml`（不入库，含真实 SMTP / Webhook）时优先用它 |
| Grafana | 3000 | 自动加载数据源（uid `co-prometheus`）与看板 `CampusOverflow · 核心指标总览`（uid `co-overview`，7 个面板）；管理口令读 `${GRAFANA_PASSWORD:-admin}` |

当前三条告警规则（`deploy/alerts.yml`），在 Prometheus 的 `/alerts` 页面可查状态（pending / firing / inactive）：

| 规则 | 触发条件 | `for` | 处置方向 |
| --- | --- | --- | --- |
| `ApiP95High` | `http_server_requests_seconds` 直方图 P95 超阈值 | 5m | 先看 DB 慢查询与连接池，再看下游 |
| `ServerErrorRateHigh` | 5xx 占比超阈值 | 5m | 应用内异常升高，按 4.2 用 `X-Request-Id` 查日志 |
| `OutboxDeadLetter` | `co_outbox_dead_letters > 0` | 1m | 发件箱进入死信，需人工检查并重放 |

- P95 依赖 `application.yml` 的 `management.metrics.distribution.percentiles-histogram.http.server.requests: true`；`/actuator/prometheus` 里搜不到 `_bucket` 序列说明开关未生效，`ApiP95High` 不会触发。
- Alertmanager 不支持 `${ENV}` 替换，真实投递地址写 `deploy/alertmanager.local.yml`（已在 `.gitignore` 中）。
- 告警实测与看板截图见 `campus-overflow-student/docs/lab8/evidence/monitoring-alerts-ke1226.md`。

## 变更记录

| 版本 | 日期 | 变更 |
| --- | --- | --- |
| v1.0 | 2026-12-13 | 首版：发布/回滚/Secrets/故障排查/监控五章 |
| v1.0（修订） | 2026-12-15 | 按 main 当前内容核对：区分本地编排（mysql 8.0.39、映射宿主端口）与生产编排（mysql 8.4、仅暴露 80、项目名 `deploy`）；补三处入口与观测栈章节；Secrets 按实际拆分（GitHub Secrets 只查 SSH 三项、`GITHUB_TOKEN` 推送、测试机 `deploy/.env` 变量）；冒烟口径区分 `smoke.sh` 四条与 CI 阶段 6 五条；traceId 更正为响应头 `X-Request-Id`；outbox 死锁标注已由 PR #97 修复；补 CI 阶段 3 与监控告警速查 |
