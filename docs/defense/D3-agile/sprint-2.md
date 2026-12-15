# Sprint 2 记录（后端工程骨架与领域代码）

> 对应模板 C（二）Sprint 记录　|　文件位置：`docs/defense/D3-agile/sprint-2.md`
> 证据来源：`docs/backlog/sprint-2-planning-纪要.md`、`docs/backlog/sprint-2-backlog.md`、`docs/lab4/提交物与验收口径.md`、`docs/lab4/不变式-测试覆盖对照表.md`、`docs/lab5/SM交付说明与验收口径.md`、PR #7/#8/#18/#19/#20/#22

## 1. 基本信息（表 7）

| 项 | 内容 |
| --- | --- |
| Sprint 编号 | Sprint 2（后端骨架与领域代码；交织 Lab 4 与 Lab 5） |
| 起止日期 | 2026 年 11 月 18 日 至 2026 年 12 月 7 日（第 7–10 周） |
| Sprint 目标（一句话） | 后端成为可独立构建、可连库启动、可端到端调用的工程（多模块 `mvn clean install`、`docker compose up` 可启动、`POST /api/v1/questions` 打穿并落库），并交付 Lab 4 四项提交物与 Lab 5 前端工程骨架 |
| 计划故事点 / 完成故事点 | 30 / 24（完成率 80%，结转 6 点至 Sprint 3） |

## 2. Sprint 计划会

- 会议日期与时长：**2026-11-04（周三）09:00–10:30，90 分钟**（Lab 4 课前，共享屏幕核对 backlog 与代码现状）
- 主持人：PO（唐志烽）主持目标与范围，SM（左焱之 / Flagg32）主持流程与分工；参会人：唐志烽、Flagg32、江思达、何心怡、柯博，共 5 人
- 关键决策：D1 `CampusOverflowFlowIT` 暂 `@Disabled` 并写明恢复条件（S3 能力就绪后第一件事解禁）；D2 不重排 ADR 编号、新增 ADR-009 对应包结构；D3 工程文档随工程目录、实验提交物放仓库根 `docs/`；D4 投票/评论/标签/认证先登记缺口，S3 统一补故事与验收
- 任务拆分：22 项（T-027~T-048），纳入 4 条承接故事（US-007/009/012/004）与 Lab 4 提交物、Lab 5 前端任务

### 表 8　Sprint 2 待办事项（按任务包汇总，总额 30 点）

