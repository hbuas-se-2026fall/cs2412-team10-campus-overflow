# Lab5 端到端冒烟矩阵（主链路 28 / 角色链路 19）

> 口径来源：`缺口整改分工-1209.md` 第六节「主链路 28/28、角色链路 19/19 冒烟通过」。
> 该数字此前在仓库里没有对应清单（已检索 `docs/lab5-t066-e2e-evidence`、`feature/lab5-docs-backfill-ke1226`、`lab5-evidence-guide`、`sprint/lab5-backlog-sync` 四个分支，只有 SM 交付说明与证据 README），本文件把它落成可执行矩阵并给出实测结果。
> 执行人：江思达（`houhai6`）　|　执行日期：2026-12-10　|　基线：`main` = `e90f3a2`

## 一、执行环境与方法

| 项 | 取值 |
| --- | --- |
| 被测进程 | 本机 `java -jar backend/co-bootstrap/target/campus-overflow.jar`（profiles `dev,demo`），端口 8080 |
| 数据库 | 本机 MySQL 8.4，**全新空库** `campus_overflow_smoke`（Flyway 建表 + `DemoDataSeeder` 造数） |
| 会话存储 | 本机 Redis 7（`D:\redis\redis-server.exe`，6379），Spring Session |
| 账号 | `admin01` 管理员 / `T2001` 教师 / `TA3001` 助教 / `2023001` 小明 / `2023002` 小红 / `2023003` 小刚，口令 `Campus2026`；另按用例注册 1 名学生、1 名员工 |
| 驱动脚本 | `docs/sprint1/evidence/smoke-28-19.ps1`（PowerShell 7，逐条真实 HTTP 调用，期望码逐条比对） |
| 原始结果 | `docs/sprint1/evidence/smoke-28-19-result.json`、`smoke-28-19-run.log` |

判定方式：每条用例声明「期望状态码」，取自 `frontend/openapi.yaml` 的响应声明与 `SecurityConfig` 的授权矩阵；实测码与期望码一致记为通过，不做人工通融。

## 二、主链路 28 条（28/28 通过）

覆盖「拿 CSRF → 注册 → 登录 → 问答读写 → 投票评论 → 检索相关 → 标签排行 → 声望 → 通知 → 课程 → 采纳 → 登出」的完整闭环，含跨用户协作（发帖人、回答人、采纳人三者不同）与数据落库校验。

| # | 场景 | 调用 | 期望 | 实测 | 判定 |
| --- | --- | --- | --- | --- | --- || M01 | 获取 CSRF Token | `GET /v1/auth/csrf` | 200 | 200 | 通过 |
| M02 | 新用户注册 | `POST /v1/auth/register` | 201 | 201 | 通过 |
| M03 | 新用户登录 | `POST /v1/auth/login` | 200 | 200 | 通过 |
| M04 | 查询当前登录用户 | `GET /v1/auth/me` | 200 | 200 | 通过 |
| M05 | 问题列表分页 | `GET /v1/questions?page=1&size=10` | 200 | 200 | 通过 |
| M06 | 发帖 | `POST /v1/questions` | 201 | 201 | 通过 |
| M07 | 问题详情 | `GET /v1/questions/4` | 200 | 200 | 通过 |
| M08 | 按课程过滤问题列表 | `GET /v1/questions?courseId=1&page=1&size=5` | 200 | 200 | 通过 |
| M09 | 提交回答 | `POST /v1/questions/4/answers` | 201 | 201 | 通过 |
| M10 | 编辑自己的回答 | `PUT /v1/answers/3` | 204 | 204 | 通过 |
| M11 | 给回答投票 | `PUT /v1/votes` | 200 | 200 | 通过 |
| M12 | 给回答写评论 | `POST /v1/comments` | 201 | 201 | 通过 |
| M13 | 全文检索 | `GET /v1/search/questions?q=%E7%BA%A2%E9%BB%91%E6%A0%91` | 200 | 200 | 通过 |
| M14 | 相关问题推荐 | `GET /v1/questions/1/related` | 200 | 200 | 通过 |
| M15 | 热门标签 | `GET /v1/tags/popular` | 200 | 200 | 通过 |
| M16 | 积分排行榜 | `GET /v1/leaderboard` | 200 | 200 | 通过 |
| M17 | 用户声望 | `GET /v1/users/4/reputation` | 200 | 200 | 通过 |
| M18 | 用户声望流水 | `GET /v1/users/4/reputation/ledger` | 200 | 200 | 通过 |
| M19 | 通知列表 | `GET /v1/notifications` | 200 | 200 | 通过 |
| M20 | 未读通知计数 | `GET /v1/notifications/unread-count` | 200 | 200 | 通过 |
| M21 | 采纳回答 | `PUT /v1/questions/4/accepted-answer` | 204 | 204 | 通过 |
| M22 | 采纳后通知再查询 | `GET /v1/notifications` | 200 | 200 | 通过 |
| M23 | 单条通知标记已读 | `POST /v1/notifications/9/read` | 204 | 204 | 通过 |
| M24 | 全部标记已读 | `POST /v1/notifications/read-all` | 200 | 200 | 通过 |
| M25 | 课程列表 | `GET /v1/courses` | 200 | 200 | 通过 |
| M26 | 我参与的课程 | `GET /v1/courses/mine` | 200 | 200 | 通过 |
| M27 | 加入课程 | `POST /v1/courses/1/join` | 204 | 204 | 通过 |
| M28 | 登出 | `POST /v1/auth/logout` | 204 | 204 | 通过 |
## 三、角色链路 19 条（19/19 通过）

