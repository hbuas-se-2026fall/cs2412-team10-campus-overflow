# CampusOverflow 运维手册 v1.0

> 适用对象：接手测试机 `co-*` 容器的任何人（含未参与开发的评审老师）。
> 目标：只照本手册，不看代码、不问当事人，也能完成一次发布、一次回滚，并把常见故障定位到层。
> 对应任务：P1-8（Lab 8）。与之配套的脚本：`campus-overflow-student/deploy/scripts/deploy.sh`、`rollback.sh`、`smoke.sh`。

## 0. 前提与环境

| 项 | 要求 | 怎么确认 |
| --- | --- | --- |
| 宿主机 | Linux，已装 Docker 24+ 与 Docker Compose **2.20+** | `docker compose version`（根 `docker-compose.yml` 用了 `include:`，低于 2.20 直接解析失败） |
| 工作目录 | `/opt/campus-overflow`（脚本会按自身位置推导，不写死） | `cd /opt/campus-overflow/campus-overflow-student && ls deploy` |
| 编排文件 | `deploy/docker-compose.yml`（测试机全栈）<br>`deploy/docker-compose.prod.yml`（生产、镜像按 `IMAGE_TAG` 拉取） | `docker compose -f deploy/docker-compose.yml config --quiet` 无输出即合法 |
| 环境变量 | 由 `deploy/.env` 提供，模板见 `deploy/.env.example` | `test -f deploy/.env \|\| cp deploy/.env.example deploy/.env` |
| 容器命名 | `co-mysql` / `co-redis` / `co-backend` / `co-web`（观测栈 `co-prometheus` / `co-alertmanager` / `co-grafana`） | `docker compose -f deploy/docker-compose.yml ps` |

对外只开 `APP_PORT`（默认 80）。`3306`、`6379`、`9090` 一律不映射到宿主机，排查请在容器网络内做。

健康探针三个层级，用途不同，别混用：

| 端点 | 含义 | 用在哪 |
| --- | --- | --- |
| `/actuator/health/liveness` | 进程活着 | 容器重启判定 |
| `/actuator/health/readiness` | **可以接流量**（DB/Redis 已连上） | 发布准入、回滚判定 |
| `/actuator/health` | 汇总 | 冒烟断言 1 |

## 1. 发布流程

一键：`bash deploy/scripts/deploy.sh <git-sha>`。脚本按六步串行，任一步失败即停并保留现场（不重试、不 `down`）。

下面是手工等价流程，以及**每一步失败时该做什么**。四步的顺序不可调换：先拉镜像再重建，先等就绪再打流量。

### 1.1 pull —— 拉取本次 tag 的两个镜像

```bash
export IMAGE_TAG=<git-sha>
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env pull backend web
```

| 失败现象 | 原因 | 处置 |
| --- | --- | --- |
| `denied: permission_denied` | GHCR 未登录，或 token 无 `read:packages` | `echo $GHCR_TOKEN \| docker login ghcr.io -u <github-id> --password-stdin` |
| `manifest unknown` | tag 没推上去 / sha 写错 | 到 Actions 的「阶段 7/9 镜像推送」确认该 sha 是否成功；`docker images` 看本机有没有旧镜像可退 |
| 网络超时 | 出网受限 | 改用内网 registry 或提前 `docker save/load`；**不要**在这个状态继续下一步 |

### 1.2 up —— 只重建应用层

```bash
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --no-deps backend web
```

`--no-deps` 不是可选项：去掉它，compose 会把 `backend` 依赖的 `mysql` / `redis` 一并重建，一次发布就清空库内数据。数据库升级是独立变更。

