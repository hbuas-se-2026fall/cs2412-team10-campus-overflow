# Lab 6 Sprint3 缺陷台账

> Sprint：Sprint 3　|　实验：Lab 6　|　维护人：柯博（Ke-1226）
> 模块范围：`co-qa/**`、`co-reputation/**`、`co-discovery/**`（通知链路）　|　最近更新：2026-12-03
> 来源：T-058 优先排查清单三项（搜索投影重试、采纳后声誉与通知事务边界、删除后索引与通知残留）的只读调研，
> 以及 T-055 逐条对照过程中发现的不一致；2026-12-01 补记 D-QA-10 修复与 D-QA-09 口径；
> 2026-12-03 补记 D-QA-08 修复（`co-discovery` 通知侧，PR #41）。

## 一、状态说明

| 状态 | 含义 |
| --- | --- |
| 已修复 | 修复代码与回归测试已在本 PR 内，`mvn test` 通过 |
| 待排期 | 已登记根因与复现路径，尚未修复，需在后续 Sprint 或随对应模块负责人排期 |
| 口径留档 | 非缺陷，但验收时易误判，记录判定口径 |

## 二、已修复（本 PR）

### D-QA-01　标签使用计数在编辑时重复累加、删除时不回收

| 项 | 内容 |
| --- | --- |
| 严重度 | 中 |
| 位置 | `co-qa/co-qa-application/.../command/QuestionCommandService.java` 的 `edit`、`delete` 方法 |
| 复现步骤 | 1) 以标签 `算法`、`图论` 发布问题，`qa_tag.question_count` 各 +1；2) 编辑问题，标签改为 `算法`、`图论`、`动态规划`；3) 观察 `question_count`：预期仅 `动态规划` +1，实际三个标签都被再加一次；4) 删除该问题，预期三个标签各 -1，实际三个标签保持不变 |
| 实际结果 | `question_count` 随编辑次数线性虚高，删除后永不回落，标签排序与「热门标签」失去参考价值 |
| 根因 | `edit` 对提交的完整标签集合无差别调用 `adjustUsage(tags, +1)`，未与编辑前的集合做差集；`delete` 只在软删问题时回收回答计数，完全没有对标签做减量 |
| 修复 | 新增私有方法 `adjustTagUsage(Set<String> before, List<String> after)`，按差集处理：仅新增的标签 +1、仅被摘掉的标签 -1、未变化的标签不产生变更；`edit` 与 `delete` 均改为调用该方法 |
| 修复 PR | #37 |
| 回归测试 | `TagUsageAndEndorseRegressionTest`：`editOnlyCountsNewlyAddedTags`、`editReclaimsDroppedTags`、`editWithSameTagsTouchesNoCounter`、`deletingQuestionReclaimsTagUsage` |

### D-QA-02　已被软删除的回答仍可被教师认证

| 项 | 内容 |
| --- | --- |
| 严重度 | 中 |
| 位置 | `co-qa/co-qa-domain/.../domain/Answer.java` 的 `endorse(Actor, boolean)` |
| 复现步骤 | 1) 提交一条回答；2) 由作者或课程管理者软删除该回答；3) 课程管理者调用教师认证接口 `POST /api/v1/answers/{id}/endorse`；4) 预期返回业务错误，实际认证成功并发出索引与声誉事件 |
| 实际结果 | 已下线的回答获得认证标记，同时触发 `AnswerEndorsedEvent`，使已删除内容进入搜索与声誉链路，与「软删除后内容不可再参与交互」的规则（`QA-2004` 已在采纳、投票、评论路径拦截）不一致 |
| 根因 | `endorse` 只校验操作者是否为课程管理者（`identity.canManageCourse`），未校验回答自身是否已被软删除；同类校验在同聚合的 `accept` 路径已有 `ensureNotDeleted()`，认证路径遗漏 |
| 修复 | `endorse` 入口补 `ensureNotDeleted()`，已删除回答抛出 `DomainException("QA-2004")` |
| 修复 PR | #37 |
| 回归测试 | `TagUsageAndEndorseRegressionTest`：`deletedAnswerCannotBeEndorsed`（断言错误码 `QA-2004` 且未写入认证人）、`activeAnswerCanStillBeEndorsed` |

### D-QA-10　声誉记账写入次序与 ADR-004 不变式相反

