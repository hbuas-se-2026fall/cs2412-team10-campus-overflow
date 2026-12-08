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
| SonarQube 首扫 | **未完成**：本机无 Docker，服务无法启动，编排与配置已就绪 | `sonar-baseline.md` 阻塞说明 |
| CI 七阶段 | **已跑通并归档**：run #79（id 46414695710）、#80、#90（id 47005534408，日志归档后复跑）三个 job 全绿，后端 step 10 输出 `All coverage checks have been met.` + `BUILD SUCCESS` | `ci-gate.md` 第 4 节与 4.1 节（判红/转绿原文与 run 号）+ `logs/coverage-baseline-merged.log`；run 见 `https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/actions/runs/47005534408` |
| 分支与合入 | **未合 main**：Lab7 全部改动在 `sprint/lab7-quality-gate`、`lab7/t067-t070-quality-gate` 两条分支，PR 待开 | 见下方第五节待补项 |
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
├─ jacoco/                    ← JaCoCo 聚合 HTML（整体 + 201 个类逐类），可直接双击 index.html
└─ logs/                      ← 原始日志（Maven 控制台原样归档，共 10 份）
   ├─ coverage-baseline-unit.log      单元阶段采集（阶段一，跳过门禁只出数据）
   ├─ coverage-baseline-merged.log    单元+集成合并后门禁通过（`All coverage checks have been met.` / BUILD SUCCESS）
   ├─ coverage-negative-unit.log      负向验证：单元阶段（移出 BountyAndAccountTest 后采集，SUCCESS）
   ├─ coverage-negative-merged.log    负向验证：门禁判红（ReputationAccount 0.40 / Bounty 0.00，BUILD FAILURE）
   ├─ checkstyle-gate.log             规范门禁通过（0 violations）
   ├─ checkstyle-baseline.log         存量基线采集（22 条明细已分类处置后 0 violations）
   ├─ checkstyle-negative.log         新增违规被拦（co-shared-kernel 1 violation / AvoidStarImport，BUILD FAILURE）
   ├─ checkstyle-repo.log             在仓库根试跑 checkstyle 的记录（0 violations，用于确认工作目录不影响判定）
   ├─ repo-unit.log                   在仓库根试跑单元阶段采集（SUCCESS）
   └─ repo-gate.log                   在仓库根试跑合并门禁（判红：bundle 0.68 < 0.70，BUILD FAILURE）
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

## 五、待补项（如实列出，不当作已完成）

| 事项 | 原因 | 补齐方式 |
| --- | --- | --- |
| `sonar-dashboard.png` / `sonar-scan.log` | 本机无 Docker，Sonar 服务未启动，首扫无法执行 | 在有 Docker 的机器上按 `sonar-baseline.md` 第 2 节执行后回填四项指标 |
| 合入 main 的 PR | 两条 Lab7 分支尚未开 PR，改动未进主干 | 按口径 4/5 拆 PR：父 pom 与 co-coverage、CI 改动分单提交，PR 上全绿后合并 |
| 分支落后 main 的合并验证 | 分支落后 main 若干提交，未验证合并后编译与门禁是否仍绿 | 开 PR 后先同步 main 再跑一次 CI，以 PR 上的 run 为准 |
| `reviews/PR-<号>-<姓名>.pdf` | 属评审任务产出，非 SM 交付 | 由评审责任人提交后由 SM 抽检 |
| T-082 课内四步证据 | 12-15 课内执行 | 课内按时间轴执行并补录 |

> 已消除项：原待补的 `ci-run.png`（两次 run 截图）不再需要——改以 `ci-gate.md` 第 4 节的 run id 链接 + `logs/` 原始日志归档，可点开可复算，强于截图。
