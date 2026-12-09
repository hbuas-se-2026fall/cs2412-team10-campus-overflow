---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: 31e7cf1207b8d082b268a2ac107cd18b_91f33a5eecb111f1a20652540072b1e8
    ReservedCode1: Y2oTk+d8EzcKL/KTOAI8QVg9BkeGXWYeprGtnhfqZcPDblIVOLhFiL9dgMM87t04hFrSMzt48b/HqCnEuOqLCTi9it2DpOtdlsG4++JaAMh9D2tWVBV+YClRCrPSuKF3ZsuZcC0UeGqK4JCn0ekX+dCWPMWqtz7E2zMIUMEKiY8YZuw7QRayVs1/UGg=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: 31e7cf1207b8d082b268a2ac107cd18b_91f33a5eecb111f1a20652540072b1e8
    ReservedCode2: Y2oTk+d8EzcKL/KTOAI8QVg9BkeGXWYeprGtnhfqZcPDblIVOLhFiL9dgMM87t04hFrSMzt48b/HqCnEuOqLCTi9it2DpOtdlsG4++JaAMh9D2tWVBV+YClRCrPSuKF3ZsuZcC0UeGqK4JCn0ekX+dCWPMWqtz7E2zMIUMEKiY8YZuw7QRayVs1/UGg=
---

# CI 门禁联调记录（T-068 / T-069 / T-070）

记录 GitHub Actions 流水线在接入双层 JaCoCo 覆盖率门禁与 Checkstyle 后，由「基础设施缺陷导致的红」收敛为「门禁真实判红」的过程。

- 仓库：`hbuas-se-2026fall/cs2412-team10-campus-overflow`
- 工作流文件：仓库根目录 `.github/workflows/ci.yml`（GitHub 仅识别根目录 `.github/workflows/`）
- 后端 job 默认工作目录：`defaults.run.working-directory: campus-overflow-student`
- 观察区间：CI #73 ~ #79（2026-11-30）

## 1. 失败链与根因

| Run | 提交 | 失败步骤 | 根因 | 处理 |
| --- | --- | --- | --- | --- |
| #73 | `0a6dd85` | 后端 / 单元测试 | `maven-dependency-plugin:3.8.1:unpack-dependencies` 在 `co-coverage` 上执行时上游模块尚未 package，报 `Artifact has not been packaged yet`（MDEP-98） | 将 `co-coverage` 的 `unpack-dependencies` / `copy-bootstrap` 绑定阶段后移，使其在依赖模块打包之后执行 |
| #74 | `2953776` | 后端 / 规范检查（Checkstyle） | `Unable to find suppressions file at location: .../campus-overflow-student/backend/config/checkstyle/suppressions.xml`：`${maven.multiModuleProjectDirectory}` 在 runner 上解析为 pom 所在目录 `backend` | 规则路径基准改为 `${user.dir}` |
| #75 | `fa33fbd` | 后端 / 规范检查（Checkstyle） | 上一提交实际未改动 `backend/pom.xml`（替换未命中，内容与原文件字节一致），报错同 #74 | 重新生成 diff 并核对长度变化后提交，`lenOld=12994 → lenNew=13205` |
| #76 | `8be9051` | 后端 / 集成测试与覆盖率门禁 | Checkstyle 已通过；判红来自覆盖率门禁本身 | 见第 3 节 |

### 关键报错原文

```text
[ERROR] Failed to execute goal org.apache.maven.plugins:maven-checkstyle-plugin:3.6.0:check (default-cli) on project campus-overflow:
Failed during checkstyle execution: Unable to find suppressions file at location:
/home/runner/work/cs2412-team10-campus-overflow/cs2412-team10-campus-overflow/campus-overflow-student/backend/config/checkstyle/suppressions.xml
```

### 为什么本地不报错

本机 Maven 3.9.16 在 `-f backend/pom.xml` 且工作目录为 `campus-overflow-student` 时，把 `${maven.multiModuleProjectDirectory}` 解析为 `C:\co6c\campus-overflow-student`（`mvn help:evaluate` 实测），因此本地 `mvn checkstyle:check` 28 模块 0 违规、BUILD SUCCESS；runner 上同一属性解析为 `.../campus-overflow-student/backend`。该属性在仓库未提交 `.mvn` 目录时随 Maven 版本在「pom 所在目录」与「执行目录」之间漂移，属不稳定基准。

