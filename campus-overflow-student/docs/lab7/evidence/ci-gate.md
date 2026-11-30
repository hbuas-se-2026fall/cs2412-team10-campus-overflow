# CI 门禁联调记录（T-068 / T-069 / T-070）

记录 GitHub Actions 流水线在接入双层 JaCoCo 覆盖率门禁与 Checkstyle 后，由「基础设施缺陷导致的红」收敛为「门禁真实判红」的过程。

- 仓库：`hbuas-se-2026fall/cs2412-team10-campus-overflow`
- 工作流文件：仓库根目录 `.github/workflows/ci.yml`（GitHub 仅识别根目录 `.github/workflows/`）
- 后端 job 默认工作目录：`defaults.run.working-directory: campus-overflow-student`
- 观察区间：CI #73 ~ #76（2026-11-30）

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

## 4. 当前状态与待办

- 基础设施缺陷已清零：unpack 阶段、Checkstyle 路径两处均已修复并在 CI 验证。
- CI 仍为红，唯一原因是覆盖率未达阈值，属预期内的「门禁判红」，可作为门禁有效性证据留存。
- 如需 CI 转绿：需为 `com.campusoverflow.qa.domain.Answer`（0.78 → 0.90）、`com.campusoverflow.qa.domain.Comment`（0.84 → 0.90）补充分支覆盖用例，并顺带把 BUNDLE 从 0.68 抬到 0.70。按当前统计（行总数 1761），BUNDLE 需新增约 35 行覆盖。

## 5. 证据索引

| 内容 | 位置 |
| --- | --- |
| run #73 后端 job 日志 | `temp/job-141794927809-logs.txt` |
| run #74 后端 job 日志 | `temp/job-74-backend-logs.txt` |
| run #75 后端 job 日志 | `temp/job-75-backend-logs.txt` |
| run #76 后端 job 日志 | `temp/job-76-backend-logs.txt` |
| 本地覆盖率基线 | `evidence/coverage-baseline.md`、`evidence/jacoco/` |
| 本地 Checkstyle 基线 | `evidence/checkstyle-baseline.md`、`evidence/logs/checkstyle-repo.log` |