| 项 | 内容 |
| --- | --- |
| 严重度 | 低 |
| 位置 | `co-reputation/co-reputation-application/.../application/ReputationLedgerService.java` 的 `record` 方法 |
| 复现步骤 | 1) 触发一次采纳（回答者 +15）；2) 在账户仓储 `save` 与账本 `append` 上各加一处调用记录；3) 观察先后次序：预期账本在前，实际账户在前 |
| 实际结果 | 先 `applyReputation` + `accounts.save`，后 `ledger.append`。ADR-004 把 `rep_account.reputation` 定义为账本的派生汇总，写入方向应是「账本 → 余额」；次序相反时，一旦遇到跨事务补偿或人工修数，会先看到余额变动而查不到对应流水 |
| 根因 | 实现沿用了「先改对象再记流水」的直觉顺序，未对照 ADR-004 的派生方向。同一事务内提交不产生脏数据，因此验收与既有用例都没有暴露 |
| 修复 | `record` 内改为 `ledger.append(...)` 在前、`applyReputation` + `accounts.save` 在后；类注释同步改为「先查重 → 追加流水 → 更新派生余额」 |
| 修复 PR | 本 PR（`fix/lab6-reputation-ledger-ke1226`） |
| 回归测试 | `ReputationChainAcceptanceTest.ledgerEntryIsAppendedBeforeAccountIsSaved`：用探针仓储记录 `append` 时刻的账户余额（应为记账前的 0）与 `save` 时刻的流水条数（应为 1），把次序固化成断言 |

### D-QA-08　删除问题后通知文案与链接永久残留

| 项 | 内容 |
| --- | --- |
| 严重度 | 高（可演示） |
| 位置 | `co-discovery/co-discovery-application/.../application/NotificationProjector.java`、`NotificationService.java`；`co-discovery/co-discovery-domain/.../domain/notification/Notification.java`；`NotificationRepository` 及其 JPA 适配器 |
| 复现步骤 | 1) 用户 A 发布问题；2) 用户 B 回答，触发「你的问题有新回答」通知，通知里固化 `link=/questions/{id}`；3) 课程管理者删除（软删）该问题；4) 用户 A 打开通知列表，点击该条通知：预期该条已失效、文案可读、不可跳转；修复前仍显示原文案且可点，跳转后接口返回 `QA-1000`（问题不存在） |
| 实际结果 | 通知文案与链接永久保留在通知表中。`ContentDeletedEvent` 只被 `SearchIndexProjector` 消费，通知侧从未订阅，问题删除后既无失效标记也无回收路径；点击即报错，是演示与验收中最容易被抓到的「删了还在」问题 |
| 根因 | 事件订阅缺口（`ContentDeletedEvent` 缺少通知侧消费者）+ 通知在创建时把 `link` 固化成问题详情路径，缺少「目标内容消失」的失效态表达 |
| 修复 | 1) `NotificationProjector.on(ContentDeletedEvent)` 仅处理 `targetType == QUESTION`，按 `questionId` 反查引用该问题的通知并 `invalidate()`；2) `Notification.invalidate()` 幂等：清空 `link`、标题加 `[内容已删除] ` 前缀，仍沿用 200 字截断；3) `NotificationRepository.findReferencingQuestion` 按 `/questions/{id}` 精确匹配（兼容 `#锚点` 与 `?查询串`，避免前缀 like 误命中 `/questions/1` 时把 `/questions/10` 一起失效）；4) 新增 Flyway `V202612011200__dis_notification_invalidated.sql`：`is_invalidated` 列与 `idx_notification_link` 索引；5) `NotificationView`、`openapi.yaml`、前端 `types.ts` / `NotificationsPage.tsx` 同步 `invalidated` 与 `link: string \| null`，失效通知以不可点样式展示 |
| 修复 PR | #41（`fix/lab6-notify-residue-ke1226`） |
| 回归测试 | `NotificationProjectorTest` 4 例：删除问题后通知置失效、跨问题隔离（不影响其他问题通知）、删除回答不误伤问题链接、重复投递同一删除事件保持幂等 |
| 补充说明 | `frontend/src/api/generated/` 为生成物，未手工修改，随下次 `gen:api` 刷新；本条缺陷根因位于 `co-discovery` 通知链路，已完成与模块所有权人何欣怡（T-052~T-054）的归属报备并由其评审（PR #41 approved） |

## 三、已登记待排期