覆盖匿名 / 学生 / 助教 / 教师 / 管理员五种身份：6 条匿名只读放行、4 条匿名写拒绝、4 条非管理员访问管理台拒绝、1 条课程内角色管理拒绝、3 条管理员正向放行、1 条缺 CSRF 头拒绝。

| # | 场景 | 调用 | 期望 | 实测 | 判定 |
| --- | --- | --- | --- | --- | --- || R01 | 匿名可读问题列表 | `GET /v1/questions?page=1&size=5` | 200 | 200 | 通过 |
| R02 | 匿名可读热门标签 | `GET /v1/tags/popular` | 200 | 200 | 通过 |
| R03 | 匿名可读排行榜 | `GET /v1/leaderboard` | 200 | 200 | 通过 |
| R04 | 匿名可读用户声望 | `GET /v1/users/4/reputation` | 200 | 200 | 通过 |
| R05 | 匿名可读课程列表 | `GET /v1/courses` | 200 | 200 | 通过 |
| R06 | 匿名可读课程成员 | `GET /v1/courses/1/members` | 200 | 200 | 通过 |
| R07 | 匿名发帖被拒 | `POST /v1/questions` | 401 | 401 | 通过 |
| R08 | 匿名投票被拒 | `PUT /v1/votes` | 401 | 401 | 通过 |
| R09 | 匿名评论被拒 | `POST /v1/comments` | 401 | 401 | 通过 |
| R10 | 匿名读通知被拒 | `GET /v1/notifications` | 401 | 401 | 通过 |
| R11 | 学生读管理台被拒 | `GET /v1/admin/users` | 403 | 403 | 通过 |
| R12 | 学生建员工被拒 | `POST /v1/admin/users` | 403 | 403 | 通过 |
| R13 | 教师读管理台被拒 | `GET /v1/admin/users` | 403 | 403 | 通过 |
| R14 | 助教读管理台被拒 | `GET /v1/admin/users` | 403 | 403 | 通过 |
| R15 | 学生改课程成员角色被拒 | `PUT /v1/courses/1/members/5` | 403 | 403 | 通过 |
| R16 | 管理员读管理台 | `GET /v1/admin/users` | 200 | 200 | 通过 |
| R17 | 管理员建员工 | `POST /v1/admin/users` | 201 | 201 | 通过 |
| R18 | 管理员改角色 | `PUT /v1/admin/users/8/role` | 204 | 204 | 通过 |
| R19 | 缺 CSRF 头的写请求被拒 | `POST /v1/questions` | 403 | 403 | 通过 |
## 四、附加负向 2 条（2/2 通过，不计入 19）

| # | 场景 | 调用 | 期望 | 实测 | 判定 |
| --- | --- | --- | --- | --- | --- |
| N01 | 重复学号注册冲突 | `POST /v1/auth/register` | 409 | 409 | 通过 |
| N02 | 错误密码登录失败 | `POST /v1/auth/login` | 401 | 401 | 通过 |

## 五、结论与已知陷阱

1. **主链路 28/28、角色链路 19/19 全部按期望码通过**，另附加 2 条负向（重复学号 409、错误口令 401）也通过；无一条依赖人工跳过。
2. 匿名写请求的真实拦截面是「先 CSRF 403、补上令牌后 401」：脚本里匿名客户端持有合法 CSRF 令牌，因此拿到的是 401；完全裸请求（无 Cookie 无令牌）实测为 403 `AUTH-403-CSRF`。
3. **踩坑记录（会误导后来人）**：PowerShell 7 的 `Invoke-WebRequest -WebSession` 会把上一次 `-Headers` 持久化进会话，导致「故意不带 CSRF 头」的用例被上一次的头污染，先测出 201 的假绿；脚本已在每次请求前 `Session.Headers.Clear()`。用 `curl.exe` 独立复核为 403，证明是客户端假象而非后端缺陷。
4. **另一个真缺陷（未修，属他人模块）**：`DemoDataSeeder` 只用显示名「系统管理员」判重，在**已有部分数据**的库上重启会重新造数并撞「该学号/工号已注册」，导致 `ApplicationContext` 启动失败；CI 冒烟那次 `Deadlock found when trying to get lock` 也是同一段代码在并发插入 `outbox_event`。本矩阵在全新库上执行，不受影响。

## 六、复算命令

```powershell
# 1) 全新库（避免上面第 4 条的判重缺陷）
mysql -uroot -p -e "DROP DATABASE IF EXISTS campus_overflow_smoke; CREATE DATABASE campus_overflow_smoke CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"

# 2) 起后端（窗口 A）
$env:DB_HOST='127.0.0.1'; $env:DB_PORT='3306'; $env:DB_NAME='campus_overflow_smoke'
$env:DB_USER='root'; $env:DB_PASSWORD='<本机 root 口令>'
$env:REDIS_HOST='127.0.0.1'; $env:SPRING_PROFILES_ACTIVE='dev,demo'
java -jar backend/co-bootstrap/target/campus-overflow.jar

# 3) 跑矩阵（窗口 B），期望输出 28/28、19/19、2/2
pwsh -NoProfile -File docs/sprint1/evidence/smoke-28-19.ps1
```
