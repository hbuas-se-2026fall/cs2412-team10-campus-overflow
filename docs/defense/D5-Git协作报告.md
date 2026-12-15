# D5 Git / GitHub 协作报告

> 对应模板 E　|　团队编号：【10】　|　统计时点：2026-12-15 15:00（`main` = `3236df2`，定版标签 `v1.0-final`）

## 一、仓库基本信息（表 18）

| 项      | 内容                                                                 |
| ------ | ------------------------------------------------------------------ |
| 仓库地址   | https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow |
| 仓库类型   | 组织私有仓库（`hbuas-se-2026fall` 组织）                                     |
| 默认分支   | `main`                                                             |
| 创建时间   | 2026-10-27                                                         |
| 统计时点   | 2026-12-15 15:00，`main` = `3236df2`                                |
| 定版标签   | `v1.0-final` → `3236df2`（2026-12-15 重新打标，含 PR #104–#108 全部交付内容）    |
| 演示标签   | `sprint-3-demo` → `3236df2`（Lab6 增量演示基线）                           |
| 提交总数   | 260（其中合并提交 95，非合并提交 165）                                           |
| 已合并 PR | 69（关闭未合并 5）                                                        |
| 分支总数   | 80 个远端分支（`main` + 79 个功能分支）                                        |
| 成员数    | 5                                                                  |

## 二、分支策略

采用 **GitHub Flow**：`main` 为唯一长期分支，所有改动走短生命周期功能分支，合并后删除。

| 约定     | 内容                                                                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 长期分支   | `main`（受保护：合并前需 CI 全绿 + 1 个 APPROVED，禁止直推）                                                                                                             |
| 功能分支命名 | `feat/<主题>`、`feature/<labN-主题>`、`fix/<缺陷>`、`test/<主题>`、`docs/<主题>`、`chore/<主题>`                                                                        |
| 实际示例   | `feat/flow-it-testcontainers`（#103）、`fix/compose-name-collision`（#104）、`test/frontend-vitest`（#105）、`test/frontend-rl`（#106）、`test/frontend-e2e`（#107）、`feat/search-and-answer-takedown`（#108） |
| 生命周期   | 按任务建分支，合并后由 GitHub 自动删除（历史遗留分支 79 个未清，见 §八 改进项）                                                                                                        |
| 合并方式   | Squash and merge 为主，保持 `main` 线性、一个 PR 一个提交                                                                                                            |

分支保护的实际效果可核对：本 Sprint 的 7 个交付 PR（#102–#108）全部经由 PR 页面合并，均有评审记录与 CI 结论。`main` 上存在 10 个 first-parent 非合并提交，逐条核对后其提交信息均带 `(#N)` 编号（如 `docs(lab8): 订正证据口径错误与断言条数 (#94)`），属 **Rebase and merge** 的产物，不是绕过 PR 的直推。

## 三、提交规范

采用 **Conventional Commits**：`<type>(<scope>): <说明> (#Issue)`。

| type       | 用途       | 真实示例（本仓库提交）                                               |
| ---------- | -------- | --------------------------------------------------------- |
| `feat`     | 新功能      | `feat(flow-it): FlowIT 改用 Testcontainers 拉起 MySQL (#103)` |
| `fix`      | 缺陷修复     | `fix(env): .env.example 换成可直接启动的密钥，订正 32 字节要求与生产库变量`      |
| `test`     | 测试补充     | `test(e2e): 引入 Playwright 端到端冒烟，补上 Lab 7「至少 1 条」的缺口`      |
| `docs`     | 文档       | `docs(lab7): 补记 run #90 复跑取证，证据索引与 CI 记录对齐`               |
| `chore`    | 构建/工具    | `chore(ci): 把工作流挪到仓库根并适配嵌套脚手架路径`                          |
| `refactor` | 重构（不改行为） | `refactor(qa): QuestionJpaRepository 统一为 LF 行尾`           |
| `revert`   | 回滚       | `revert(lab8): 回滚 #92 未经评审的合并（f5288f2）`                   |

提交正文要求写「为什么」而非「改了什么」——以 #107 为例，正文解释了「组件单测与后端集成之间靠 mock 缝合，CSRF 双提交、Spring Session、nginx 反代、`@Valid` 四道关卡没有任何测试穿过」，而这类断层曾直接导致「镜像构建成功、服务一跑就死」。