## 2. 采用的修复

`campus-overflow-student/backend/pom.xml`（父 pom 属性段）：

```xml
<!-- 基准目录用 ${user.dir}（执行 mvn 的目录，即 campus-overflow-student）：
     ${maven.multiModuleProjectDirectory} 在仓库未提交 .mvn 目录时，随 Maven
     版本在「pom 所在目录 backend」与「执行目录」之间漂移，CI 上会解析
     成 backend/config/... 以致找不到规则文件。约定构建命令均在该目录执行。 -->
<checkstyle.config.location>${user.dir}/config/checkstyle/checkstyle.xml</checkstyle.config.location>
<checkstyle.suppressions.location>${user.dir}/config/checkstyle/suppressions.xml</checkstyle.suppressions.location>
```

约束：所有构建命令必须在 `campus-overflow-student` 目录执行（CI 已由 `defaults.run.working-directory` 保证）。

本地验证：`mvn -B -ntp -f backend/pom.xml checkstyle:check` → 28 模块 `You have 0 Checkstyle violations.`，BUILD SUCCESS。

## 3. CI #76：门禁真实判红

Job `后端构建与验证`（id=141815619033，run id=46409280475，sha `8be9051`）步骤结论：

| 步骤 | 结论 |
| --- | --- |
| 5 编译 | success |
| 6 单元测试 | success（Failures 0 / Errors 0） |
| 7 架构约束检查 | success |
| 8 规范检查（Checkstyle） | **success**（本次修复生效） |
| 9 覆盖率采集（单元） | success |
| 10 集成测试与覆盖率门禁 | **failure**（门禁判红） |
| 11 SonarQube 扫描 | skipped |

判红原文：

```text
[WARNING] Rule violated for bundle co-coverage: lines covered ratio is 0.68, but expected minimum is 0.70
[WARNING] Rule violated for class com.campusoverflow.qa.domain.Comment: lines covered ratio is 0.84, but expected minimum is 0.90
[WARNING] Rule violated for class com.campusoverflow.qa.domain.Answer: lines covered ratio is 0.78, but expected minimum is 0.90
[ERROR] Coverage checks have not been met.
```

这三条与本地实跑基线完全一致（BUNDLE 0.68 < 0.70、Comment 0.84 < 0.90、Answer 0.78 < 0.90），说明：

1. 单元与集成共用同一份 `jacoco-all.exec`，合并口径在 runner 上正确生效；
2. 聚合模块 `co-coverage` 的 BUNDLE 规则与逐类规则均被真实求值，门禁具备判红能力；
3. 差异仅来自测试覆盖缺口，不再是配置缺陷。

## 4. CI #79：补测试后门禁转绿（2026-11-30）

补测思路：不改阈值、不关 check，只补真实分支覆盖。

| 新增测试 | 用例数 | 覆盖目标 |
| --- | --- | --- |
| `backend/co-reputation/co-reputation-application/src/test/java/com/campusoverflow/reputation/application/BountyServiceTest.java` | 11 | `BountyService` open 权限/积分合法性、settleOnAccept 结算与自身采纳退款、expireDue 回收、latest 视图映射 |
| `backend/co-qa/co-qa-domain/src/test/java/com/campusoverflow/qa/domain/AnswerCommentEditTest.java` | 7 | `Answer.edit/endorse/softDelete/取值器`、`Comment.reconstitute/取值器` |

- 提交：`4d835dc`（sprint/lab7-quality-gate）、`b0bfb2b`（lab7/t067-t070-quality-gate）
- run #79 结论：**success**（前端构建 success、后端构建与验证 success、容器镜像构建 success；SonarQube 仍为 skipped，未配置 token）
- 门禁原文：

```text
[INFO] Running com.campusoverflow.qa.domain.AnswerCommentEditTest
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0
[INFO] Running com.campusoverflow.reputation.application.BountyServiceTest
[INFO] Tests run: 11, Failures: 0, Errors: 0, Skipped: 0
[INFO] All coverage checks have been met.
[INFO] BUILD SUCCESS
```

