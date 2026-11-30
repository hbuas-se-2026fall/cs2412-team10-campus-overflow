# CampusOverflow · Lab 7 测试与质量门禁 · 证据索引

> SM：左焱之（Flagg32）｜更新：2026-11-30｜对应任务：T-067 ~ T-070（门禁基础设施）、T-082 ~ T-083（课内执行与证据归档）
> 判据口径：每一项都能"点开文件"或"复制一条命令重跑"，不接受"已完成/基本通过"。

## 一、五分钟看懂结论

| 门禁 | 现状 | 一处可复算入口 |
| --- | --- | --- |
| 覆盖率（整体 ≥ 70%） | **已接入并通过**：实测 73.89%（1967/2662） | `coverage-baseline.md` + `jacoco/index.html` |
| 覆盖率（核心 10 类逐类） | **已接入并通过**，三个 ratchet 类按当前值向上取整设下限 | `coverage-baseline.md` 第 2 节表格 |
| 覆盖率门禁会拦人 | **已验证**：移走 1 个测试类后 `BUILD FAILURE` | `logs/coverage-negative-merged.log` |
| Checkstyle（只拦新增） | **已接入并通过**：存量 22 条已分类处置，实跑 0 违规 | `checkstyle-baseline.md` + `logs/checkstyle-gate.log` |
| Checkstyle 会拦人 | **已验证**：新建 `import java.util.*` 被 `AvoidStarImport` 拦下 | `logs/checkstyle-negative.log` |
| SonarQube 首扫 | **未完成**：本机无 Docker，服务无法启动，编排与配置已就绪 | `sonar-baseline.md` 阻塞说明 |
| CI 七阶段 | **已改造，待推送实跑取证**：`ci.yml` 已扩为七阶段 | `.github/workflows/ci.yml` |
| 课内冻结 main（T-082） | 未开始（12-15 课内执行） | — |
| 评审 PDF（T-085 等） | 未开始（属评审任务，非 SM 产出） | `reviews/`（空目录） |

## 二、目录清单

```
docs/lab7/evidence/
├─ README.md                  ← 本文件：总索引与复算命令
├─ coverage-baseline.md       ← T-068 覆盖率双层门禁：配置位置、实测值、负向验证、复算命令
├─ checkstyle-baseline.md     ← T-069 规范门禁：规则集、存量 22 条处置、负向探针
├─ sonar-baseline.md          ← T-067 Sonar 首扫：已交付项、启动步骤、阻塞说明
├─ jacoco/                    ← JaCoCo 聚合 HTML（整体 + 201 个类逐类），可直接双击 index.html
└─ logs/                      ← 原始日志（Maven 控制台原样归档）
   ├─ coverage-baseline-unit.log      单元阶段采集
   ├─ coverage-baseline-merged.log    单元+集成合并后门禁通过（BUILD SUCCESS）
   ├─ coverage-negative-unit.log      负向验证：单元阶段
   ├─ coverage-negative-merged.log    负向验证：门禁判红（BUILD FAILURE）
   ├─ checkstyle-gate.log             规范门禁通过（0 violations）
   ├─ checkstyle-baseline.log         存量基线采集（22 条明细）
   └─ checkstyle-negative.log         新增违规被拦（AvoidStarImport）
```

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

## 五、待补项（如实列出，不当作已完成）

| 事项 | 原因 | 补齐方式 |
| --- | --- | --- |
| `sonar-dashboard.png` / `sonar-scan.log` | 本机无 Docker，Sonar 服务未启动 | 在有 Docker 的机器上按 `sonar-baseline.md` 第 2 节执行后回填 |
| `ci-run.png`（两次失败 run 链接） | CI 改动尚未推送触发 | 推送分支后，先制造一次门禁失败 run、再一次全绿 run，截图 + 贴 run 链接 |
| `reviews/PR-<号>-<姓名>.pdf` | 属评审任务产出，非 SM 交付 | 由评审责任人提交后由 SM 抽检 |
| T-082 课内四步证据 | 12-15 课内执行 | 课内按时间轴执行并补录 |