| 失败现象 | 原因 | 处置 |
| --- | --- | --- |
| `port is already allocated` | 80 被占用（上次没停干净或别的服务） | `ss -lntp \| grep :80`，停掉占用进程；确认不是残留的 `co-web` |
| 容器 `Restarting` 循环 | 启动脚本崩溃（jlink 缺模块、`logs/` 目录不存在、`DB_NAME` 与 `MYSQL_DATABASE` 不一致） | 见 4.4 |
| `No such file or directory: deploy/.env` | 没按模板建 `.env` | `cp deploy/.env.example deploy/.env` 后填 `DB_PASSWORD`、`CO_FIELD_KEY` |

### 1.3 wait —— 等 readiness

```bash
for i in $(seq 1 18); do
  curl -fsS -m 3 http://127.0.0.1/actuator/health/readiness \
    | grep -Eq '"status"[[:space:]]*:[[:space:]]*"UP"' && { echo "UP after ${i}"; break; }
  sleep 5
done
```

最多 90 秒（18×5s）。**不要**用 `/actuator/health` 代替：它会在依赖未就绪时也可能给出部分 UP，把「起来了」误判成「能接流量」。

超时处置见 4.3。超过 90 秒仍未 UP，直接进入回滚（第 2 节），不要在超时状态下继续冒烟——冒烟失败只会多一层噪声。

### 1.4 smoke —— 四条断言

```bash
bash deploy/scripts/smoke.sh
```

| 断言 | 期望 | 失败说明什么 |
| --- | --- | --- |
| `GET /actuator/health` | 200 且 `"status":"UP"` | 后端没起或依赖断（502 见 4.1） |
| `GET /` | 200 | `co-web` 没起，或 nginx 静态目录不对 |
| `POST /api/v1/auth/login` 空体 + CSRF | **400** | 500→校验异常没被处理（4.2）；403→token 没取到；200→安全事故 |
| `POST /api/v1/auth/login` 空体、不带 CSRF | **403** | 返回 400 说明 `CsrfFilter` 被关掉了 |

四条全过才算发布成功，脚本此时写 `deploy/.last-good-tag` 与 `docs/lab8/evidence/deploy-<sha>.txt`。

## 2. 回滚流程

```bash
bash deploy/scripts/rollback.sh              # 回退到 deploy/.last-good-tag
bash deploy/scripts/rollback.sh <tag>        # 回退到指定 tag
```

**回退目标从哪来**：优先级为「命令行参数 `$1`」>「`deploy/.last-good-tag`」>「报错退出」。没有历史版本时脚本拒绝猜测，必须人工指定——首次部署失败本来就没有可退版本。

脚本做的事，按序：`pull` 目标 tag → `up -d --no-deps backend web` → 轮询 readiness（18 次 × 5s）→ 复跑 `smoke.sh`。全程只动应用层，`mysql` / `redis` 不重建。

**回滚后如何复核**（三项都要看，缺一项就可能「回滚了个寂寞」）：

1. `docker compose -f deploy/docker-compose.prod.yml ps`：`co-backend`、`co-web` 均为 `Up (healthy)`，且镜像 tag 是回退目标；
2. `curl -s http://127.0.0.1/actuator/health/readiness`：`"status":"UP"`；
3. `bash deploy/scripts/smoke.sh`：四条断言全过（退出码 0）。

三项任一不过，脚本以非 0 退出并打印 `compose ps` 与 `logs --tail=100 backend`——此时**不再自动重试**，转人工，现场保留。

> 常见错误（本手册 v0.1 曾写错）：`export IMAGE_TAG=<sha> && docker compose -f deploy/docker-compose.yml up -d --no-deps backend web`。`IMAGE_TAG` 只被 `deploy/docker-compose.prod.yml` 引用，`deploy/docker-compose.yml` 里全是 `build:` 本地构建，这条命令不会切换任何版本，属于静默无效。

## 3. Secrets 说明

CI 侧 6 个 Secret 与 `deploy/.env` 的变量名一一对应，两边同名便于对照。