覆盖率前后对比（行级，聚合模块 `co-coverage`）：

| 指标 | #76 判红 | #79 转绿 | 阈值 |
| --- | --- | --- | --- |
| BUNDLE | 0.6863 | **0.7188** | ≥ 0.70 |
| `qa.domain.Answer` | 0.788 | **1.000** | ≥ 0.90 |
| `qa.domain.Comment` | 0.844 | **1.000** | ≥ 0.90 |
| `reputation.application.BountyService` | 1.000 | 1.000 | — |

踩坑记录：新增测试第一次误提交到仓库根 `backend/`（真实构建路径是 `campus-overflow-student/backend/`），CI 检出后不编译这两个文件，门禁数字与 #76 完全一致；改到真实源码树后 #79 一次通过。

### 4.1 归档日志与索引推送后的复跑（run #90）

把 `evidence/logs/` 下的 10 份原始日志与更新后的 `README.md` 推送回 `sprint/lab7-quality-gate` 后，CI 自动触发 run #90（id=47005534408，2026-12-03）。

| 步骤 | 结论 |
| --- | --- |
| 5 编译 | success |
| 6 单元测试 | success |
| 7 架构约束检查 | success |
| 8 规范检查（Checkstyle） | success |
| 9 覆盖率采集（单元） | success |
| 10 集成测试与覆盖率门禁 | **success**（`All coverage checks have been met.`） |
| 11 SonarQube 扫描 | skipped（未配置 `SONAR_TOKEN`） |
| 12/13 归档报告 | success |

三个 job（前端构建 success、后端构建与验证 success、容器镜像构建 success）全绿。该 run 证明：**证据归档动作本身不影响门禁判定，分支在归档后仍为绿**，可作为"日志已推、门禁仍过"的直接凭据。

### 4.2 并入 main 后的回归与 PR 通道实测（run #96 / #98 / #99，PR #46）

分支长时间未接主干，`sprint/lab7-quality-gate` 已落后 main 32 个提交，且 `ci.yml` 两侧都改过。2026-12-03 完成合并 → 回归 → 开 PR → PR 通道实测的闭环。

**合并动作**

- 合并来源：main `4ebe4eb`（Merge pull request #44），并入 `sprint/lab7-quality-gate`，产生 merge commit `fdb2551`
- `ci.yml` 用三方合并（`git merge-file --diff3`）处理：仅 1 个冲突块（原第 129 行）
  - 保留本侧「归档覆盖率与规范检查报告」步骤（`upload-artifact@v4`，归档 jacoco 报告与 checkstyle-result.xml）
  - 弃用 main 侧旧的独立「集成测试」阶段——其 `-Dco.it.*` 参数已被本侧阶段 6 完整覆盖，避免同一批集成测试跑两遍
  - main 侧新增的 `services: mysql:8.4 / redis:7` 保留（本侧已含，无重复）
- 其余 110 个 main 改动文件按 main 版本落地；`QuestionCommandService.java` 取 main 版本

**三次 run 判读**

| run | 事件 | head | 结论 | 说明 |
| --- | --- | --- | --- | --- |
| #96（id 47008945680） | push | `fdb2551` | **failure** | 后端七阶段与前端全绿，新增的「容器镜像构建」job 判红：`Child module /src/co-coverage of /src/pom.xml does not exist` |
| #98（id 47009690662） | push | `9fb86dd` | **success** | 三 job 全绿 |
| #99（id 47010802870） | pull_request（PR #46） | `9fb86dd` | **success** | 后端 12 步 success、1 步 skipped；容器镜像构建 skipped（该 job 仅 push 触发） |

**#96 判红根因与修复**

`campus-overflow-student/deploy/backend.Dockerfile` 的三阶段构建里，依赖预热层先 `COPY` 各模块 `pom.xml` 再执行 `mvn dependency:go-offline`；Lab7 新增的 `co-coverage` 模块被父 pom 的 `<modules>` 引用，但该层未拷它的 `pom.xml`，于是 Reactor 找不到子模块。修复方式：在该层补拷 `co-coverage/pom.xml`（commit `9fb86dd`），不触碰任何门禁配置与阈值。

> 该问题只在镜像构建 job 暴露，本地与本机无 Docker 均无法发现——这也是把「容器镜像构建」纳入 CI 的价值所在。