## 四、成员贡献统计（表 19）

统计口径：`git shortlog -sne --no-merges main` 的提交数（已合并同一成员的多邮箱别名）+ 已合并 PR 数。

| 成员     | GitHub 用户名 | Scrum 角色 | 非合并提交   | 已合并 PR | 主要承担                            |
| ------ | ---------- | -------- | ------- | ------ | ------------------------------- |
| 唐志烽    | `luck970`  | PO       | 37      | 22     | 后端编排与启动装配、compose 统一、CI 九阶段、e2e |
| 左焱之    | `Flagg32`  | SM       | 50      | 12     | 敏捷过程文档、质量门禁与证据归档、评审把关           |
| 柯博     | `Ke-1226`  | Dev      | 42      | 18     | 声誉/通知域、搜索、监控告警、覆盖率补测            |
| 江思达    | `houhai6`  | Dev / QA | 21      | 9      | 契约测试、集成测试改造、回归验收                |
| 何心怡    | `hehe309`  | Dev / QA | 15      | 8      | Lab8 CD 流水线、生产编排、运维手册           |
| **合计** | —          | —        | **165** | **69** | —                               |

> 提交数受格式化、文档批量和自动生成文件影响，仅作参考；分工以「主要承担」与 PR 记录为准。评审覆盖情况见 §六。

## 五、统计命令（可复算）

以下命令均在本仓库 `main` 上实际执行，输出即上文数字来源：

```bash
# 每人提交数（不含合并提交，已合并多邮箱别名）
git shortlog -sne --no-merges main

# 已合并 PR 按作者统计
gh pr list --state merged --limit 500 \
  --json author --jq '.[].author.login' | sort | uniq -c

# 每人提交的 Review 次数
gh pr list --state merged --limit 500 --json number --jq '.[].number' \
  | xargs -I % gh api repos/{owner}/{repo}/pulls/%/reviews \
  --jq '.[].user.login' | sort | uniq -c

# 按日期统计提交分布
git log --no-merges --date=short --pretty=format:'%ad' main | sort | uniq -c
```

本次统计的原始输出（2026-12-15 15:00，多邮箱别名已合并）：

```
     50 Flagg32        42 Ke-1226        37 唐志烽
     21 houhai6        15 2024117204何心怡
全部提交 260，非合并 165
已合并 PR：luck970 22、Ke-1226 18、Flagg32 12、houhai6 9、hehe309 8
```

## 六、Code Review 示例（表 20）

**现状说明**：此前 69 个已合并 PR 的评审记录全部为 `hehe309` 的单方 `APPROVED`，没有行内（inline）评审意见，也没有 `REQUEST_CHANGES`；仅 PR #97 有 1 条作者补充说明评论（1821 字）。本 PR（#109）合入前改为由非作者逐条留行内评审意见（区分「阻塞/建议」），作者按意见修改后由评审人 `APPROVED`，形成下表的可举证记录：

| #   | PR   | 评审人  | 提出的问题           | 作者如何修改 | 链接   |
| --- | ---- | ---- | --------------- | ------ | ---- |
| 1   | #109 | 非作者评审人（见 PR 评审记录） | 【阻塞】D4 封面定版标签仍写 `409b117`，与重打后的 `3236df2` 及 PDF 不一致 | 封面改为 `3236df2`，首页统计时间补注 2026-12-15 更新说明，并用 Word 重新导出 PDF | [PR #109](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/pull/109) |
| 2   | #109 | 同上 | 【阻塞】D5 第六节保留占位符与「建议今晚就做」的工作安排口吻 | 本节回填表 20 并改为对交付物的陈述，删除占位符字样 | 同上 |

后续做法：文档类 PR 沿用同一方式——非作者留行内意见、作者按意见修改并在 PR 回复对应 commit、评审人 `APPROVED`，评审记录导出 PDF 归档（Lab7 要求 ≥4 份评审 PDF）。

## 七、提交时间分布

按周（ISO 周，非合并提交 / 该周合并 PR 数）：