| Secret | 用途 | 申请 / 生成方式 | 缺失或写错的现象 |
| --- | --- | --- | --- |
| `GHCR_TOKEN` | 阶段 7 推送镜像到 `ghcr.io`，阶段 8 在测试机拉取镜像 | GitHub → Settings → Developer settings → Personal access tokens，勾 `read:packages` + `write:packages`；组织包需额外授权该仓库 | `denied: permission_denied`，阶段 7 直接红 |
| `SSH_HOST` | 阶段 8 部署目标（测试机地址或域名） | 由 PO 提供测试机，课程内为内网 IP | `ssh: Could not resolve hostname`，阶段 8 红 |
| `SSH_USER` | 阶段 8 登录用户，需在 `docker` 组内 | 测试机上 `usermod -aG docker <user>` | 部署步骤 `permission denied while trying to connect to the Docker daemon` |
| `SSH_KEY` | 阶段 8 私钥（整段 PEM，含首尾行） | 测试机生成密钥对，公钥写入 `~/.ssh/authorized_keys` | `Load key: invalid format`——多为粘贴时丢了换行或首尾行 |
| `DB_PASSWORD` | MySQL root 口令，同时喂 `MYSQL_ROOT_PASSWORD` 与 `DB_PASSWORD` | `openssl rand -base64 32` 生成；两处必须一致 | 后端启动即退出，日志 `Access denied for user 'root'` |
| `CO_FIELD_KEY` | 敏感字段落库前的加密密钥，≥32 字符随机串 | `openssl rand -base64 48` | 注册/提问接口 500，日志 `Illegal key size` 或解密异常 |

另有两个非 Secret 但同处 `.env` 的变量容易漏：`CO_JWT_SECRET`（登录 token 签名，缺了登录 500）与 `SPRING_PROFILES_ACTIVE=prod`（缺了会带着 Swagger 与宽松校验上线）。

写入位置：

```bash
gh secret set GHCR_TOKEN --body "<token>"
gh secret set SSH_HOST   --body "<ip-or-host>"
# 其余同理；SSH_KEY 用 gh secret set SSH_KEY < id_rsa
```

## 4. 故障排查

统一先拿三样现场，再动手：

```bash
docker compose -f deploy/docker-compose.prod.yml ps
docker compose -f deploy/docker-compose.prod.yml logs --tail=100 backend
curl -sS -i http://127.0.0.1/actuator/health/readiness
```

### 4.1 502 Bad Gateway

`co-web` 在，但它连不上 `co-backend`。按这个顺序查：

1. `docker compose ps` 看 `co-backend` 是否 `Up`；`Restarting` → 转 4.4；
2. `docker compose exec web getent hosts backend`：解析不到说明两个服务不在同一网络；
3. `nginx.conf` 的 `proxy_pass` 是否指向 `http://backend:8080`（端口写错是常见项）；
4. 容器内直连后端：`docker compose exec web wget -qO- http://backend:8080/actuator/health`。通了 → nginx 配置问题；不通 → 后端只监听了 `127.0.0.1`，需绑 `0.0.0.0`。

### 4.2 500 Internal Server Error

请求到了后端，是应用内异常。按这个顺序：

1. `logs backend | grep -A20 "ERROR"` 找首个堆栈，**看最内层 cause**，不要看包装层；
2. 参数校验类 500（空用户名密码不该 500）：检查全局异常处理器是否把 `MethodArgumentNotValidException` 映射成 400；
3. 数据库类 500：`Access denied` → `DB_PASSWORD` 与 `MYSQL_ROOT_PASSWORD` 不一致；`Unknown database` → `DB_NAME` 与 `MYSQL_DATABASE` 不一致；
4. 加密类 500（注册/提问必现）：`CO_FIELD_KEY` 长度不足 32 字节，或换过密钥导致旧数据解不开。

### 4.3 readiness 超时（90s 内未 UP）

说明进程起来了但依赖没就绪，**不要急着回滚，先分层**：

