# Sprint 1 记录（Walking Skeleton 与需求基线）

> 对应模板 C（二）Sprint 记录　|　文件位置：`docs/defense/D3-agile/sprint-1.md`
> 证据来源：`docs/backlog/sprint-1-planning-纪要.md`、`docs/backlog/sprint-1-backlog.md`、`docs/backlog/product-backlog.md`、`docs/backlog/stories/US-*.feature`、`docs/team/charter-v1.0.md`

## 1. 基本信息（表 7）

| 项 | 内容 |
| --- | --- |
| Sprint 编号 | Sprint 1（Walking Skeleton） |
| 起止日期 | 2026 年 10 月 29 日 至 2026 年 11 月 17 日（第 3–6 周） |
| Sprint 目标（一句话） | 完成需求侧闭环（用户故事地图、Product Backlog、8 份 Given-When-Then、团队章程），并确定「注册→登录→加入课程→提问→回答→采纳→看到声誉」的 Walking Skeleton 验收基线 |
| 计划故事点 / 完成故事点 | 27 / 27（完成率 100%） |

## 2. Sprint 计划会

- 会议日期与时长：**2026-10-28（周三）14:00–15:30，90 分钟**
- 主持人：SM（左焱之 / Flagg32）；参会人：唐志烽（PO）、Flagg32（SM）、柯博（Ke-1226）、江思达（houhai6）、何心怡（hehe309），共 5 人
- 输入材料：产品待办列表（8 故事 / 27 SP）、用户故事地图与 PNG、8 份 `.feature`、团队章程 v1.0
- 会议结论：范围冻结，搜索/@提及/投票/评论/徽章/悬赏/排行榜不纳入 Sprint 1；以规划扑克复核 8 条故事估算合计 27 SP；拆分为 **26 张任务卡（T-001~T-026）** 并现场认领到人。

### 表 8　Sprint 1 待办事项（故事级，任务卡 T-001~T-026 见括注）

| Issue | 用户故事 / 任务 | 估算（故事点） | 负责人（主开发） | 任务卡 |
| --- | --- | ---: | --- | --- |
| [#9](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/9) | US-001 校园身份注册 | 3 | 柯博 | T-001~T-003（QA：江思达） |
| [#10](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/10) | US-002 登录与退出 | 2 | 柯博 | T-004~T-006（QA：江思达） |
| [#11](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/11) | US-003 加入课程 | 2 | 何心怡 | T-007~T-009（QA：柯博） |
| [#12](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/12) | US-004 浏览课程问答 | 5 | 何心怡 | T-010~T-013（QA：柯博） |
| [#13](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/13) | US-007 发布问题 | 5 | 江思达 | T-014~T-017（QA：何心怡） |
| [#14](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/14) | US-009 回答问题 | 5 | 江思达 | T-018~T-020（QA：何心怡） |
| [#15](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/15) | US-012 采纳回答 | 3 | 柯博 | T-021~T-023（QA：江思达） |
| [#16](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/16) | US-015 查看声誉反馈 | 2 | 柯博 | T-024~T-026（QA：江思达） |
| — | **合计** | **27** | — | 26 项 |

> 任务认领分布：柯博 10 项、江思达 9 项、何心怡 7 项；SM 负责看板、站会与障碍移除；PO 负责优先级与验收口径。逐条任务说明与状态回填见 `docs/backlog/sprint-1-backlog.md`（2026-11-05 按仓库证据回填：Done 14、Done(待验证) 9、In Progress 2、To Do 1）。

## 3. 燃尽图

![Sprint 1 燃尽图](burndown/sprint-1.png)

- 横轴为工作日（10-29 至 11-17，共 14 个工作日），理想线按工作日等分 27 点至 0；实际线按已完成交付物的合并时点回填，最终剩余 **0 点**（27/27，100%）。
- 数据表见 `burndown/burndown-data.csv`。
- 口径说明：S1 的 27 点按**需求侧交付物**计分（故事地图、Product Backlog、8 份 Gherkin、26 张任务卡、团队章程）；代码实现于 Sprint 2 承接并合入 main，未在本 Sprint 内计入代码完成度。

## 4. Sprint 评审会与回顾会

### 4.1 Sprint 评审会

- 时间：2026-11-17（Sprint 末）；验收结论：**接受** Sprint 1 需求侧交付物（用户故事地图、Product Backlog 8 故事 / 27 SP、8 份 Given-When-Then、Sprint 1 Backlog 26 卡、Team Charter v1.0）。
- 演示内容：用户故事地图与 MVP 切分线；US-012 采纳回答的 Gherkin 正常/边界/异常场景；README 与团队角色承诺。
- 未完成与处理：**代码侧 8 个故事未在本 Sprint 内落地**，实际由 `ed4d212`（10-28）一并实现后进入 Sprint 2 合入 main；26 张任务卡未按看板流转（全部停留 To Do），作为过程缺口转入 Sprint 2 整改，不改变需求基线的验收结论。

### 4.2 Sprint 回顾会（表 9）

| 做得好 | 待改进 | 行动项（负责人、落实的 Sprint） |
| --- | --- | --- |
| 用用户故事地图 + Walking Skeleton 冻结 MVP 边界，5 个活动贯穿一条可演示链路；8 份 Gherkin 覆盖正常/边界/异常三类场景；INVEST 自评并识别 US-015 对 US-012 的依赖，以领域事件解耦 | ① 任务卡状态未随开发流转，Sprint 末 26 条全部停 To Do（DoD“责任人移入 Done”未执行）；② 需求先行、代码实现滞后，8 个故事的实际实现集中在 Sprint 2 初；③ 缺少书面站会记录，过程证据只覆盖 Planning | ① A-09：SM 按仓库实际结果回填 Sprint 1 的 26 条任务状态（Sprint 2，2026-11-05 完成）；② Sprint 2 起任务状态由责任人每日站会后更新，SM 点检（Sprint 2）；③ 任务拆分坚持「一个任务不超过 1 人 1 天」，交叉 QA 由非主开发执行（Sprint 2 沿用） |

上一 Sprint 行动项：无（首个 Sprint）。本次行动项的落实结果已记入 `docs/backlog/sprint-2-planning-纪要.md`（A-09 等）。

## 5. 出勤（表 10）

| 成员 | 计划会（10-28） | 评审会（11-17） | 回顾会（11-17） | 站会次数 |
| --- | --- | --- | --- | --- |
| 唐志烽（PO） | 出席 | 出席 | 出席 | 无书面记录 |
| 左焱之（SM） | 出席 | 出席 | 出席 | 无书面记录 |
| 柯博（Ke-1226） | 出席 | 出席 | 出席 | 无书面记录 |
| 江思达（houhai6） | 出席 | 出席 | 出席 | 无书面记录 |
| 何心怡（hehe309） | 出席 | 出席 | 出席 | 无书面记录 |

> 计划会出席以 `sprint-1-planning-纪要.md` 参会人名单为准；评审/回顾未单独设签到表，结论并入 Sprint 2 启动通报。站会按章程要求每日 09:00 执行，但 Sprint 1 未留存书面记录（过程证据缺口，见 `README.md` 第五节）。