| 周        | 提交数 | 合并 PR | 该周主要产出                      |
| -------- | --- | ----- | --------------------------- |
| 2026-W43 | 6   | 0     | 仓库初始化与脚手架落地（尚未走 PR 流程）      |
| 2026-W44 | 16  | 0     | 团队组建、Lab1/Lab2 材料           |
| 2026-W45 | 17  | 5     | 首个 PR 周期启动（#1–#5，文档与 CI 搬迁） |
| 2026-W46 | 14  | 8     | 领域建模与后端骨架                   |
| 2026-W47 | 13  | 5     | 前端骨架                        |
| 2026-W48 | 15  | 9     | 质量门禁（七阶段 CI、覆盖率口径）          |
| 2026-W49 | 23  | 10    | 编排与 CD（compose 统一、镜像、部署脚本）  |
| 2026-W50 | 50  | 25    | 交付收口：缺陷修复、前端测试、e2e、证据补齐     |
| 2026-W51 | 11  | 7     | 答辩材料、搜索与下架界面补齐（#108）       |

按小时：

```
08 时 46 次   09 时 45 次   19 时 11 次   10 时 10 次
其余时段合计 53 次
```

**结论（含风险说明）**：提交贯穿 W43–W51 九个自然周，W45 起全部改动转入 PR 流程（W45–W51 共 69 个 PR），不存在「期末一次性导入」形态。但有两处需要如实说明：

1. **W50 一周 50 次提交、25 个 PR，占全量 30%**——集中在交付收口期，说明前期把「测试补齐」压到了后期（该周补上了前端 39 条测试与 2 条 e2e）；
2. **08–09 两个小时的提交占 55%**（91/165），周中分布均衡、周末极少，与团队「工作日集中集成、周末不合并」的约定一致。

## 八、协作问题复盘

### 案例：compose 容器名冲突导致全队无法启动（P0）

**现象**：多名成员同时执行 `docker compose up` 时，报 `Conflict. The container name "/co-mysql" is already in use by container "..."`。先启动的人正常，后启动的人全部失败；`latest-main` 目录还会向上找到父级的旧编排（只有 mysql + redis、库名 `campusoverflow`），连栈都起不全。

**分析过程**：

1. 对比 `docker ps -a`：冲突容器属于另一个工作树（verify-clone 的 `v1.0-final` 环境），说明不是「残留容器」而是「命名空间被占用」；
2. 定位到编排文件里所有服务都写了 `container_name: co-mysql` 等固定名——Docker 的容器名是**全局唯一**的，与项目名、目录都无关；
3. 进一步发现 `name:` 字段缺失，项目名由目录名派生，导致同一个仓库的不同检出被当成不同项目，卷与网络随之分裂；
4. 库名/账号也存在漂移：根编排用 `campusoverflow`/`co_user`，`deploy/` 用 `campus_overflow`/`campus`，`MYSQL_DATABASE` 与 `DB_NAME` 两处各写一遍。

**解决（PR #104，2 个提交）**：

- 删除所有 dev 编排的 `container_name`，容器名统一由项目名派生（`campus-overflow-mysql-1`）；
- 显式声明项目名（根 `campus-overflow-deps`、`campus-overflow-student/deploy` → `campus-overflow`），并把 `backend/docker-compose.yml` 改为 `include` 根文件，全仓只留一条编排入口；
- 库名账号统一为 `campus_overflow` / `campus`，`MYSQL_DATABASE` 与 `DB_NAME` 共用 `${DB_NAME}`；
- 顺带把 MySQL 固定到 `8.0.39` 并补 `utf8mb4_0900_ai_ci`、`ngram_token_size=2`、UTC 时区。

**验证**：4 容器 healthy、首页 200、登录 200；与根 deps 入口（`DB_PORT=3308`）可并存；四套编排 `docker compose config -q` 全部通过。

**预防措施**：

1. 任何编排改动先在干净目录跑 `docker compose config -q` + 冷启动一次，再提 PR；
2. 编排里禁止出现 `container_name`，项目名必须显式；
3. 新增成员按 `.env.example` 直接起栈，不再靠「变量默认值」猜；
4. 该案例已写入 `ops/runbook.md` 的常见故障表，作为交接材料。