1. `docker compose ps` 看 `co-mysql`、`co-redis` 是否 `healthy`；`starting` → 继续等，首次初始化导入数据可能超过 90 秒；
2. `docker compose exec mysql mysqladmin ping -h 127.0.0.1 -uroot -p"$DB_PASSWORD"`：`mysqld is alive` 才算真就绪（端口通了不代表能接受连接）；
3. `logs backend | grep -i "communications link failure\|connection refused"`：驱动层连不上，多为服务名/端口/口令之一写错；
4. 都正常仍不 UP：`curl` 换成容器内自查 `docker compose exec backend curl -s localhost:8080/actuator/health/readiness`，排除 nginx 与宿主网络因素。

确认是本次发布引入的（上一个 tag 是好的）才回滚；基础设施问题回滚也救不了。

### 4.4 容器启动即退出（`Restarting` / `Exited (1)`）

按日志里的第一行 cause 对号入座：

| 日志关键字 | 根因 | 处置 |
| --- | --- | --- |
| `NoSuchFileException: logs/` | 运行目录没有可写 `logs/` | 镜像内 `mkdir -p logs` 并赋权，或改日志输出到 stdout |
| `module java.desktop not found` / `ClassNotFound` | jlink 裁剪掉了必需模块 | jlink 参数补 `java.desktop`（Lab 8 P0-1 已修） |
| `Access denied for user` | `DB_PASSWORD` 不一致 | 对齐 `.env` 两处口令后 `up -d --force-recreate backend` |
| `Unknown database` | `DB_NAME` ≠ `MYSQL_DATABASE` | 统一库名，`docker compose config` 复核 |
| `Port 8080 already in use` | 端口冲突 | `ss -lntp \| grep 8080` |

改完 `.env` 后必须 `--force-recreate`，单纯 `restart` 不会重新读环境变量。

## 5. 监控与告警

观测栈用 `observability` profile 隔离，默认不启动，避免占用验收机资源：

```bash
docker compose -f deploy/docker-compose.yml --profile observability up -d
```

| 组件 | 端口（容器内） | 作用 |
| --- | --- | --- |
| Prometheus | 9090 | 抓 `backend:8080/actuator/prometheus`，加载 `deploy/alerts.yml` |
| Alertmanager | 9093 | 接收告警，当前配置为日志输出（课程环境无邮件通道） |
| Grafana | 3000 | 仪表盘 `CampusOverflow Overview`，数据源由 `deploy/grafana/provisioning/` 自动注入 |

当前三条告警规则（`deploy/alerts.yml`），判定都在 Prometheus 的 `/alerts` 页面可查：

| 规则 | 表达式要点 | `for` | 含义 |
| --- | --- | --- | --- |
| `ApiP95High` | `http_server_requests_seconds` 直方图 P95 超过阈值 | 5m | 接口变慢，先看 DB 与连接池 |
| `ServerErrorRateHigh` | 5xx 占比超过阈值 | 5m | 应用内异常升高，转 4.2 |
| `OutboxDeadLetter` | `co_outbox_dead_letters > 0` | 1m | 通知发件箱进入死信，需人工重放 |

P95 依赖 `percentiles-histogram` 开启（P0-6）。若 `/actuator/prometheus` 搜不到 `_bucket` 序列，说明开关没生效，`ApiP95High` 永远不会触发。

## 6. 发布后自查清单

- [ ] `docker compose ps` 四个核心容器 `Up (healthy)`
- [ ] `/actuator/health/readiness` = `UP`
- [ ] `smoke.sh` 四条断言全过
- [ ] `deploy/.last-good-tag` 等于本次 sha
- [ ] `docs/lab8/evidence/deploy-<sha>.txt` 已生成
- [ ] 首页可打开、能登录、能进列表与详情页
- [ ] Grafana 三条告警无 FIRING

## 变更记录

| 版本 | 日期 | 变更 |
| --- | --- | --- |
| v1.0 | 2026-12-13 | 首版：发布/回滚/Secrets/故障排查/监控五章，全部命令按 `deploy/scripts/` 实测口径书写 |
