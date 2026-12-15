# D3 敏捷过程证据包（模板 C）

> 团队：第 10 组 Overflow Crew　|　仓库：`hbuas-se-2026fall/cs2412-team10-campus-overflow`　|　基线：`main` / `v1.0-final`（`3236df2`，2026-12-15）
> 本目录按《CampusOverflow 团队项目答辩资料模板》模板 C 整理，文件命名遵循 `docs/defense/D3-agile/` 约定。

## 一、目录结构

```
docs/defense/D3-agile/
├─ README.md            本文件：阅读顺序、口径与缺口说明
├─ product-backlog.md   产品待办列表（C1，表 6）：US-001~US-019（含补估标注）
├─ sprint-1.md          Sprint 1 记录（C2）：Walking Skeleton 与需求基线
├─ sprint-2.md          Sprint 2 记录（C2）：后端骨架、Lab 4/5
├─ sprint-3.md          Sprint 3 记录（C2）：搜索/通知/验收与 Lab 6
├─ sprint-4.md          Sprint 4 记录（C2）：质量门禁、CD 与交付收口
├─ standup-log.md       站会记录（C3，表 11，转录自 docs/lab6/standup-log.md）
└─ burndown/
   ├─ sprint-1.png ~ sprint-4.png   各 Sprint 燃尽图（含理想线，横轴工作日）
   ├─ burndown-data.csv             逐日数据（ideal_remaining / actual_remaining）
   └─ README.md                     燃尽图口径与回填说明
```

## 二、模板 C 对照

| 模板要求 | 对应文件 | 说明 |
| --- | --- | --- |
| （一）产品待办列表 C1：ID、用户故事、Given-When-Then、MoSCoW、故事点、Sprint、状态、负责人、Issue | `product-backlog.md` | 12 条故事：Sprint 1 的 8 条（27 点）+ Sprint 3 补齐验收的 US-016~US-019（13 点，标注「补估」） |
| （二）Sprint 记录 C2：基本信息、计划会（表 8）、燃尽图、评审会与回顾会（表 9）、出勤（表 10） | `sprint-1.md` ~ `sprint-4.md` | 每份含 5 节；评审/回顾结论尽量引用已有纪要或 PR/测试证据 |
| （三）站会记录 C3（表 11，每周 ≥3 次） | `standup-log.md` | 仅转录仓库已有 4 次书面记录（均为 Sprint 3），未代填；缺口见第五节 |

## 三、四轮 Sprint 一览

| Sprint | 起止日期 | 目标摘要 | 计划 / 完成（完成率） | 燃尽图终点 |
| --- | --- | --- | --- | --- |
| Sprint 1 | 10-29 ~ 11-17 | 需求基线：故事地图、Product Backlog、8 份 Gherkin、章程；确定 Walking Skeleton | 27 / 27（100%） | 剩余 0 |
| Sprint 2 | 11-18 ~ 12-07 | 后端多模块可构建/启动/打穿，交付 Lab 4 提交物与 Lab 5 前端骨架 | 30 / 24（80%） | 剩余 6（结转 S3） |
| Sprint 3 | 11-19 ~ 12-09 | 搜索/推荐/通知/验收贯通，声誉链路验收，FlowIT 转绿；交付 Lab 6 | 26 / 24（92%） | 剩余 2（T-059 缺口） |
| Sprint 4 | 12-09 ~ 12-16 | 质量门禁、九阶段 CI、CD/监控、测试与交付收口，打 `v1.0-final` | 22 / 22（100%） | 剩余 0 |
| **合计** | — | — | **105 / 97（92.4%）** | — |

> 说明：Sprint 2 与 Sprint 3 在课程安排上部分交织（Lab 5 前端任务与 Lab 6 搜索/通知任务并行），日期以各 Sprint Backlog/Planning 纪要的起止记录为准。

## 四、主要证据来源（可复核）

- 需求与 Backlog：`docs/backlog/product-backlog.md`、`docs/backlog/user-story-map.md`、`docs/backlog/stories/US-*.feature`、`docs/backlog/sprint-1-planning-纪要.md`、`sprint-1-backlog.md`、`sprint-2-planning-纪要.md`、`sprint-2-backlog.md`
- Sprint 3 过程：`docs/lab6/sprint-3-plan.md`、`docs/lab6/standup-log.md`、`docs/lab6/claim-flagg32.md`、`campus-overflow-student/docs/lab6/acceptance-qa.md`、`campus-overflow-student/docs/retro/sprint-3.md`
- Sprint 4 与收口：`campus-overflow-student/docs/lab7/evidence/README.md`、`docs/lab8/evidence/README.md`、`campus-overflow-student/docs/lab8/evidence/monitoring-alerts-ke1226.md`、`docs/defense/D4-测试报告.pdf`、`D5-Git协作报告.md`、`D6-演示脚本.md`
- GitHub 平台记录：Issues #9–#16（US-001~US-015）与 #57–#82（T-001~T-026）、PR #23/#31/#34/#37/#40/#41/#46/#79/#86/#102–#108、CI 运行记录

## 五、已知缺口与口径说明（如实记录，未编造）

1. **站会记录不足**：模板要求每周 ≥3 次，仓库仅有 4 次书面记录（均为 Sprint 3），且多为单人书面回报；Sprint 1、2、4 无书面站会记录。见 `standup-log.md` 第三节。
2. **燃尽图实际线为回填近似**：仓库未保存逐日「剩余故事点」原始快照；理想线按工作日等分，实际线按任务完成/PR 合并时点与 Sprint 回顾口径回填，终点与前文完成点数一致。数据可供复算（`burndown/burndown-data.csv`），但**不是看板逐日导出**。
3. **GitHub Issues 未关闭**：US-001~US-015 与 T-001~T-026 的 Issue 当前仍为 open；实际完成以代码合入与测试证据为准（`sprint-1.md` 已说明）。
4. **US-016~US-019 未建 GitHub Issue、无 `.feature` 入库**：以 `acceptance-qa.md` 的 43 条验收用例与 PR #34 落地；故事点为 T-059 补估，已在 `product-backlog.md` 标注。
5. **Sprint 1 交付为需求侧**：27 点计的是需求交付物；8 个故事的代码实现于 Sprint 2 合入 main，Sprint 1 的 26 张任务卡在 2026-11-05 才按实际回填状态 — 这一过程缺口已在 Sprint 1/2 回顾中登记。
6. **Sprint 4 遗留**：SonarQube 首扫未完成、阶段 8/9 因 Secrets 未配 skipped、镜像 117 MB 超 110 MB 目标 7 MB、D6 备用录屏与其余 4 人 D8 未完成；均已在 `sprint-4.md` 评审结论中列明，未夸大为已完成。

## 六、维护与生成

- 燃尽图由 `burndown/burndown-data.csv` 对应数据绘制（深蓝 `#1F3864` / 橙色 `#E86C2B`，与答辩 PPT 视觉一致）；更新数据后需同步重绘 4 张 PNG 与本 README 第三节。
- 本目录为 D3 交付物，随 PR 合入 `main` 后位于 `docs/defense/D3-agile/`。
