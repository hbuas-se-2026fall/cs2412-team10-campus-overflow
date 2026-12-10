# CampusOverflow · Lab 7 测试与质量门禁 · 证据索引

> SM：左焱之（Flagg32）｜更新：2026-12-03｜对应任务：T-067 ~ T-070（门禁基础设施）、T-082 ~ T-083（课内执行与证据归档）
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
| SonarQube 首扫 | **未完成**：本机无 Docker，服务无法启动，编排与配置已就绪 | `sonar-baseline.md` 阻塞说明 |
| CI 七阶段 | **已跑通并归档**：push 通道 run #79（id 46414695710）、#90（id 47005534408，日志归档后复跑）、#98（id 47009690662，Dockerfile 修复后）全绿；PR 通道 run #99（id 47010802870）后端 12 步 success / 1 步 skipped，step 10 输出 `All coverage checks have been met.` + `BUILD SUCCESS` | `ci-gate.md` 第 4 / 4.1 / 4.2 节 + `logs/ci-run99-pr-coverage.log` |
| 合并 main | **已完成**：main 最新 40 个提交并入 `sprint/lab7-quality-gate`（merge commit `fdb2551`），`ci.yml` 三方合并后七阶段完整保留 | `ci-gate.md` 4.2 节 |
| PR 实测 | **已完成**：PR #46（`sprint/lab7-quality-gate` → `main`），pull_request 通道 run #99 全绿，覆盖率 76.91%（2069/2690，201 类） | `ci-gate.md` 4.2 节 + `logs/ci-run99-pr-coverage.log` |
| 合并后回归 | **已完成**：run #96 因 `deploy/backend.Dockerfile` 漏拷 `co-coverage/pom.xml` 判红，修复 commit `9fb86dd` 后 run #98 三 job 全绿 | `ci-gate.md` 4.2 节 |
| 分支与合入 | **PR #46 已开、未合入**：Lab7 改动仍在 `sprint/lab7-quality-gate`，等评审后合 main | 见下方第五节待补项 |
| 课内冻结 main（T-082） | 未开始（12-15 课内执行） | — |
| 评审 PDF（T-085 等） | 未开始（属评审任务，非 SM 产出） | `reviews/`（待评审责任人产出） |

## 二、目录清单

```
docs/lab7/evidence/
├─ README.md                  ← 本文件：总索引与复算命令
├─ coverage-baseline.md       ← T-068 覆盖率双层门禁：配置位置、实测值、负向验证、复算命令
├─ checkstyle-baseline.md     ← T-069 规范门禁：规则集、存量 22 条处置、负向探针
├─ sonar-baseline.md          ← T-067 Sonar 首扫：已交付项、启动步骤、阻塞说明
├─ ci-gate.md                 ← CI 七阶段改造说明 + 两次实跑取证与 run 链接
├─ contract-test.md           ← P1-1/P1-9 契约测试：双向比对原理、白名单、补齐清单、正负向复算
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
   ├─ contract-test-green.log         契约测试通过（Tests run: 2, Failures: 0 / BUILD SUCCESS）
   └─ contract-test-negative.log      负向验证：删 /v1/tags/popular 后判红（报错精确到端点，BUILD FAILURE）
```

> `repo-*.log` 三份是"在仓库根 `C:\co6c` 直接执行"的留痕，用于说明**门禁结论必须在 `campus-overflow-student/` 下按两阶段命令复算**：从仓库根执行时合并 exec 与集成阶段的口径无法对齐，bundle 会落到 0.68 而判红，这与代码质量无关，是执行位置问题。正式口径以 `coverage-baseline-merged.log`（0.7389）为准。

## 三、复算命令（在 `campus-overflow-student/` 下，逐条可跑）

```powershell
# 1) 规范检查
mvn -B -ntp -f backend/pom.xml checkstyle:check

# 2) 覆盖率：两阶段（需要 MySQL 3307 / Redis 6379）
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
- sonar-dashboard.png / sonar-scan.log（本机无 Docker，首扫无法执行；待具备 Docker 的机器补做）
- reviews/PR-46-<姓名>.pdf（PR #46 评审材料）
- T-082 课内四步证据（main 冻结）

> 已消除项：ci-run.png（两次 run 截图）不再需要；「合入 main 的 PR」与「分支落后 main 的合并验证」已由 PR #46 + run #99 覆盖。