| 编号 | 缺陷 | 严重度 | 位置 | 根因摘要 | 处置建议 |
| --- | --- | --- | --- | --- | --- |
| D-QA-03 | 父文档缺失时搜索增量投影静默丢失 | 中 | `JdbcSearchIndex.adjustAnswerCount`；`SearchIndexProjector.on(AnswerSubmittedEvent)` | `UPDATE` 影响 0 行时返回值被丢弃，事件仍被 `processed_event` 记为已处理；后续 `QuestionPostedEvent` 的 `INSERT ... ON DUPLICATE KEY UPDATE` 不修正 `answer_count`，该问题回答数永久为 0 且无告警 | 投影失败应抛异常交 relay 重试，或在插入时补算增量 |
| D-QA-04 | 死信后无搜索侧重建 / 对账 / 重放入口 | 中 | `OutboxRelay.claim`；`ProcessedEventStore` | `attempts >= maxAttempts` 的行被永久排除，`processed_event` 无按 consumer 清理接口，搜索侧没有类似声誉 `ReconciliationService` 的补偿通道 | 提供按事件 ID 重放与按 consumer 重置的运维入口 |
| D-QA-05 | 毒事件阻塞整批投递 | 中 | `OutboxRelay.relay`、`release` | 遇首个失败即 `break` 并释放其后行，单个持续失败事件可把后续投影与通知阻塞到退避封顶（累计约 15 分钟） | 属一致性优先的取舍，需在 ADR-010 中显式留档 |
| D-QA-06 | 死信导致「声誉成功 / 通知缺失」半边完成且无检测 | 高 | `ReputationEventHandlers`、`NotificationProjector` | 事件进死信后被永久跳过，各监听器事务相互独立，通知与搜索侧无对账服务 | 需补死信告警与跨上下文对账任务 |
| D-QA-07 | 排行榜 Redis 写与去重记录非原子 | 中 | `LeaderboardService.on(ReputationChangedEvent)` | `processed_event` 插入与 Redis `ZINCRBY` 不在同一事务，MySQL 提交失败时去重行回滚而 Redis 已累加，重投后分值虚高 | 改为先写 Redis 记录待重算标记，或由定时任务整体重算 |
| D-QA-09 | 管理者删除有回答的问题后回答成孤儿 | 低 | `Question.softDelete` | 不级联软删 `qa_answer`，回答不可从详情页到达但仍存于表内 | 软删语义下可接受；口径已于 2026-12-01 补入 `docs/adr/006-软删除.md`「删除的级联范围」 |

## 四、口径留档

| 编号 | 事项 | 结论 |
| --- | --- | --- |
| N-QA-01 | 自问自答被采纳时声誉不加分 | `ReputationRulebook.acceptedDelta` 对「回答者＝提问者」返回 0，`ACCEPTED=15` 仅对他人采纳生效。T-055 / T-057 验收造数必须由第二人回答后再采纳，否则会把 0 增量误判为 +15 未生效 |
| N-QA-02 | 采纳后声誉、索引、通知不在同一事务 | 按 ADR-001 / ADR-002 / ADR-009，本地事务 + 事务性发件箱 + 至少一次投递是既定架构，验收时须轮询等待，不能在同一次 HTTP 响应后立即断言三者一致 |

## 五、验证方式

```
cd backend
mvn -o -B test -pl co-qa/co-qa-domain,co-qa/co-qa-application -am
```

PR #37 提交时结果：`co-qa-domain` 22 个用例、`co-qa-application` 22 个用例全部通过（含新增 `TagUsageAndEndorseRegressionTest` 6 个用例）。集成类用例（D-QA-03 至 D-QA-07 的复现）依赖本机 MySQL 与 Redis，本次未启动，未纳入该 PR 验证范围；D-QA-08 的复现不依赖中间件，已由 PR #41 的投影器单测覆盖（见下）。

D-QA-10 的验证命令与结果：

```
cd backend
mvn -B test -pl co-reputation/co-reputation-application -am -Dtest=ReputationChainAcceptanceTest -Dsurefire.failIfNoSpecifiedTests=false
```

2026-12-01 执行结果：`ReputationChainAcceptanceTest` 9 个用例全部通过，含新增的次序用例 `ledgerEntryIsAppendedBeforeAccountIsSaved`。

D-QA-08 的验证命令与结果：

```
cd backend
mvn -B -o test
mvn -B -o test -pl co-discovery/co-discovery-application -am -Dtest=NotificationProjectorTest -Dsurefire.failIfNoSpecifiedTests=false
```

2026-12-02 执行结果：`mvn -B -o test` 全模块通过；`co-discovery-application` 15 个用例全部通过（含新增 `NotificationProjectorTest` 4 例）；`co-bootstrap` 的 `ArchitectureTest`（FF-1~FF-6 架构约束）通过。PR #41 的 CI：后端构建与验证 success、前端构建 success、容器镜像构建 skipped（无镜像相关改动）。