**PR 通道实测结论（run #99）**

| 步骤 | 结论 |
| --- | --- |
| 5 编译 | success |
| 6 单元测试 | success |
| 7 架构约束检查 | success |
| 8 规范检查（Checkstyle） | success（28 个模块均 `You have 0 Checkstyle violations.`） |
| 9 覆盖率采集（单元） | success |
| 10 集成测试与覆盖率门禁 | **success**（`Analyzed bundle 'co-coverage' with 201 classes` / `All coverage checks have been met.`） |
| 11 SonarQube 扫描 | skipped（未配置 `SONAR_TOKEN`） |
| 12 / 13 归档报告 | success |

覆盖率复算（独立口径）：从本 run 的 artifact `backend-coverage-report` 取出 `backend/co-coverage/target/site/jacoco/jacoco.csv`，逐类求和、不做任何排除——整体行覆盖 **2069 / 2690 = 76.91%**，分支覆盖 455 / 714 = 63.73%（阈值不约束分支覆盖）。与 #79 的 0.7188 相比数字上移，是因为并入 main 的 40 个提交改变了参与判定的 201 个类的构成；两次 run 的口径一致，均可复算。

原始输出留痕：`logs/ci-run99-pr-coverage.log`。

**PR 信息**

- PR #46：`sprint/lab7-quality-gate` → `main`，`https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/pull/46`
- 合并：2026-12-03T01:28:19Z 已合入 main，merge commit `d2d0491415d8`（13 commits / 337 files / +13514 −12）；CI 检查 run #99 为 success

### 4.3 合入后的主干回归与证据回补（run #100 / #109）

| run | 事件 | head | 结论 | 说明 |
| --- | --- | --- | --- | --- |
| #100（id 47011818327） | push（main） | `d2d049141`（PR #46 合并提交） | **success** | 三 job 全绿，合入后主干门禁与镜像构建同时成立 |
| #109（id 48192335919） | pull_request（PR #50） | `b06032997` | **success** | 后端 12 步 success、前端 9 步 success、容器镜像构建 skipped（仅 push 触发） |

PR #50（`docs(lab7): 回补 PR 通道 run #99 门禁证据与 ci-gate 实测记录`）于 2026-12-09T00:07:24Z 合入 main，merge commit `e2298bdb297d`，把 run #99 的 pull_request 通道原文（`logs/ci-run99-pr-coverage.log`）与本节实测记录写入主干。

> 主干 push 通道 run #107 / #108 / #111 的判红点不在 Lab7 七阶段门禁，而在「容器镜像构建」job 的「构建前端镜像」步骤：`ERR_PNPM_IGNORED_BUILDS`（Ignored build scripts: esbuild@0.21.5）。根因是 Lab8 前端 pnpm 化后 `deploy/frontend.Dockerfile` 用 `pnpm@latest`（10+）默认不执行依赖构建脚本，与 ci.yml 前端 job 固定的 pnpm 9 不一致。修复 PR #52（`fix/lab8-frontend-pnpm-build`）把镜像内 pnpm 固定为 9，并在 `frontend/package.json` 声明 `pnpm.onlyBuiltDependencies = ["esbuild"]`。

## 5. 证据索引

| 内容 | 位置 |
| --- | --- |
| run #73 后端 job 日志 | `temp/job-141794927809-logs.txt` |
| run #74 后端 job 日志 | `temp/job-74-backend-logs.txt` |
| run #75 后端 job 日志 | `temp/job-75-backend-logs.txt` |
| run #76 后端 job 日志 | `temp/job-76-backend-logs.txt` |
| run #78 后端 job 日志（错路径，未生效） | `temp/job-78-backend-logs.txt` |
| run #79 后端 job 日志（转绿） | `temp/job79-logs.zip`（实为纯文本日志） |
| run #79 覆盖率报告归档 | `temp/ci79/cov/` |
| 本地覆盖率基线 | `evidence/coverage-baseline.md`、`evidence/jacoco/` |
| 本地 Checkstyle 基线 | `evidence/checkstyle-baseline.md`、`evidence/logs/checkstyle-repo.log` |
*（内容由AI生成，仅供参考）*
