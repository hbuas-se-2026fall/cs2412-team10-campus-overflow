# Lab 7 覆盖率门禁基线（T-068）

> 责任：SM 左焱之（Flagg32）｜首版 2026-11-30，2026-12-13 复算更新（核心类补测收口）｜数据来源：本机两阶段实跑日志（见 `logs/`）
> 口径：**单元 + 集成合并后的单一数字**，不发布任何"单元阶段覆盖率"作为门禁依据。

## 1. 门禁配置位置

| 配置项 | 位置 | 作用 |
| --- | --- | --- |
| 阈值属性 | `backend/pom.xml` `<properties>` | `jacoco.line.minimum=0.70`、`jacoco.aggregate.minimum=0.90`（核心类统一）、`jacoco.excludes`、`jacoco.merged.datafile`；ratchet 属性已于 2026-12-13 全部移除 |
| 采集 | `backend/pom.xml` jacoco `prepare-agent` | `destFile=${jacoco.merged.datafile}` + `append=true`，两阶段写同一 exec |
| 聚合 | `backend/co-coverage`（无源码模块） | `unpack` 各模块 classes 后 `report` 出唯一一份 `jacoco.xml` / HTML |
| 校验 | `backend/co-coverage/pom.xml` execution `coverage-gate`（verify 阶段） | BUNDLE 一条 + 核心类 10 条，`haltOnFailure=true` |
| 开关 | `jacoco.check.skip` | 仅单元阶段临时跳过校验，集成阶段必须开启 |

排除清单（`jacoco.excludes`）：`CampusOverflowApplication*`、`bootstrap/demo/*`、`bootstrap/config/*`。
**未排除任何聚合、领域服务、应用服务、控制器、仓储实现**；`OutboxRelay`、`SecurityConfig` 保留在分母内，由集成测试覆盖，不依赖排除达标。

## 2. 基线实测（单元 + 集成合并）

- 数据文件：`target/jacoco-all.exec`（单元阶段 + 集成阶段追加写入）
- 结果：**行覆盖 2203 / 2690 = 0.8190（分支 516 / 714 = 0.7227），BUNDLE 门禁 0.70 通过**，`All coverage checks have been met.` + `BUILD SUCCESS`
- 首版基线（2026-11-30）：行覆盖 1967 / 2662 = 0.7389；差额来自后续补测与新增用例
- 快照说明：`evidence/jacoco/` 下的 HTML 报告仍是 2026-11-30 生成的那一版（其中 `Course` 仍显示 0.8462）。本次补测后的权威数字是本节的表格与 CI 阶段 4 的判定；要刷新快照，跑完 `verify` 后把 `backend/co-coverage/target/site/jacoco/` 整目录覆盖到 `evidence/jacoco/` 即可。

| 核心类 | 行覆盖 | 实测比率 | 门禁阈值 | 判定 |
| --- | --- | --- | --- | --- |
| `qa.domain.Question` | 70/70 | 1.0000 | 0.90 | 通过 |
| `qa.domain.Answer` | 53/53 | 1.0000 | 0.90 | 通过 |
| `qa.domain.Vote` | 29/29 | 1.0000 | 0.90 | 通过 |
| `qa.domain.Comment` | 32/32 | 1.0000 | 0.90 | 通过 |
| `reputation.domain.ReputationRulebook` | 10/10 | 1.0000 | 0.90 | 通过 |
| `identity.domain.User` | 71/78 | 0.9103 | 0.90 | 通过 |
| `discovery.domain.notification.Notification` | 31/33 | 0.9394 | 0.90 | 通过 |
| `reputation.domain.ReputationAccount` | 40/40 | 1.0000 | 0.90 | 通过 |
| `identity.domain.Course` | 26/26 | 1.0000 | 0.90 | 通过 |
| `reputation.domain.Bounty` | 56/56 | 1.0000 | 0.90 | 通过 |

ratchet 收口说明：`ReputationAccount`（0.87）/ `Course`（0.84）/ `Bounty`（0.69）三条按类下调的下限于 2026-12-13 全部移除，10 条核心类规则统一使用 `jacoco.aggregate.minimum=0.90`。三类当前实测均为 1.0000：
- `Bounty` 与 `ReputationAccount` 由 `BountyLifecycleTest` / `ReputationAccountPointsTest` 覆盖全部取值边界、终态幂等、getter 与 `assignId` 一次分配；
- `Course` 由 `CourseTest#courseRebuiltFromStorageKeepsFieldsAndIdIsAssignedOnlyOnce` 覆盖 `reconstitute`、`assignId` 重复分配拒绝、`name()` 与 `createdAt()`。

