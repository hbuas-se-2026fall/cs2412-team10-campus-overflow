# CampusOverflow · Lab 7 测试与质量门禁 · 证据索引

> SM：左焱之（Flagg32）｜更新：2026-12-10｜对应任务：T-067 ~ T-070（门禁基础设施）、T-082 ~ T-083（课内执行与证据归档）
> 判据口径：每一项都能"点开文件"或"复制一条命令重跑"，不接受"已完成/基本通过"。

## 一、五分钟看懂结论

| 门禁 | 现状 | 一处可复算入口 |
| --- | --- | --- |
| 覆盖率（整体 ≥ 70%） | **已接入并通过**：本地两阶段基线 73.89%（1967/2662）；CI #79 实测 0.7188，两处均 ≥ 0.70 | `coverage-baseline.md` 第 2 节 + `jacoco/index.html` |
| 覆盖率（核心 10 类逐类） | **已接入并通过**，三个 ratchet 类按当前值向上取整设下限 | `coverage-baseline.md` 第 2 节表格 |
| 覆盖率门禁会拦人 | **已验证**：移走 1 个测试类后 `BUILD FAILURE` | `logs/coverage-negative-merged.log` |
| Checkstyle（只拦新增） | **已接入并通过**：存量 22 条已分类处置，实跑 0 违规 | `checkstyle-baseline.md` + `logs/checkstyle-gate.log` |
| Checkstyle 会拦人 | **已验证**：新建 `import java.util.*` 被 `AvoidStarImport` 拦下 | `logs/checkstyle-negative.log` |
| 契约测试（P1-1/P1-9） | **已接入并通过**：`OpenApiContractTest` 双向比对 36 个端点，双向差集为空；漂移清零（补 14 个操作 + 12 个 schema） | `contract-test.md` + `logs/contract-test-green.log` |
| 契约测试会拦人 | **已验证**：删掉 `/v1/tags/popular` 后 `BUILD FAILURE`，报错精确到端点 | `logs/contract-test-negative.log` |
| 端到端测试（E2E） | **已接入并通过**：Playwright 2 条用例（未登录守卫 / 登录→提问→详情→回列表），本机 2 passed / 6.6s，落库 id=4 可查；CI 由「阶段 5b 端到端冒烟」承担并纳入门禁判定 | `e2e.md` 第 2–5 节 |
| SonarQube 首扫 | **未完成（阻塞项）**：本机无 Docker / PostgreSQL，服务无法拉起；编排 `deploy/sonar/docker-compose.sonar.yml`、`sonar-project.properties`、ci.yml 阶段 7 均已就绪，只缺首扫两项证据 | `sonar-baseline.md` + 本文件 5.1 节三条补齐路径 |
| CI 七阶段 | **已跑通并归档**：push 通道 run #79（id 46414695710）、#90（id 47005534408，日志归档后复跑）、#98（id 47009690662，Dockerfile 修复后）全绿；PR 通道 run #99（id 47010802870）后端 12 步 success / 1 步 skipped，step 10 输出 `All coverage checks have been met.` + `BUILD SUCCESS`；证据回补 PR #50 的 run #109（id 48192335919）后端 12 步 + 前端 9 步全 success | `ci-gate.md` 第 4 / 4.1 / 4.2 节 + `logs/ci-run99-pr-coverage.log` |
| 合并 main | **已完成**：main 最新 40 个提交并入 `sprint/lab7-quality-gate`（merge commit `fdb2551`），`ci.yml` 三方合并后七阶段完整保留 | `ci-gate.md` 4.2 节 |
| PR 实测 | **已完成**：PR #46（`sprint/lab7-quality-gate` → `main`），pull_request 通道 run #99 全绿，覆盖率 76.91%（2069/2690，201 类） | `ci-gate.md` 4.2 节 + `logs/ci-run99-pr-coverage.log` |
| 合并后回归 | **已完成**：run #96 因 `deploy/backend.Dockerfile` 漏拷 `co-coverage/pom.xml` 判红，修复 commit `9fb86dd` 后 run #98 三 job 全绿 | `ci-gate.md` 4.2 节 |
| 分支与合入 | **已完成**：PR #46 于 2026-12-03T01:28:19Z 合入 main（merge commit `d2d0491415d8`，13 commits / 337 files / +13514 −12），合入后 main push run #100 三 job 全绿；证据回补 PR #50 于 2026-12-09T00:07:24Z 合入（merge commit `e2298bdb297d`）；PR #52（`fix/lab8-frontend-pnpm-build`）于 2026-12-10T00:19:02Z 合入（merge commit `fbe28fe7`）；Lab8 九阶段流水线 PR #86 于 2026-12-10T01:06:24Z 合入 main（merge commit `24b74e5f`，`ci.yml` 阶段结构以九阶段为准）；本索引所在分支 `docs/lab7-closeout-20261209`（PR #53）已并入 main 最新 `e6e5052` 并解决 `README.md` 冲突，待合入 | `ci-gate.md` 4.2 / 4.3 节 |
| 课内冻结 main（T-082） | **未开始**：按课表 12-15 课内执行（冻结 main → 演示门禁拦截 → 现场修复 → 解冻），需课内现场留痕 | — |
| 评审 PDF（T-085 等） | **待队友产出**：登记表与命名规范已建（`reviews/README.md`），柯博 / 江思达 / 何欣怡各交 1 份 `PR-46-<GitHub 用户名>.pdf` | `docs/lab7/evidence/reviews/README.md` |

