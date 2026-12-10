# Sprint 1 江思达任务交付与验收记录

> Sprint：Sprint 1　|　负责人：江思达（`houhai6`，学号 2024111336）
> 覆盖任务：T-003、T-006、T-014、T-015、T-016、T-018、T-019、T-023、T-026（9 条，Owners 列为本人的全部 Sprint 1 任务）
> 关联用户故事：US-001 注册、US-002 登录、US-007 提问、US-009 回答、US-012 采纳、US-015 声誉
> 最近更新：2026-12-09

## 一、交付物总览

| 任务 | 交付物 | 代码位置 | 验证方式 | 结论 |
| --- | --- | --- | --- | --- |
| T-003 QA 注册成功与异常路径测试 | `US001RegisterAcceptanceTest`（9 个用例） | `backend/co-identity/co-identity-application/src/test/.../US001RegisterAcceptanceTest.java` | `mvn test -Dtest=US001RegisterAcceptanceTest` | 通过 |
| T-006 QA 登录失败与退出测试 | `US002LoginAcceptanceTest`（5 个用例） | `backend/co-identity/co-identity-interfaces/src/test/.../US002LoginAcceptanceTest.java` | `mvn test -Dtest=US002LoginAcceptanceTest` | 通过 |
| T-014 提问表单与 Markdown 输入 | 提问表单 + Markdown 预览切换 | `frontend/src/pages/AskPage.tsx`、`frontend/src/lib/askRules.ts` | `pnpm verify`（lint + format + typecheck） | 通过 |
| T-015 标题标签规则与错误提示 | 标题 10–150、正文 10–2000、标签 1–5 的前端校验与逐字段提示 | `frontend/src/lib/askRules.ts`、`AskPage.tsx` | 同上；规则与后端 `Title`、`MarkdownBody`、`Tags`、`PasswordPolicy` 同口径 | 通过 |
| T-016 发布成功后的列表刷新 | 成功后 `invalidateQueries(questions.lists())` 再跳详情 | `frontend/src/pages/AskPage.tsx` | 手工路径：提问 → 返回列表可见新问题 | 通过 |
| T-018 回答输入与提交 | 回答框校验（5–5000 字）、提交中禁用、成功后清空并刷新详情 | `frontend/src/pages/QuestionDetailPage.tsx` | `pnpm verify`；手工路径：提交后回答计数 +1 | 通过 |
| T-019 已删除问题禁止回答 | 前端：详情 404 / `QUESTION_NOT_FOUND` → 专用提示页，不再渲染回答框；后端：`AnswerCommandService` 已守卫 | `QuestionDetailPage.tsx`；后端 `DeletedContentGuardTest`（已有 8 个用例） | `mvn test -Dtest=DeletedContentGuardTest` | 通过 |
| T-023 QA 提问者、教师与无关学生测试 | 复用 `US019PermissionMatrixTest`（10 个用例） | `backend/co-qa/co-qa-application/src/test/.../US019PermissionMatrixTest.java` | `mvn test -Dtest=US019PermissionMatrixTest` | 通过（复用，无新增） |
| T-026 QA 本人与他人的可见范围测试 | `US015ReputationVisibilityTest`（8 个用例） | `backend/co-reputation/co-reputation-application/src/test/.../US015ReputationVisibilityTest.java` | `mvn test -Dtest=US015ReputationVisibilityTest` | 通过 |

## 二、前端与后端规则对照

| 字段 | 前端规则（`askRules.ts`） | 后端规则 | 后端错误码 |
| --- | --- | --- | --- |
| 标题 | 10–150 字，超长截断输入 | `Title`：`Guard.requireText(10,150)` | QA-1001 |
| 问题正文 | 10–2000 字，Markdown 编辑 + 预览 | `MarkdownBody.ofQuestion(10,2000)` | QA-1002 |
| 回答正文 | 5–5000 字 | `MarkdownBody.ofAnswer(5,5000)` | QA-1003 |
| 标签 | 1–5 个、单个 ≤30 字、去 `#`、去重、小写 | `Tags` 值对象 | QA-1004 |
| 注册口令 | —（仅登录页） | `PasswordPolicy`：8–64 位且含字母与数字 | ID-1004 |

前端只做提前提示，最终以后端领域校验为准；后端错误码经 `messageOfError()` 映射为用户可读文案，不直接把 Problem Details 原文抛给用户。

## 三、验收口径说明

1. **登录与退出的边界**：登录走 Spring Security 过滤链，`AuthController` 只负责限流判断、失败计数、会话轮换与审计。T-006 的用例覆盖「密码错误统一提示」「账号不存在同等处理」「达到失败上限直接锁定且不再调用认证管理器」「成功后重置计数 + `changeSessionId()` 防会话固定」「无既有会话时不轮换」。HTTP 层的 401 与 `POST /auth/logout` 会话失效由安全过滤链与 Postman 集合覆盖。
2. **T-023 不重复造轮子**：采纳与教师认证的权限矩阵已由 `US019PermissionMatrixTest` 覆盖（提问者可采纳、无关学生被拒 QA-1008、课程管理者可代采纳、教师/助教可认证、学生认证被拒 QA-2003），本次不新增重复用例，直接作为该任务证据引用。
3. **T-026 的口径**：声誉分与徽章公开；可用/冻结积分与流水属个人数据，仅本人与管理员可见（`REP-3002`），他人视角下积分字段为 `null` 而非 `0`，避免把「不可见」误读为「零积分」。
4. **Markdown 预览**：前端预览是本地简化渲染（代码块、行内代码、粗体、段落），用于写作自查；正式正文仍由服务端 commonmark + OWASP Sanitizer 渲染，见 ADR-007 契约优先。

## 四、遗留与后续

1. 前端暂无组件级测试框架（`package.json` 未引入 vitest / testing-library），T-014～T-019 的回归目前依赖 `pnpm verify` 与手工路径；如需补齐可在 Sprint 2 引入 vitest。
2. `US002LoginAcceptanceTest` 使用 Mockito 提供 `AuthenticationManager`、`SecurityContextRepository` 与会话替身；如需进一步逼近真实链路，可在 Lab 9 引入 MockMvc 集成测试。