门禁配置里不再保留任何低于 0.90 的按类下限，回归时也不允许以「调阈值」代替补测。

### 2.1 仓库主干当前实测（c3ddf48，门禁已生效并判红）

门禁合入主干后，在仓库工作树 `campus-overflow-student/` 上复算同一两阶段命令，实测：

```text
[WARNING] Rule violated for bundle co-coverage: lines covered ratio is 0.68, but expected minimum is 0.70
[WARNING] Rule violated for class com.campusoverflow.qa.domain.Comment: lines covered ratio is 0.84, but expected minimum is 0.90
[WARNING] Rule violated for class com.campusoverflow.qa.domain.Answer: lines covered ratio is 0.78, but expected minimum is 0.90
[INFO] BUILD FAILURE
[ERROR] Failed to execute goal org.jacoco:jacoco-maven-plugin:0.8.12:check (coverage-gate) on project co-coverage:
        Coverage checks have not been met.
```

这说明门禁**在真实主干代码上直接判红**，不是只在本地构造场景里生效。当前 0.68 是 Lab 7 起点基线：方案 2.3 要求 12-12 收口到整体 70%、核心 10 类 90%，缺口由 T-071~T-081（Dev 补测）承担，SM 不背行数、不新增业务测试。补测到位后本文件 §2 的数字即为主干目标值，届时同一条命令应转绿，形成"先红后绿"的完整证据链。
原始日志：`logs/repo-unit.log`、`logs/repo-gate.log`。

## 3. 负向验证（证明门禁真的会拦）

做法：临时移出 `co-reputation-domain/src/test/java/com/campusoverflow/reputation/domain/BountyAndAccountTest.java`，重跑同一两阶段命令，结束后原文件已放回（`git status` 无差异）。

```text
[WARNING] Rule violated for class com.campusoverflow.reputation.domain.ReputationAccount:
          lines covered ratio is 0.40, but expected minimum is 0.87
[WARNING] Rule violated for class com.campusoverflow.reputation.domain.Bounty:
          lines covered ratio is 0.00, but expected minimum is 0.69
[INFO]  BUILD FAILURE
[ERROR] Failed to execute goal org.jacoco:jacoco-maven-plugin:0.8.12:check (coverage-gate) on project co-coverage:
        Coverage checks have not been met.
```

原始日志：`logs/coverage-negative-unit.log`、`logs/coverage-negative-merged.log`（`BUILD FAILURE`）。
补充：把 `jacoco.line.minimum` 用命令行临时抬到 0.99 时，BUNDLE 规则同样判红（`0.71 < 0.99`），说明整体层与核心类层两层都在生效，不是只有一层空转。

## 4. 复算命令（在 `campus-overflow-student/` 下执行）

```powershell
# 阶段一：单元测试采集（跳过门禁，只出数据）
mvn -B -ntp -f backend/pom.xml clean verify -DskipITs `
  -Djacoco.check.skip=true `
  -Djacoco.merged.datafile="$PWD/target/jacoco-all.exec"

# 阶段二：集成测试采集 + 覆盖率门禁判定（集成测试由 Testcontainers 拉起 mysql:8.4 与 redis:7-alpine，无需预设 3307/6379）
mvn -B -ntp -f backend/pom.xml verify -Dsurefire.skip=true `
  -Djacoco.merged.datafile="$PWD/target/jacoco-all.exec"

# 查看唯一一份报告：backend/co-coverage/target/site/jacoco/index.html
# 证据副本：docs/lab7/evidence/jacoco/index.html
```

脚本化复算：`scripts/lab7/verify-coverage.ps1`（内部用 `cmd /c` 调 `mvn.cmd`，PowerShell 直调会把 `-D` 参数拆坏）。

## 5. 已知注意点（踩过的坑，写下来防再次发生）

1. `jacoco.merged.datafile` 必须指向**模块外**路径（如 `${maven.multiModuleProjectDirectory}/target/…`）。指向模块内时，`clean verify` 的 clean 阶段会把上一阶段的 exec 删掉，覆盖率数字无法复算。
2. 核心类规则的 `<includes>` 必须写**点分类名**（`com.campusoverflow.qa.domain.Question`）。写成路径式（`com/campusoverflow/qa/domain/Question`）时 JaCoCo 静默匹配不到类，规则看似存在却永不判红——本地已用负向验证确认修正后生效。
3. 单元阶段与集成阶段必须共用同一 exec 且 `append=true`，否则后一阶段覆盖前一阶段数据，只能得到"单元覆盖"或"集成覆盖"两个数字，违反唯一口径。
