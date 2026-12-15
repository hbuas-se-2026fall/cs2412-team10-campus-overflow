# CampusOverflow

CampusOverflow 是面向高校课程的校园问答平台。本仓库用于软件工程课程实验，包含后端、前端、领域建模文档以及 Lab 1–Lab 8 的交付物。

> 工程代码位于 `campus-overflow-student/`，团队与实验文档位于根目录 `docs/`。

## 团队

| 角色 | 成员 | GitHub |
| --- | --- | --- |
| PO（产品负责人） | 唐志烽 | [luck970](https://github.com/luck970) |
| SM（Scrum Master） | 左焱之| [Flagg32](https://github.com/Flagg32) |
| Developer | 江思达 | [houhai6](https://github.com/houhai6) |
| Developer | 何欣怡 | [hehe309](https://github.com/hehe309) |
| Developer | 柯博 | [Ke-1226](https://github.com/Ke-1226) |

项目看板：[GitHub Projects #3](https://github.com/users/luck970/projects/3/views/1)

## 实验交付物

### Lab 1：团队组建与协作工具链

- [团队章程 v1.0](docs/team/charter-v1.0.md)
- 成员自我介绍：[唐志烽](docs/team/hello-luck970.md)、[Flagg32](docs/team/hello-flagg32.md)、[江思达](docs/team/hello-jiangsida.md)、[何欣怡](docs/team/hello-hexinyi.md)、[柯博](docs/team/hello-kebo.md)
- 角色承诺书：[江思达](docs/team/role-commitment-jiangsida.md)、[柯博](docs/team/role-commitment-kebo.md)；[PO](docs/team/role-commitment-luck970.md)、[SM](docs/team/role-commitment-flagg32.md)、[何欣怡](docs/team/role-commitment-hexinyi.md)为待本人确认草稿

### Lab 2：需求建模工作坊

- [用户故事地图](docs/backlog/user-story-map.md)（[PNG](docs/backlog/user-story-map.png)）
- [Product Backlog](docs/backlog/product-backlog.md)：8 个 Sprint 1 故事，27 SP
- [Sprint 1 Backlog](docs/backlog/sprint-1-backlog.md)：26 个任务及责任人
- [Sprint 1 Planning 纪要](docs/backlog/sprint-1-planning-纪要.md)
- [Gherkin 验收标准](docs/backlog/stories/)：8 个文件，31 个场景
- [用户访谈记录](docs/backlog/interviews/README.md)：**当前为待填写模板，完成真实访谈前不能作为验收证据**

### Lab 3：领域建模工作坊

- [限界上下文地图](docs/ddd/context-map.md)（[PNG](docs/ddd/context-map.png)）
- [事件风暴](docs/ddd/event-storming.md)（[看板图](docs/ddd/event-storming-board.png)）、[工作坊纪要](docs/ddd/lab3-event-storming-纪要.md)、[主持脚本](docs/ddd/lab3-workshop-主持脚本.md)
- [聚合识别清单](docs/ddd/aggregates.md)、[术语表](docs/ddd/glossary.md)
- 声誉域专项：[聚合识别清单](docs/ddd/声誉域-聚合识别清单.md)、[不变式核对结论](docs/ddd/声誉域-不变式核对结论.md)、[读模型清单](docs/ddd/声誉域-读模型清单.md)
- 架构决策记录：[ADR-002 包结构](docs/adr/ADR-002-package-structure.md)；完整 10 篇见 `campus-overflow-student/docs/adr/`

### Lab 4：技术方案与冒烟验证

- [Lab4 详细操作步骤](docs/lab4/Lab4-详细操作步骤.md)
- [JSON 结构化日志验证记录](docs/lab4/JSON日志验证记录.md)
- [不变式与测试覆盖对照表](docs/lab4/不变式-测试覆盖对照表.md)
- [提交物与验收口径](docs/lab4/提交物与验收口径.md)、可复跑脚本 [`docs/lab4/lab4-verify.ps1`](docs/lab4/lab4-verify.ps1)

### Lab 5：持续集成与端到端验证

- [SM 交付说明与验收口径](docs/lab5/SM交付说明与验收口径.md)
- 证据归档：[`docs/lab5/evidence/`](docs/lab5/evidence/README.md)（CI 全绿截图、pre-commit 拦截演示、端到端录屏）

### Lab 6：Sprint 3 过程护航

- [Lab6 目录说明](docs/lab6/README.md)、[Sprint 3 节奏与看板快照](docs/lab6/sprint-3-plan.md)、[每日站会记录](docs/lab6/standup-log.md)
- [ADR-010 审核结论](docs/lab6/adr-010-review.md)、[SM 任务认领](docs/lab6/claim-flagg32.md)
- Sprint 3 验收与复盘：[验收问答](campus-overflow-student/docs/lab6/acceptance-qa.md)、[缺陷记录](campus-overflow-student/docs/lab6/defects.md)、[Sprint 3 复盘](campus-overflow-student/docs/retro/sprint-3.md)

### Lab 7：测试、代码评审与质量门禁

- 门禁证据：[`docs/lab7/evidence/`](campus-overflow-student/docs/lab7/evidence/)——覆盖率基线（60.4% → **81.98%**，2207/2692 行；分支 518/714）、Checkstyle 基线、CI 门禁判定（`ci-gate.md`）、JaCoCo HTML 报告（2026-12-14 刷新）
- 质量门禁：[`config/checkstyle/checkstyle.xml`](campus-overflow-student/config/checkstyle/checkstyle.xml)；覆盖率判定在 CI 的 `阶段 4/9 覆盖率门禁`——JaCoCo BUNDLE 行覆盖 ≥70%，另对 10 个核心类逐类设限（**全部 ≥90%**，逐类下限已于 2026-12-13 补测收口后统一，不再保留 ratchet）
- 评审流程：[团队章程 v1.0](docs/team/charter-v1.0.md) 的「代码评审」一节；已合入 PR 的合并记录见 [`first-pr-merge-records.md`](docs/team/first-pr-merge-records.md)
- 契约：[`frontend/openapi.yaml`](campus-overflow-student/frontend/openapi.yaml)（33 条路径）

### Lab 8：CI/CD、容器化部署与上线

- 部署资产：[`deploy/docker-compose.yml`](campus-overflow-student/deploy/docker-compose.yml)、[`backend.Dockerfile`](campus-overflow-student/deploy/backend.Dockerfile)（三阶段 jlink 裁剪）、[`frontend.Dockerfile`](campus-overflow-student/deploy/frontend.Dockerfile)、[Prometheus 抓取配置](campus-overflow-student/deploy/prometheus.yml)、[`.env.example`](campus-overflow-student/.env.example)
- 流水线：[`.github/workflows/ci.yml`](.github/workflows/ci.yml)——九个阶段：1/9 编译 → 2/9 单元测试 → 3/9 静态质量（ArchUnit + Checkstyle + ESLint + `tsc --noEmit` + 前端构建）→ 4/9 覆盖率门禁 → 5/9 集成测试 → 6/9 镜像构建（含容器冒烟五条断言）→ 7/9 镜像推送 → 8/9 部署 → 9/9 线上冒烟；末尾 `九阶段门禁` 汇总为分支保护唯一必需检查
- 运维手册：[`ops/runbook.md`](campus-overflow-student/ops/runbook.md)——发布流程、回滚流程、Secrets 说明、故障排查（502 / 500 / readiness 超时）
- 证据：[`docs/lab8/evidence/`](campus-overflow-student/docs/lab8/evidence/)（镜像体积实测、监控指标与告警配置）
- 监控告警验收证据：[`monitoring-alerts-ke1226.md`](campus-overflow-student/docs/lab8/evidence/monitoring-alerts-ke1226.md)（8 张 Grafana 看板截图 + 两份压测日志）、[`campus-overflow-student/docs/lab8/evidence/README.md`](campus-overflow-student/docs/lab8/evidence/README.md)（证据目录索引）
- 一致性约束：`docs/lab7`、`docs/lab8` 的交付物按团队约定放在 `campus-overflow-student/docs/` 下，与代码同目录演进；根 `docs/` 保留 Lab 1–6 的过程与设计文档

## 当前待补

| 项目 | 状态 |
| --- | --- |
| Lab 1 成员 hello 文档 | 5/5 |
| Lab 1 角色承诺书 | 2/5 已签，3 份待本人确认 |
| Lab 2 真实用户访谈 | 1/3 已提交（`campus-overflow-student/docs/interviews/`，尚未归档到 `docs/backlog/interviews/` 索引），2 份待补 |
| Sprint 1 看板任务卡 | 26 张任务清单及 CSV 已准备，需核对是否全部录入 Projects |
| Sprint 1 看板截图 | 待保存为 `docs/backlog/sprint-1-board.png` |
| Project 外部可见性 | 待确认教师和队员可访问 |

## 本地运行

前置：JDK 21、Maven 3.9+（后端无 `mvnw`）、Node 20+ 与 pnpm、MySQL 8、Redis 7。环境变量样例见 [`campus-overflow-student/.env.example`](campus-overflow-student/.env.example)。

### 路线 A：Docker 全栈（一键启动，验收演示推荐）

```bash
cd campus-overflow-student
docker compose up -d            # 首次启动自动构建并拉起 mysql / redis / backend / web
```

- 入口文件是 [`campus-overflow-student/docker-compose.yml`](campus-overflow-student/docker-compose.yml)，正文只有 `name: campus-overflow` 与一条 `include: deploy/docker-compose.yml`；服务定义仍以 `deploy/` 为唯一事实来源，不复制
- **需要 Docker Compose ≥ 2.20**（入口用了 `include:`）。低于该版本会直接解析失败，`docker compose version` 可自查
- 项目名写成 `campus-overflow` 是必需的：`include` 会忽略被包含文件的顶层 `name`，不写就会按目录名生成 `campus-overflow-student`，两条命令各持一套数据卷。写死同一个项目名 = 两条命令操作同一套容器
- 服务都不写 `container_name`，容器名由项目名派生（`campus-overflow-mysql-1`、`campus-overflow-backend-1` …）。进容器请用 `docker compose exec mysql …` / `docker compose ps`，不要依赖固定容器名——写死 `co-mysql` 会让多份检出互相顶掉容器，报 `Conflict. The container name "/co-mysql" is already in use`
- 前端 `http://localhost`，后端 `http://localhost:8080/actuator/health`，演示账号 `admin01` / `Campus2026`
- **从别的电脑访问（`http://<你的局域网 IP>`）**：保持 `COOKIE_SECURE=false`（compose 默认值）。会话 Cookie 在明文 HTTP 上不能带 `Secure`，否则浏览器拒收，登录后的下一个请求就掉回未登录——localhost 不受影响，所以这个坑只在换用 IP/域名时出现。改用 HTTPS 域名发布时设 `COOKIE_SECURE=true`，或直接用 `deploy/docker-compose.prod.yml`（后端 prod profile 默认 true）
- 首次构建 10–15 分钟（依赖下载层最慢），命中缓存约 2–3 分钟；改代码后重建用 `docker compose up -d --build`
- 未提供 `.env` 时按 `deploy/docker-compose.yml` 的默认值启动，足以演示；要覆盖 `DB_PORT`（宿主机 3306 被占用时设 3307）等，先 `cp .env.example .env` 再改
- **`CO_FIELD_KEY` 一旦用于写入数据就不要改**：它加密学号等字段，换钥后历史密文无法解密，后端会在启动时的演示数据初始化阶段报「字段解密失败（密钥是否被更换？）」。数据卷已有数据时，要么沿用原密钥，要么 `docker compose down -v` 清库重来。`.env.example` 里放的就是与 compose / `application.yml` 同一个公开开发密钥，`cp .env.example .env` 可直接启动；正式对外前用 `openssl rand -base64 32` 换掉（必须是 Base64、解码后 32 字节）
- 需要监控栈时用 `docker compose -f deploy/docker-compose.yml --profile observability up -d`
- 发布、回滚、Secrets 与故障处置见 [`ops/runbook.md`](campus-overflow-student/ops/runbook.md)

### 路线 B：本机进程

先起依赖容器（**在仓库根目录执行**，勿在 `campus-overflow-student/` 下执行——那里的一键入口会拉起整套服务）：`docker compose up -d`。仓库根的 `docker-compose.yml`（项目名 `campus-overflow-deps`）只含 mysql 与 redis，库名 `campus_overflow`、账号 `campus` / `campus_dev_pwd`，与 Docker 全栈、`application.yml` 的 dev 默认值完全一致，切路线不用改环境变量。若本机已装 MySQL / Redis，跳过此步并覆盖连接参数（`DB_HOST`、`DB_NAME`、`DB_USER`、`DB_PASSWORD`），例如 `set DB_USER=root` 与 `set DB_PASSWORD=***`。

后端（默认 `dev` profile，对应上面的依赖容器；需要演示数据时加 `-Dspring-boot.run.profiles=dev,demo`）：

```powershell
cd campus-overflow-student/backend
mvn -DskipTests install
mvn spring-boot:run -pl co-bootstrap
```

前端（仓库锁定 pnpm，无 `package-lock.json`）：

```powershell
cd campus-overflow-student/frontend
corepack enable
pnpm install
pnpm dev
```

默认地址：前端 `http://localhost:5173`，后端 `http://localhost:8080`，Swagger `http://localhost:8080/swagger-ui.html`。

> 两条路线可以混用：库名 `campus_overflow`、账号 `campus`、MySQL 参数（`utf8mb4_0900_ai_ci`、UTC、ngram）三处一致，服务也都不写死容器名。唯一要错开的是宿主端口——两套默认都映射 3306 / 6379，同时启动时给依赖入口加覆盖：`DB_PORT=3308 docker compose up -d`（Windows PowerShell：`$env:DB_PORT=3308; docker compose up -d`）。
