# 契约测试（P1-1 / P1-9）：OpenAPI 与实现双向比对

> Lab：Lab 7　|　任务：P1-1（契约测试 ≥1 条 + 纳入 `mvn verify`）、P1-9（openapi.yaml 漂移清零）
> 负责人：江思达（`houhai6`）　|　最近更新：2026-12-09
> 测试类：`backend/co-bootstrap/src/test/java/com/campusoverflow/architecture/OpenApiContractTest.java`
> 契约文件：`campus-overflow-student/frontend/openapi.yaml`

## 一、五分钟看懂结论

| 项 | 现状 | 一处可复算入口 |
| --- | --- | --- |
| 契约测试 | **已接入并通过**：2 个用例（双向比对 + 契约文件可解析），扫描到 36 个端点、契约 36 条，双向差集均为空 | 本文第三节命令 |
| 是否进 `mvn verify` | **已进**：位于 `co-bootstrap` 测试源码，`mvn verify` 的 surefire 阶段自动执行，CI 无需新增步骤 | `mvn -B -ntp -f backend/pom.xml verify` |
| 会不会拦人（负向） | **已验证**：人为删掉 `/v1/tags/popular` 后 `BUILD FAILURE`，报错精确指到该端点 | `logs/contract-test-negative.log` |
| 漂移（P1-9） | **已清零**：补齐 14 个已实现但未声明的操作 + 12 个 schema 定义 | `openapi.yaml` 的 `paths` 与 `components.schemas` |
| 通过取证 | 本地实跑 `BUILD SUCCESS`，耗时 3.7s | `logs/contract-test-green.log` |

## 二、做法与边界

1. **扫实现**：用 Spring 的 `ClassPathScanningCandidateComponentProvider` 扫描 `com.campusoverflow` 下所有 `@RestController`，反射读出类级 `@RequestMapping` 与方法级 `@GetMapping/@PostMapping/@PutMapping/@DeleteMapping/@PatchMapping`，拼成 `METHOD /path` 集合。
2. **扫契约**：用 SnakeYAML 解析 `openapi.yaml` 的 `paths`，得到 `METHOD /path` 集合。
3. **双向断言**：`实现 − 契约` 与 `契约 − 实现（去白名单）` 都必须为空，报错时直接列出差异端点，而不是只报"数量不等"。
4. **路径口径**：契约的 `servers` 是 `/api`，控制器路径自带 `/api` 前缀，比对前统一剥掉，避免"看起来对不上"的假红。
5. **白名单只有一条**：`POST /v1/auth/logout` 由 Spring Security 过滤链处理（ADR-003 服务端会话），没有控制器方法可反射。白名单新增必须在代码注释里写明原因。
6. **边界（不覆盖什么）**：只比对「方法 + 路径」，不比对请求体/响应体字段。字段级一致性由前端 `pnpm gen:api`（`openapi-typescript`）在 TypeScript 编译期兜底；若后续要做字段级契约测试，可在本类上扩 `components.schemas` 比对。

## 三、复算命令（在 `campus-overflow-student/` 下）

```powershell
# 只跑契约测试（约 4 秒）
mvn -B -ntp -f backend/pom.xml -pl co-bootstrap -am test `
  -Dtest=OpenApiContractTest -Dsurefire.failIfNoSpecifiedTests=false

# 全量门禁里跑（契约测试随 surefire 自动执行）
mvn -B -ntp -f backend/pom.xml verify
```

## 四、P1-9 补齐清单

原契约 22 条路径，实跑发现 14 个已实现但未声明的操作：

| 端点 | 说明 |
| --- | --- |
| `GET /v1/admin/users`、`POST /v1/admin/users` | 用户分页（学号脱敏）、创建教职工账号 |
| `POST /v1/admin/users/{userId}/verify`、`PUT /v1/admin/users/{userId}/role` | 校园身份认证、调整角色 |
| `GET /v1/admin/reputation/reconciliation` | 声誉账本对账 |
| `GET /v1/courses`、`POST /v1/courses`、`GET /v1/courses/mine` | 课程列表、新建课程、我参与的课程 |
| `POST /v1/courses/{courseId}/join`、`GET /v1/courses/{courseId}/members`、`PUT /v1/courses/{courseId}/members/{userId}` | 加入课程、成员列表、调整课程角色 |
| `POST /v1/notifications/{id}/read` | 单条通知标记已读 |
| `GET /v1/users/{userId}/reputation/ledger` | 声誉流水（仅本人与管理员，REP-3002） |
| `GET /v1/questions/{questionId}/bounty` | 查询该问题最新悬赏 |

同步新增 schema：`CourseView`、`CourseMemberView`、`UserView`、`UserPage`、`LedgerEntry`、`LedgerEntryPage`、`BountyView`、`ReputationMismatch`、`CreateStaffRequest`、`ChangeRoleRequest`、`CreateCourseRequest`、`AssignRoleRequest`。

## 五、两次实跑记录

| 场景 | 命令 | 结果 | 日志 |
| --- | --- | --- | --- |
| 正向（补齐后） | 第三节第 1 条 | `Tests run: 2, Failures: 0` / `BUILD SUCCESS`（3.774s） | `logs/contract-test-green.log` |
| 负向（删 `/v1/tags/popular`） | 同上，删路径后 | `Expecting empty but was: ["GET /v1/tags/popular"]` / `BUILD FAILURE` | `logs/contract-test-negative.log` |

负向验证后已用备份还原契约文件，`git diff --stat` 只保留 `openapi.yaml | 316 +`（即本次补齐内容），无残留删改。

## 六、与其他门禁的关系

1. **不降阈值、不改断言的替代**：本测试不是替换覆盖率/Checkstyle，而是新增第四道门禁（契约一致性）；三道门禁互不覆盖。
2. **与 `gen:api` 的分工**：`gen:api` 负责把契约变成前端类型（字段级、编译期），本测试负责"端点集合"（路径级、CI 期）。两者一前一后，缺一不可。
3. **后续建议**：若 Sonar 与 CD 补齐后 CI 变成四个 job，本测试无需额外配置；只要 `mvn verify` 还在跑，它就在跑。
