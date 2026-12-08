# T-071 / T-072 · 声誉限界上下文补测证据（Ke-1226）

- 记录时间：2026-12-08
- 基线提交：`main@d2d0491`（PR #46 合并后）
- 分支：`test/reputation-coverage-ke1226`
- 提交：`6526d0c test(reputation): cover domain aggregates and application services`

## 1. 交付范围

| 模块 | 新增测试文件 | 用例数 | 说明 |
| --- | --- | --- | --- |
| co-reputation-domain | BountyLifecycleTest、ReputationAccountPointsTest、ReputationVocabularyTest | 27 | 三聚合生命周期、积分边界、词汇与规则表 |
| co-reputation-application | LeaderboardServiceTest、ReconciliationServiceTest、ReputationApiImplTest、ReputationEventHandlersTest、ReputationLedgerServiceTest、ReputationTestDoubles | 28 | 应用服务与领域事件处理器，含共用测试替身 |
| 合计 | 9 个文件 / 1179 行 | 55 | BountyServiceTest 与 main 既有版本一致，未重复提交 |

T-071 承诺（+135 行、≥18 条 application 用例、co-reputation-application 行覆盖 ≥70%）与实际对比：

| 指标 | 承诺 | 实际 |
| --- | --- | --- |
| 新增行数 | ≥135 | 1179 |
| application 新增用例 | ≥18 | 28 |
| co-reputation-application 行覆盖 | ≥70% | 230/230 = 100% |

## 2. 覆盖率结果（JaCoCo 0.8.12）

采集方式：合并执行数据文件 `campus-overflow-student/target/jacoco-all.exec`，按模块 classes 目录解析。

### 2.1 T-072 三聚合 90% 门槛

| 聚合 | 覆盖行 / 总行 | 行覆盖率 | 门槛 | 结论 |
| --- | --- | --- | --- | --- |
| Bounty | 56 / 56 | 100.0% | ≥90% | 达标 |
| ReputationAccount | 40 / 40 | 100.0% | ≥90% | 达标 |
| ReputationRulebook | 10 / 10 | 100.0% | ≥90% | 达标 |

### 2.2 模块行覆盖率

| 模块 | 覆盖行 / 总行 | 行覆盖率 | 门槛 | 结论 |
| --- | --- | --- | --- | --- |
| co-reputation-domain | 165 / 165 | 100.0% | — | 全类覆盖 |
| co-reputation-application | 230 / 230 | 100.0% | ≥70% | 达标 |

application 模块各服务类覆盖：BountyService 71/71、ReputationEventHandlers 37/37、LeaderboardService 37/37、ReputationQueryService 23/23、ReputationLedgerService 17/17、ReconciliationService 12/12、BadgeService 11/11、ReputationApiImpl 10/10。

## 3. 复现步骤

```powershell
cd campus-overflow-student
mvn -B -f backend/pom.xml -pl co-reputation/co-reputation-domain,co-reputation/co-reputation-application -am test
mvn -B -f backend/pom.xml -pl co-reputation/co-reputation-domain,co-reputation/co-reputation-application jacoco:report -Djacoco.dataFile=target/jacoco-all.exec
# 明细见各模块 target/site/jacoco/jacoco.csv
```

- Checkstyle：`mvn -B -f backend/pom.xml -pl co-reputation/co-reputation-domain,co-reputation/co-reputation-application checkstyle:check` 通过（须在 `campus-overflow-student` 目录执行，配置以 `${user.dir}/config/checkstyle` 为根）。
- 测试执行：domain 42 用例、application 55 用例，全部通过。

## 4. 全仓门禁现状（供 T-068 / T-070 参考）

以 `-DskipITs` 单次 verify 复跑，co-coverage 的 `coverage-gate` 判定 bundle 行覆盖率 0.49 < 0.70，BUILD FAILURE；同时 Notification 0.82、User 0.85 未达 0.90 聚合门槛。说明全局门槛依赖各限界上下文补测到位后再复核，本次提交只覆盖声誉上下文。

## 5. 边界说明

- 未修改任何业务实现代码，仅新增测试与测试替身。
- 未排除任何聚合、领域服务、应用服务、控制器、仓储实现以降分母。
- 未引入前端测试框架与 Pact Broker。
