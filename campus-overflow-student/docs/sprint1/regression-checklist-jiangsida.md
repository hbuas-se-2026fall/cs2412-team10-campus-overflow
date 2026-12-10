# 最终回归验收记录（江思达 · 2026-12-09 分工表第六节）

> 依据：`缺口整改分工-1209.md` 第六节「验收口径（江思达最终回归）」
> 负责人：江思达（`houhai6`）　|　执行基线：`main` = `70e4433`（已含 PR #51 / #83 / #88）
> 执行环境：本机 Windows + JDK 21 + Maven 3.8.5 + 本地 MySQL 8.4（3306）+ Redis 7（6379）；
> 容器类条目以 GitHub Actions 的 ubuntu runner 为执行环境（本机未安装 Docker）

## 一、验收结论一览

| # | 验收项 | 判定 | 实测结果 | 证据 |
| --- | --- | --- | --- | --- |
| 1 | 冷启动成功 | 通过（容器口径 + 本机直跑双证据） | CI：`docker compose config` 通过、`up -d --build mysql redis backend` 后 `co-backend` 探针 300 秒内 `healthy`、`GET /api/v1/questions?page=1` 200；本机：全新空库 `campus_overflow_smoke` 上 `java -jar` 启动，Flyway 建表 + 种子造数完成，`/actuator/health/readiness` = UP | run [#129](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/actions/runs/48218685312)「容器冒烟」job；`docs/sprint1/evidence/app-run.log` |
| 2 | 主链路 28/28、角色链路 19/19 冒烟 | 通过（28/28、19/19，另附加负向 2/2） | 把原本不存在的 28/19 口径落成可执行矩阵，对着真实后端逐条打接口、期望码取自 `openapi.yaml` 与 `SecurityConfig`，全部命中；驱动脚本与原始结果一并入库 | `docs/lab5/smoke-matrix.md`、`docs/sprint1/evidence/smoke-28-19*.{ps1,json,log}` |
| 3 | `mvn verify` 绿（覆盖率 ≥70%、核心类 ≥90%、Checkstyle 0 新增、契约测试通过） | 通过 | 单测 328 例 0 失败；集成 3 例通过 + 1 例跳过（`QaRepositorySearchIT` 自带 `@Disabled`）；合并 exec 后行覆盖 **81.7%**（2198/2690）、分支 71.6%、指令 80.4%，jacoco 输出 `All coverage checks have been met`；24 个模块 `0 Checkstyle violations` | `docs/sprint1/evidence/verify-phase1-unit.log`、`verify-phase2-it.log` |
| 4 | CI 四 job 在 PR 事件下全绿 | 口径不成立，实际三 job 已全绿（含一次冒烟偶发红） | `images` job 带 `if: github.event_name == 'push'`，PR 上恒定 skipped，四 job 同时绿不可能成立；PR 可达的 backend/frontend/smoke 三 job 在 run [#131](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/actions/runs/48220430576) 全绿；run #130 的 smoke 因 `DemoDataSeeder` 造数死锁偶发红（1/3 复现，见第四节）；main 的 push run `images` 连续三次红（#126/#127/#129），已提 PR #89 | run #131 / #130 / #89 |
| 5 | README 的 Lab1–Lab8 索引逐条可点、无死链 | 通过 | 仓库根 `README.md` 内 18 个相对链接目标（无外链、无锚点）全部命中真实文件，死链 0（脚本逐条 `Test-Path`） | 见第二节 5.1 脚本 |

## 二、逐条复算命令与实测输出

### 3.1 后端全量门禁（按 CI 两阶段口径，本机跑）

CI 用 job 级 service 容器（MySQL 3307 空口令 / Redis 6379）。本机无 Docker，改为连本机 MySQL 3306 的独立库 `campus_overflow_it`，其余参数不变：

```powershell
# 阶段一：单测 + 只采集覆盖率（不判定）
mvn -B -ntp -f backend/pom.xml verify -DskipITs -Djacoco.check.skip=true `
  -Djacoco.merged.datafile=<repo>/target/jacoco-all.exec

# 阶段二：跳过单测，跑 IT 并统一判定覆盖率门禁
mvn -B -ntp -f backend/pom.xml verify -Dsurefire.skip=true `
  -Djacoco.merged.datafile=<repo>/target/jacoco-all.exec `
  -Dco.it.jdbc-url=jdbc:mysql://127.0.0.1:3306/campus_overflow_it `
  -Dco.it.db-user=root -Dco.it.db-password=<本机 root 口令> `
  -Dco.it.redis-host=127.0.0.1 -Dco.it.redis-port=6379
```

实测关键行：

```
阶段一  Tests run: 328, Failures: 0, Errors: 0, Skipped: 0   （11 个测试模块汇总）
阶段一  You have 0 Checkstyle violations.                     （24 个模块逐个为 0）
阶段二  Tests run: 3, Failures: 0, Errors: 0 -- in com.campusoverflow.CampusOverflowFlowIT
阶段二  Tests run: 1, ... Skipped: 1 -- in com.campusoverflow.QaRepositorySearchIT
阶段二  Analyzed bundle 'co-coverage' with 201 classes
阶段二  All coverage checks have been met.
```

合并 exec 的覆盖率（`backend/co-coverage/target/site/jacoco/jacoco.csv` 汇总）：

| 指标 | 覆盖/总数 | 比例 |
| --- | --- | --- |
| 行 | 2198 / 2690 | 81.7% |
| 分支 | 511 / 714 | 71.6% |
| 指令 | — | 80.4% |

> 契约测试（`OpenApiContractTest`）属于 PR #87 的内容，**尚未合入 main**，故不在本次 main 的 verify 结果里；它在分支上单独跑为 2/2 通过，证据见 `docs/lab7/evidence/contract-test.md`。

### 5.1 README 索引链接检查

```powershell
# 在仓库根执行：抽取 README.md 中所有相对路径链接，逐条验证存在性
$links = Select-String -Path 'README.md' -Pattern '\]\(([^)\s]+)\)' -AllMatches |
  ForEach-Object { $_.Matches } | ForEach-Object { $_.Groups[1].Value } |
  Where-Object { $_ -notmatch '^(https?:|mailto:|#)' } | Sort-Object -Unique
$bad = @(); foreach ($l in $links) { if (-not (Test-Path -LiteralPath $l)) { $bad += $l } }
"链接总数=$($links.Count) 死链=$($bad.Count)"
```

结果：`链接总数=18 死链=0`。索引里指向 Lab1–Lab8 的条目均落在已合入的分支产物上（`docs/lab*/`、`docs/backlog/`、`docs/team/`），无指向未合分支的占位。

## 三、冒烟记录

| 时间 | 环境 | 覆盖口径 | 结果 | 证据 |
| --- | --- | --- | --- | --- |
| 2026-12-09 | GitHub Actions ubuntu runner | 编排文件静态校验 + `mysql/redis/backend` 起栈 + 健康探针 + `GET /api/v1/questions` | 通过（探针 healthy，接口 200） | run #129「容器冒烟」job 日志 |
| 2026-12-10 | 本机 8080（全新库 `campus_overflow_smoke` + Redis 6379） | 主链路 28 条 | **28/28 通过** | `docs/lab5/smoke-matrix.md` 第二节、`smoke-28-19-result.json` |
| 2026-12-10 | 同上 | 角色链路 19 条（匿名/学生/助教/教师/管理员） | **19/19 通过** | 同上第三节 |
| 2026-12-10 | 同上 | 附加负向 2 条（重复学号、错误口令） | 2/2 通过 | 同上第四节 |

**口径补记**：审计文档里的 `28/28`、`19/19` 此前在仓库里没有对应清单（已检索 `docs/lab5-t066-e2e-evidence`、`feature/lab5-docs-backfill-ke1226`、`lab5-evidence-guide`、`sprint/lab5-backlog-sync` 四个分支，只有 SM 交付说明与证据 README）。本次把它落成可执行矩阵 `docs/lab5/smoke-matrix.md`：每条给 method + path + 期望码 + 前置账号，期望码来自 `openapi.yaml` 的响应声明与 `SecurityConfig` 的授权矩阵，实测逐条比对，不做人工通融。

## 四、本次回归发现并已处理的问题

| 问题 | 定位 | 处理 |
| --- | --- | --- |
| main 的「容器镜像构建」连续三次红（#126/#127/#129） | `deploy/frontend.Dockerfile` 用 `corepack prepare pnpm@latest` 拉到 pnpm 12.x，`pnpm install --frozen-lockfile` 报 `ERR_PNPM_IGNORED_BUILDS` 后退出 | 先提 PR #89 一行 pin，随后队友的 PR #52 以更完整的同一修法（`pnpm@9` + `pnpm.onlyBuiltDependencies: ["esbuild"]`）合入 main，**#89 已关闭删分支**，不重复改 |
| 冒烟 job 偶发红（run #130，同一份代码在 #129/#131 是绿的） | `co-backend` 启动阶段 `DemoDataSeeder` 连续 POST 造数时，`INSERT INTO outbox_event` 报 `Deadlock found when trying to get lock`，`Application run failed` → 探针永远不 healthy | 属 #88 引入的 demo 造数链路缺陷（非镜像改动引起）：建议 `DemoDataSeeder` 对单条造数加一次重试，或把 outbox 写入改为 `INSERT ... ON DUPLICATE KEY`/串行化；已留证，未越权改他人模块 |
| 本地重启必炸（新发现） | `DemoDataSeeder` 只用显示名「系统管理员」判重；库里已有用户但该显示名不匹配时，它会重新造数并撞「该学号/工号已注册」抛 `ConflictException`，`ApplicationContext` 起不来 | 与上一条同源（判重不健壮）。冒烟改在**全新空库**执行；建议判重改为按 `username` 或先查任意管理员存在即跳过 |

## 五、口径说明

1. **契约测试是新增的第四道门禁**：它随 `mvn verify` 的 surefire 阶段自动执行，不额外加 CI 步骤；详见 `docs/lab7/evidence/contract-test.md`。
2. **覆盖率只发布一个数字**：沿用 Lab7 口径（单元只采集、集成统一判定，两阶段追加同一 exec），本单不另算第二份。
3. **冒烟 28/19 的条目定义在 `docs/lab5/smoke-matrix.md`**：每条带 method + path + 期望码 + 前置账号，期望码取自契约与授权矩阵；本单只引用其结果，不复述矩阵。
4. **判红即回退**：任一条不过，先判定是否属于 P0 未合入导致，再在合并后的 main 上复跑，不以本地环境差异作为通过依据。