## 二、目录清单

```
docs/lab7/evidence/
├─ README.md                  ← 本文件：总索引与复算命令
├─ coverage-baseline.md       ← T-068 覆盖率双层门禁：配置位置、实测值、负向验证、复算命令
├─ checkstyle-baseline.md     ← T-069 规范门禁：规则集、存量 22 条处置、负向探针
├─ sonar-baseline.md          ← T-067 Sonar 首扫：已交付项、启动步骤、阻塞说明
├─ ci-gate.md                 ← CI 七阶段改造说明 + 各次实跑取证与 run 链接
├─ contract-test.md           ← P1-1/P1-9 契约测试：双向比对原理、白名单、补齐清单、正负向复算
├─ e2e.md                     ← 端到端测试：两条用例、复算命令、实测记录、CI 阶段 5b 接入说明
├─ reviews/                   ← PR 评审材料：登记表、命名规范、验收口径（PDF 由评审人提交）
├─ jacoco/                    ← JaCoCo 聚合 HTML（整体 + 201 个类逐类），可直接双击 index.html
└─ logs/                      ← 原始日志（Maven 控制台原样归档，共 11 份）
   ├─ coverage-baseline-unit.log      单元阶段采集（阶段一，跳过门禁只出数据）
   ├─ coverage-baseline-merged.log    单元+集成合并后门禁通过（`All coverage checks have been met.` / BUILD SUCCESS）
   ├─ coverage-negative-unit.log      负向验证：单元阶段（移出 BountyAndAccountTest 后采集，SUCCESS）
   ├─ coverage-negative-merged.log    负向验证：门禁判红（ReputationAccount 0.40 / Bounty 0.00，BUILD FAILURE）
   ├─ checkstyle-gate.log             规范门禁通过（0 violations）
   ├─ checkstyle-baseline.log         存量基线采集（22 条明细已分类处置后 0 violations）
   ├─ checkstyle-negative.log         新增违规被拦（co-shared-kernel 1 violation / AvoidStarImport，BUILD FAILURE）
   ├─ checkstyle-repo.log             在仓库根试跑 checkstyle 的记录（0 violations，用于确认工作目录不影响判定）
   ├─ repo-unit.log                   在仓库根试跑单元阶段采集（SUCCESS）
   ├─ repo-gate.log                   在仓库根试跑合并门禁（判红：bundle 0.68 < 0.70，BUILD FAILURE）
   └─ ci-run99-pr-coverage.log        PR #46 的 pull_request 通道门禁原文（run #99，七阶段节选 + 覆盖率 76.91% 复算口径）
```

> `repo-*.log` 三份是"在仓库根 `C:\co6c` 直接执行"的留痕，用于说明**门禁结论必须在 `campus-overflow-student/` 下按两阶段命令复算**：从仓库根执行时合并 exec 与集成阶段的口径无法对齐，bundle 会落到 0.68 而判红，这与代码质量无关，是执行位置问题。正式口径以 `coverage-baseline-merged.log`（0.7389）为准。

## 三、复算命令（在 `campus-overflow-student/` 下，逐条可跑）

```powershell
# 1) 规范检查
mvn -B -ntp -f backend/pom.xml checkstyle:check

# 2) 覆盖率：两阶段（集成阶段由 Testcontainers 拉起 mysql:8.4 与 redis:7-alpine，只需 Docker 可用）
mvn -B -ntp -f backend/pom.xml clean verify -DskipITs -Djacoco.check.skip=true -Djacoco.merged.datafile="$PWD/target/jacoco-all.exec"
mvn -B -ntp -f backend/pom.xml verify -Dsurefire.skip=true -Djacoco.merged.datafile="$PWD/target/jacoco-all.exec"

# 3) 报告落点
#    backend/co-coverage/target/site/jacoco/index.html   （CI 中作为 artifact: backend-coverage-report）

# 4) Sonar（需先起部署在 9000 的服务，见 sonar-baseline.md）
mvn -B -ntp -f backend/pom.xml sonar:sonar -Dsonar.host.url=http://localhost:9000 -Dsonar.token=<TOKEN>
```

