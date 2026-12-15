# CampusOverflow 产品待办列表（D3 · C1）

> 对应模板 C（一）产品待办列表　|　团队：第 10 组 Overflow Crew　|　产品负责人：唐志烽（PO）
> 数据来源：`docs/backlog/product-backlog.md`、`docs/backlog/stories/US-*.feature`、`campus-overflow-student/docs/lab6/acceptance-qa.md`、GitHub Issues（#9–#16）与仓库 `v1.0-final` 代码
> 口径说明：本表按「用户故事」粒度整理；故事点在 Sprint 1 Planning 复核，Sprint 3 补齐的 US-016~US-019 为 T-059 梳理时**补估**并在表中标注。原 Sprint 1 Backlog 的 26 张任务卡（T-001~T-026）见 `sprint-1.md`，Sprint 2~4 的任务见各自记录。

## 一、产品待办列表（表 6）

| ID | 用户故事 | 验收标准（Given-When-Then） | 优先级 | 故事点 | Sprint | 状态 | 负责人 | Issue |
| --- | --- | --- | --- | ---: | --- | --- | --- | --- |
| US-001 | 作为校内学生，我想用校园身份注册账号，以便以真实身份进入社区 | Given 我是未注册访客；When 填写合法学号、姓名、密码并提交；Then 创建账号、提示注册成功并自动登录进入首页；学号已存在时提示重复注册 | Must | 3 | S1 | 完成 | 柯博 | [#9](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/9) |
| US-002 | 作为已注册用户，我想用学号/工号登录并安全退出，以便继续使用个人数据 | Given 我已注册且未登录；When 输入正确学号与密码；Then 建立会话并跳转课程首页，刷新后会话保持；错误密码提示失败，退出后访问受限页被拦截 | Must | 2 | S1 | 完成 | 柯博 | [#10](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/10) |
| US-003 | 作为学生，我想加入指定课程，以便看到该课程的问答 | Given 我已登录且课程存在；When 在课程列表选择课程并加入；Then 加入成功并可见该课程问答；重复加入提示已加入，未知课程报错 | Must | 2 | S1 | 完成 | 何心怡 | [#11](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/11) |
| US-004 | 作为学生，我想按课程浏览问题列表并打开详情，以便快速判断相关性 | Given 我已加入课程且课程下有问题；When 进入课程问答页；Then 列表显示标题、标签与回答数并支持分页；点开可看详情，已删除问题不可访问 | Must | 5 | S1 | 完成 | 何心怡 | [#12](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/12) |
| US-007 | 作为学生，我想发布带标题、Markdown 正文和标签的问题，以便清楚描述问题 | Given 我已登录并加入课程；When 填写合法标题、Markdown 正文与 1–5 个标签并提交；Then 创建问题、跳转详情并出现在列表首位；标题/标签/正文越界时返回明确错误 | Must | 5 | S1 | 完成 | 江思达 | [#13](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/13) |
| US-009 | 作为学生，我想回答课程中未关闭的问题，以便帮助他人并贡献知识 | Given 我已登录且问题处于开放状态；When 填写符合长度规则的回答正文并提交；Then 创建回答并显示在详情页回答列表；已删除问题禁止回答 | Must | 5 | S1 | 完成 | 江思达 | [#14](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/14) |
| US-012 | 作为提问者，我想采纳一个回答且只能采纳一次，以便明确问题已解决 | Given 我是提问者且问题下存在未采纳回答；When 点击某回答的「采纳」并确认；Then 该回答出现「已采纳」标记并高亮（不置顶），问题状态为已解决，回答者声誉 +15；重复采纳 409，非提问者/非课程管理者 403 | Must | 3 | S1 | 完成 | 柯博 | [#15](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/15) |
| US-015 | 作为用户，我想查看自己的声誉和贡献反馈，以便知道回答是否有价值 | Given 我已登录；When 打开个人声誉视图；Then 看到当前声誉总分与贡献概览；回答被采纳后再次查看余额已更新；他人不可见我的积分明细 | Must | 2 | S1 | 完成 | 柯博 | [#16](https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/issues/16) |
| US-016 | 作为用户，我想对问题与回答投票（赞同/反对/撤销），以便表达内容价值 | Given 我已登录且目标存在；When 投赞同/反对/改投/撤销；Then 分值按新旧差值变化（+1/-1/-2/回原值），重复投相同票不变，自投被拒，投票值只接受 -1/0/1 | Must | 3（补估） | S3 | 完成 | 江思达 / 柯博（验收） | 未建 Issue |
| US-017 | 作为用户，我想对问题与回答发表评论并回复一层，以便补充讨论 | Given 我已登录且目标未删除；When 提交 1–1000 字符的评论或回复；Then 评论落库并归属正确问题；支持一层回复，二级回复/父目标不一致/空内容/超长/已删内容均被拒 | Must | 3（补估） | S3 | 完成 | 江思达 / 柯博（验收） | 未建 Issue |
| US-018 | 作为提问者，我想为问题添加 1–5 个标签，以便按主题归类与检索 | Given 我在发布/编辑问题；When 提交标签集合；Then 1–5 个、去重、统一小写并去 `#`、长度 ≤30、允许中文与 `c++`/`.net` 等符号；编辑/删除问题后标签使用计数正确增减 | Must | 2（补估） | S3 | 完成 | 江思达 / 柯博（验收） | 未建 Issue |
| US-019 | 作为课程参与者，我希望采纳、教师认证与删除遵循统一权限矩阵，以便内容治理可预期 | Given 不同角色（提问者/其他学生/教师助教/课程管理者）对同一回答执行采纳、认证或删除；Then 仅矩阵允许的组合成功（提问者可采纳、教师/助教可认证、管理者可代采纳或删除已采纳回答、作者不能删除被采纳回答），越权 403；采纳/认证留审计并触发缓存失效与事件 | Must | 5（补估） | S3 | 完成 | 柯博 / 江思达（验收） | 未建 Issue |

**故事点合计**：Sprint 1 八条共 **27 点**（3+2+2+5+5+5+3+2，与 Sprint 1 Planning 一致）；Sprint 3 补入四条共 **13 点（补估）**。Sprint 2~4 的迭代容量还包含工程、测试、文档交付物（见对应 `sprint-N.md`），因此不把全部 105 点折算为用户故事点。

## 二、优先级与排序依据（MoSCoW）

| 优先级 | 条目 | 说明 |
| --- | --- | --- |
| Must | US-001、US-002、US-003、US-004、US-007、US-009、US-012、US-015 | Sprint 1 Walking Skeleton：注册→登录→加入课程→浏览→提问→回答→采纳→看到声誉，贯穿用户故事地图 5 个活动 |
| Must | US-016、US-017、US-018、US-019 | Sprint 3 补齐验收：投票/评论/标签/权限矩阵属核心问答互动的既有能力，按「有代码无需求」缺口清偿，纳入 MoSCoW Must |
| Won't（本版不做） | 评论楼中楼、标签同义合并、推荐算法个性化 | 列入后续候选，不进入 v1.0-final 承诺 |

## 三、后续候选（未进入 v1.0-final 承诺，仅登记）

| 候选项 | 规划去向 | 最终状态（2026-12-15 核对） |
| --- | --- | --- |
| 关键词搜索与相关问题推荐 | Sprint 3 | 已完成：`SearchIndexProjector`、`SearchController`、`RelatedQuestionPolicy`（PR #23），前端搜索框 PR #108 |
| @提及与通知中心 | Sprint 3 | 已完成：`MentionParser`、`NotificationProjector`、`NotificationService`，三类通知（被采纳/被评论/@） |
| 徽章、悬赏、排行榜 | Sprint 3 | 已完成：`rep_badge`、`rep_bounty` 状态机、排行榜页面与初始化数据 |
| 教师管理视角（课程管理、内容加精） | Sprint 3+ | 部分完成：管理员/课程管理者「下架回答」入口 PR #108；课程管理与加精未纳入本版 |
| 用户故事 US-016~US-019 的 `.feature` 入库（T-059） | Sprint 3 | 未入库：以 `campus-overflow-student/docs/lab6/acceptance-qa.md` 的 43 条验收用例替代，缺口已在 Sprint 3 Retro 登记 |

## 四、Issue 与看板核对说明

- GitHub Issues **#9–#16** 对应 US-001/002/003/004/007/009/012/015，标签含 `story`、`Sprint1`、`P0`，当前均为 **open**（未逐条关闭）；Issue 中负责人字段为登记人，主开发以 Sprint 1 Backlog 分工表为准（见上表「负责人」列）。
- 任务卡 Issue **#57–#82** 对应 T-001~T-026，同样处于 open 状态；实际完成情况以代码合入与测试为准，已由 SM 在 2026-11-05 按仓库证据回填（见 `docs/backlog/sprint-1-backlog.md`，26 条中 Done 14、Done(待验证) 9、In Progress 2、To Do 1，未完成项移交 Sprint 3）。
- US-016~US-019 在 Sprint 3 以验收测试（PR #34，43 例）与验收对照表落地，**未新建 GitHub Issue**，本表如实标注「未建 Issue」。
- 产品待办列表与 Sprint 任务的对应关系：`sprint-1.md`~`sprint-4.md` 第 2 节「Sprint 计划会」的表 8 给出每轮任务与责任人。
