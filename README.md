# CampusOverflow

CampusOverflow 是面向高校课程的校园问答平台。本仓库用于软件工程课程实验，包含后端、前端、领域建模文档以及 Lab 1–Lab 8 的交付物。

> 工程代码位于 `campus-overflow-student/`，团队与实验文档位于根目录 `docs/`。

## 团队

| 角色 | 成员 | GitHub |
| --- | --- | --- |
| PO（产品负责人） | 唐志烽 | [luck970](https://github.com/luck970) |
| SM（Scrum Master） | 左焱之| [Flagg32](https://github.com/Flagg32) |
| Developer | 江思达 | [houhai6](https://github.com/houhai6) |
| Developer | 何欣怡 | [hehe309](https://github.com/hehe309) |
| Developer | 柯博 | [Ke-1226](https://github.com/Ke-1226) |

项目看板：[GitHub Projects #3](https://github.com/users/luck970/projects/3/views/1)

## 实验交付物

### Lab 1：团队组建与协作工具链

- [团队章程 v1.0](docs/team/charter-v1.0.md)
- 成员自我介绍：[唐志烽](docs/team/hello-luck970.md)、[Flagg32](docs/team/hello-flagg32.md)、[江思达](docs/team/hello-jiangsida.md)、[何欣怡](docs/team/hello-hexinyi.md)、[柯博](docs/team/hello-kebo.md)
- 角色承诺书：[江思达](docs/team/role-commitment-jiangsida.md)、[柯博](docs/team/role-commitment-kebo.md)；[PO](docs/team/role-commitment-luck970.md)、[SM](docs/team/role-commitment-flagg32.md)、[何欣怡](docs/team/role-commitment-hexinyi.md)为待本人确认草稿

### Lab 2：需求建模工作坊

- [用户故事地图](docs/backlog/user-story-map.md)（[PNG](docs/backlog/user-story-map.png)）
- [Product Backlog](docs/backlog/product-backlog.md)：8 个 Sprint 1 故事，27 SP
- [Sprint 1 Backlog](docs/backlog/sprint-1-backlog.md)：26 个任务及责任人
- [Sprint 1 Planning 纪要](docs/backlog/sprint-1-planning-纪要.md)
- [Gherkin 验收标准](docs/backlog/stories/)：8 个文件，31 个场景
- [用户访谈记录](docs/backlog/interviews/README.md)：**当前为待填写模板，完成真实访谈前不能作为验收证据**

### Lab 3：领域建模工作坊

- [限界上下文地图](docs/ddd/context-map.md)（[PNG](docs/ddd/context-map.png)）
- [事件风暴](docs/ddd/event-storming.md)（[看板图](docs/ddd/event-storming-board.png)）、[工作坊纪要](docs/ddd/lab3-event-storming-纪要.md)、[主持脚本](docs/ddd/lab3-workshop-主持脚本.md)
- [聚合识别清单](docs/ddd/aggregates.md)、[术语表](docs/ddd/glossary.md)
- 声誉域专项：[聚合识别清单](docs/ddd/声誉域-聚合识别清单.md)、[不变式核对结论](docs/ddd/声誉域-不变式核对结论.md)、[读模型清单](docs/ddd/声誉域-读模型清单.md)
- 架构决策记录：[ADR-002 包结构](docs/adr/ADR-002-package-structure.md)；完整 10 篇见 `campus-overflow-student/docs/adr/`

### Lab 4：技术方案与冒烟验证

- [Lab4 详细操作步骤](docs/lab4/Lab4-详细操作步骤.md)
- [JSON 结构化日志验证记录](docs/lab4/JSON日志验证记录.md)
- [不变式与测试覆盖对照表](docs/lab4/不变式-测试覆盖对照表.md)
- [提交物与验收口径](docs/lab4/提交物与验收口径.md)、可复跑脚本 [`docs/lab4/lab4-verify.ps1`](docs/lab4/lab4-verify.ps1)

### Lab 5：持续集成与端到端验证

- [SM 交付说明与验收口径](docs/lab5/SM交付说明与验收口径.md)
- 证据归档：[`docs/lab5/evidence/`](docs/lab5/evidence/README.md)（CI 全绿截图、pre-commit 拦截演示、端到端录屏）

### Lab 6：Sprint 3 过程护航

- [Lab6 目录说明](docs/lab6/README.md)、[Sprint 3 节奏与看板快照](docs/lab6/sprint-3-plan.md)、[每日站会记录](docs/lab6/standup-log.md)
- [ADR-010 审核结论](docs/lab6/adr-010-review.md)、[SM 任务认领](docs/lab6/claim-flagg32.md)
- Sprint 3 验收与复盘：[验收问答](campus-overflow-student/docs/lab6/acceptance-qa.md)、[缺陷记录](campus-overflow-student/docs/lab6/defects.md)、[Sprint 3 复盘](campus-overflow-student/docs/retro/sprint-3.md)

### Lab 7：测试、代码评审与质量门禁

- 门禁证据：[`docs/lab7/evidence/`](campus-overflow-student/docs/lab7/evidence/)——覆盖率基线（60.4% → **70.7%**，1256/1777 行）、Checkstyle 基线、CI 门禁判定（`ci-gate.md`）、JaCoCo HTML 报告
- 质量门禁：[`config/checkstyle/checkstyle.xml`](campus-overflow-student/config/checkstyle/checkstyle.xml)、覆盖面判定在 CI 的 `后端构建与验证` job 内（JaCoCo rule：整体行 70% + 核心聚合类 90%）
- 评审流程：[团队章程 v1.0](docs/team/charter-v1.0.md) 的「代码评审」一节；已合入 PR 的合并记录见 [`first-pr-merge-records.md`](docs/team/first-pr-merge-records.md)
- 契约：[`frontend/openapi.yaml`](campus-overflow-student/frontend/openapi.yaml)（33 条路径）

### Lab 8：CI/CD、容器化部署与上线

- 部署资产：[`deploy/docker-compose.yml`](campus-overflow-student/deploy/docker-compose.yml)、[`backend.Dockerfile`](campus-overflow-student/deploy/backend.Dockerfile)（三阶段 jlink 裁剪）、[`frontend.Dockerfile`](campus-overflow-student/deploy/frontend.Dockerfile)、[Prometheus 抓取配置](campus-overflow-student/deploy/prometheus.yml)、[`.env.example`](campus-overflow-student/.env.example)
- 流水线：[`.github/workflows/ci.yml`](.github/workflows/ci.yml)——`backend` / `frontend` / `images` / `smoke`（容器冒烟）
- 证据：[`docs/lab8/evidence/`](campus-overflow-student/docs/lab8/evidence/)（镜像体积实测、监控指标与告警配置）
- 一致性约束：`docs/lab7`、`docs/lab8` 的交付物按团队约定放在 `campus-overflow-student/docs/` 下，与代码同目录演进；根 `docs/` 保留 Lab 1–6 的过程与设计文档

## 当前待补

| 项目 | 状态 |
| --- | --- |
| Lab 1 成员 hello 文档 | 5/5 |
| Lab 1 角色承诺书 | 2/5 已签，3 份待本人确认 |
| Lab 2 真实用户访谈 | 0/3，现有文件均为空白模板 |
| Sprint 1 看板任务卡 | 26 张任务清单及 CSV 已准备，需核对是否全部录入 Projects |
| Sprint 1 看板截图 | 待保存为 `docs/backlog/sprint-1-board.png` |
| Project 外部可见性 | 待确认教师和队员可访问 |

## 本地运行

后端：

```powershell
cd campus-overflow-student/backend
mvn -DskipTests install
mvn spring-boot:run -pl co-bootstrap
```

前端：

```powershell
cd campus-overflow-student/frontend
npm install
npm run dev
```

默认地址：前端 `http://localhost:5173`，后端 `http://localhost:8080`，Swagger `http://localhost:8080/swagger-ui.html`。完整后端需要 MySQL 与 Redis。