一键脚本：`scripts/lab7/verify-coverage.ps1`。

## 四、口径纪律（写在这里，评审时逐条对照）

1. **只发布一个覆盖率数字**：单元与集成写入同一 exec，只有合并后的数字进门禁，不拿"单元阶段 73.89% 以外的数"做展示。
2. **排除清单不用于达标**：仅排除启动类、演示数据装配、纯 Bean 装配配置类；聚合、领域服务、应用服务、控制器、仓储实现一律在分母内。清单变更须 PO 复核。
3. **不为了过门禁改断言或删测试**：负向验证是"临时移出再放回"，`git status` 已确认无残留。
4. **父 pom 变更单独 PR**：父 pom 与 co-coverage 的改动、CI 改动分属不同提交，便于 PO 单独复核。
5. **门禁必须先在自己的分支上跑通再接主干**：CI 新增步骤在 PR 上全绿后才合并。
6. **不得以降阈值或关闭 check 转绿**：三个 ratchet 类阈值只能升不能降，阈值变动须 PO 与 SM 双方书面同意。

## 五、待补项

### 5.1 SonarQube 首扫（T-067，唯一功能性缺口）

缺两件证据：`sonar-dashboard.png`（Dashboard 四项：Coverage / Bugs / Vulnerabilities / Quality Gate）与 `sonar-scan.log`（`mvn sonar:sonar` 控制台原文）。

阻塞事实（2026-12-09 实测）：本机 `docker` 命令不存在、"wsl -l -v" 无发行版、`psql` 不存在；SonarQube 9.9+ 已不再支持内置数据库与 MySQL，因此无法在本机按 compose 直接起服务。

**路径 A 已实测排除（2026-12-09）**：PostgreSQL 17.5 便携包（321.8 MB）与 SonarQube 25.12（897.5 MB）均已下载并校验通过，但 `initdb` 在三个不同数据目录（`%TEMP%`、`D:`、`%LOCALAPPDATA%`）、三种启动通道（Python 子进程 / PowerShell / WMI）下复现同一错误 `could not remove old lock file "postmaster.pid": Permission denied`，数据目录无法完成初始化，PostgreSQL 起不来即无可用后端。判定为本机运行环境对 PostgreSQL 进程锁文件的安全拦截，非配置或介质问题，实测留痕见 [sonar-local-attempt.md](sonar-local-attempt.md)。

三条可执行补齐路径，任选一条，产出两份证据后本节即销项：

| 路径 | 操作 | 前置条件 | 本机影响 |
| --- | --- | --- | --- |
| A 便携部署（本机已排除，见下文） | PostgreSQL 与 SonarQube 解压到临时目录，`sonar.jdbc.url` 指向本地 PG，`StartSonar.bat` 起服务后执行阶段 7 命令，浏览器截 Dashboard | 约 700MB 下载；5432 / 9000 端口空闲 | 不写注册表、不装系统服务，整目录可删 |
| B Docker Desktop | 装 Docker Desktop，执行 `scripts/lab7/sonar-bootstrap.ps1 -RepoPath <仓库根>` 一键起服务并首扫 | 需管理员权限、WSL2、重启 | 系统级安装 |
| C 换机器 | 学院服务器或队友已装 Docker 的机器执行同一 `scripts/lab7/sonar-bootstrap.ps1`，扫完回传两份证据到本目录 | 需可用 Docker 环境 | 无 |

### 5.2 PR #46 评审材料（T-085）

`docs/lab7/evidence/reviews/` 与登记表 `reviews/README.md` 已建立。待柯博、江思达、何欣怡各提交 1 份 `PR-46-<GitHub 用户名>.pdf`：按 `docs/team/review-checklist.md` 六维度逐项核对，至少 5 条实质意见（给出 文件 + 位置 + 问题 + 建议），结论写明 LGTM 或要求修改。PDF 属评审人产出，SM 不代填。

### 5.3 课内四步证据（T-082）

按课表定于 12-15 课内执行：冻结 main → 演示门禁拦截（构造一次违规提交）→ 现场修复 → 解冻。需课内现场截图与命令留痕，课前无法补做。

> 已消除项：ci-run.png（两次 run 截图）不再需要；「合入 main 的 PR」与「分支落后 main 的合并验证」已由 PR #46（2026-12-03 合入，run #100 绿）+ run #99 / #109 覆盖。