| Issue | 用户故事 / 任务 | 估算（故事点） | 负责人 |
| --- | --- | ---: | --- |
| [#13](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/13) [#14](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/14) [#15](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/15) | US-007 / US-009 / US-012 的 co-qa 聚合、应用服务与测试闭环（T-028~T-030、T-032） | 13 | 江思达 |
| [#12](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/12) | US-004 读路径与软删除/空态异常口径（T-029 查询侧、T-031 空库迁移验证） | 5 | 江思达、何心怡 |
| — | T-027 多模块 Maven 骨架（27 模块 / 6 上下文）、T-033 Logback JSON 日志与 TraceId、T-037 文档修复、T-038 FlowIT 处置、T-039 不变式覆盖核查 | 6 | 江思达、柯博、SM |
| — | Lab 4 提交物与验收证据：T-034 `POST /api/v1/questions` 贯通、T-035 Postman 运行证据、T-036 ADR-009 包结构、T-040 代码走查、T-041~T-043 Planning 纪要与验收口径 | 4 | 江思达、何心怡、柯博、PO |
| — | Lab 5 前端骨架：T-044 依赖与目录、T-045 OpenAPI 类型生成与 axios 封装、T-046 列表/详情接 TanStack Query、T-047 ESLint/Prettier/Husky 门禁、T-048 CI 前端门禁与录屏归档 | 2 | 江思达、何心怡、SM |
| — | **合计** | **30** | 22 项任务 |

> 逐条任务的状态、验收标准与偏差记录（未引入 zustand、UI 自研样式、生成工具用 `openapi-typescript`）见 `docs/backlog/sprint-2-backlog.md` 与 `docs/lab5/SM交付说明与验收口径.md`。

## 3. 燃尽图

![Sprint 2 燃尽图](burndown/sprint-2.png)

- 横轴为工作日（11-18 至 12-07，共 14 个工作日）；理想线 30 点等速燃尽；实际线按任务完成与合并记录回填，最终剩余 **6 点**（24/30，80%）。
- 数据表见 `burndown/burndown-data.csv`。
- 结转说明：6 点（问题编辑/删除、标签体系等相关任务）未在 Sprint 2 内收口，退回 Product Backlog 顺延 Sprint 3，不拆分为新故事。

## 4. Sprint 评审会与回顾会

### 4.1 Sprint 评审会

- 时间：2026-12-07（Sprint 末）；验收结论：**接受 24 点**，6 点**退回 Backlog 顺延 Sprint 3**。
- 演示内容：
  - 多模块后端 `mvn clean install -DskipITs` 可构建、`mvn clean verify` 单元/架构阶段通过（基线 18 个测试类 / 91 个用例，0 失败 0 跳过）；
  - `co-qa` 领域聚合（Question/Answer/Vote/Comment/Tags）与三层分包，ArchUnit FF-1~FF-6 通过；
  - Lab 4 提交物按 D1 口径验收（集成测试禁用并写明恢复条件）、D2/D3 文档路径与 ADR 编号口径；
  - Lab 5 前端骨架（路由、API 客户端、QueryClient、ErrorBoundary、pre-commit 门禁与 CI 前端 job）。
- 未完成处理：编辑/删除与标签体系等 6 点顺延 Sprint 3；`CampusOverflowFlowIT` 仍为 `@Disabled`，恢复条件列为 Sprint 3 DoD；投票/评论/标签/教师认证的「有代码、无需求」缺口由 PO 登记，Sprint 3 补 US-016~US-019 与验收。

### 4.2 Sprint 回顾会（表 9）

| 做得好 | 待改进 | 行动项（负责人、落实的 Sprint） |
| --- | --- | --- |
| 六上下文多模块骨架与三层分层一次成型，ArchUnit 强制依赖方向；42 条不变式逐条对照测试，重判后已覆盖 35（83.3%）、有测试触达 38（90.5%）；Sprint 1 的 26 张任务卡按仓库证据完成回填（A-09），过程欠账未继续滚存 | ① 集成测试依赖 S3 能力，本 Sprint 只能 `@Disabled`，验收口径需向教师书面说明（D1）；② 部分 Lab 4 提交物（空库迁移、Postman 运行证据）到 Sprint 后段仍未收口；③ 前端骨架与后端契约并行修改 `api.ts`/`openapi.yaml` 存在冲突风险；④ 站会仍无书面记录 | ① T-063：S3 第一件事解除 FlowIT `@Disabled` 并让全链路用例转绿（左焱之，Sprint 3）；② T-062：Sprint 3 建立分支/PR 节奏与每日看板点检，24h 未评审 PR 清零（左焱之，Sprint 3）；③ 共享文件 `frontend/src/api.ts`、`openapi.yaml`、`generated/schema.ts` 由 SM 统一收口（左焱之，Sprint 3）；④ T-059：补 US-016~US-019 故事与 Gherkin，闭合需求追溯缺口（唐志烽，Sprint 3） |

上一 Sprint 行动项落实：A-09 已于 2026-11-05 完成（26 条任务状态回填）；Sprint 2 起责任人每日更新状态的约定写入 `sprint-2-backlog.md` §六，但直至 Sprint 3 才建立书面点检。

## 5. 出勤（表 10）

| 成员 | 计划会（11-04） | 评审会（12-07） | 回顾会（12-07） | 站会次数 |
| --- | --- | --- | --- | --- |
| 唐志烽（PO） | 出席 | 出席 | 出席 | 无书面记录 |
| 左焱之（SM） | 出席 | 出席 | 出席 | 无书面记录 |
| 柯博（Ke-1226） | 出席 | 出席 | 出席 | 无书面记录 |
| 江思达（houhai6） | 出席 | 出席 | 出席 | 无书面记录 |
| 何心怡（hehe309） | 出席 | 出席 | 出席 | 无书面记录 |

> 计划会出席以 `sprint-2-planning-纪要.md` 参会人名单为准；评审/回顾未单独设签到表。站会记录缺口已在 Sprint 3 以 `docs/lab6/standup-log.md` 部分补齐（仍非每日全覆盖，见 `README.md` 第五节）。
