# Lab 4 · Postman 集合运行证据（T-035）

| 项 | 内容 |
|---|---|
| 责任人 | 江思达（houhai6） |
| 对应验收点 | PDF Lab 4 提交物第 4 项：Postman Collection 含 `POST /api/v1/questions` 成功用例，并附运行证据 |
| 代码基线 | `main@e2298bd`（2026-12-09） |
| 运行环境 | Windows 11 · JDK 21.0.8 · Maven 3.8.5 · MySQL 8.4（3306）· Redis（6379） |
| 集合文件 | `campus-overflow-student/docs/campus-overflow.postman_collection.json` |
| 运行时间 | 2026-12-09 09:00（UTC+8） |

> 本机未安装 Postman GUI，故用命令行按集合中的请求顺序等价复刻：
> 「获取 CSRF Token → 登录 → 发布问题（成功用例）→ 问题列表」。
> 复现脚本见同目录 [`postman-run-20261209.ps1`](postman-run-20261209.ps1)，非交互可重跑。

## 1. 前置：集合里的测试账号需先注册

集合的登录请求使用 `2023001 / Campus2026`，但空库不预置种子账号，直接登录会 `401`。
先调用注册接口建号：

```
POST /api/v1/auth/register
{"username":"2023001","displayName":"江思达","email":"2023001@hbuas.edu.cn",
 "password":"Campus2026","college":"计算机学院","className":"计科2401"}

→ 201 {"id":1}
```

## 2. 易错点：CSRF 请求头要用 Cookie 里的原始 token

`GET /api/v1/auth/csrf` 响应体返回的 `token` 是 BREACH 防护的**掩码值**；
而 `SpaCsrfTokenRequestHandler.resolveCsrfTokenValue` 在发现请求头有值时走父类**按原始值**校验
（见 `co-bootstrap/.../security/SpaCsrfTokenRequestHandler.java`）。

因此请求头 `X-XSRF-TOKEN` 必须填 `XSRF-TOKEN` **Cookie 的值**。直接贴响应体 token 的实测结果：

```
POST /api/v1/auth/login → 403
{"type":"about:blank","title":"Forbidden","status":403,
 "detail":"CSRF 校验失败，请刷新页面后重试","code":"AUTH-403-CSRF"}
```

前端的 axios 拦截器读的也是 Cookie，所以浏览器侧不受影响；这是命令行/Postman 手填时的坑。

## 3. 运行结果（真实响应）

| # | 请求 | 状态码 | 响应体 |
|---|---|---|---|
| 1 | `GET /api/v1/auth/csrf` | 200 | `{"headerName":"X-XSRF-TOKEN","token":"<masked>"}`，同时下发 `XSRF-TOKEN` Cookie |
| 2 | `POST /api/v1/auth/register` | 201 | `{"id":1}` |
| 3 | `POST /api/v1/auth/login` | 200 | `{"id":1,"username":"2023001","displayName":"江思达","email":"2023001@hbuas.edu.cn","role":"STUDENT","verified":false,"college":"计算机学院","className":"计科2401","courses":[]}` |
| 4 | `POST /api/v1/questions` | **201** | `{"id":1}` |
| 5 | `GET /api/v1/questions?page=1&size=20` | 200 | `{"items":[{"id":1,"title":"红黑树插入后为什么必须旋转？",...}],"total":1,"page":1,"size":20}` |

第 4 步请求体：

```json
{
  "courseId": 1,
  "title": "红黑树插入后为什么必须旋转？",
  "body": "仅靠变色为什么无法恢复平衡？希望有一个直观的解释，最好能给出一个反例。",
  "tags": ["数据结构", "红黑树"]
}
```

第 5 步完整响应（截断 `excerpt`）：

```json
{
  "items": [
    {
      "id": 1,
      "title": "红黑树插入后为什么必须旋转？",
      "tags": ["数据结构", "红黑树"],
      "courseId": 1,
      "author": {"id": 1, "displayName": "江思达", "role": "STUDENT", "verified": false},
      "score": 0,
      "answerCount": 0,
      "viewCount": 0,
      "accepted": false,
      "createdAt": "2026-12-09T00:59:48.129565Z"
    }
  ],
  "total": 1, "page": 1, "size": 20
}
```

## 4. 落库证据

```sql
SELECT id, course_id, author_id, title, answer_count, score, view_count, accepted_answer_id, created_at
FROM qa_question WHERE id = 1;
```

```
+----+-----------+-----------+--------------------------------------------+--------------+-------+------------+--------------------+----------------------------+
| id | course_id | author_id | title                                      | answer_count | score | view_count | accepted_answer_id | created_at                 |
+----+-----------+-----------+--------------------------------------------+--------------+-------+------------+--------------------+----------------------------+
|  1 |         1 |         1 | 红黑树插入后为什么必须旋转？               |            0 |     0 |          0 |               NULL | 2026-12-09 00:59:48.129565 |
+----+-----------+-----------+--------------------------------------------+--------------+-------+------------+--------------------+----------------------------+
```

账号同时落库：

```sql
SELECT id, username, display_name, role FROM id_user;
+----+----------+--------------+---------+
| id | username | display_name | role    |
+----+----------+--------------+---------+
|  1 | 2023001  | 江思达       | STUDENT |
+----+----------+--------------+---------+
```

## 5. 与 PDF 验收点对照

| 验收点 | 结论 | 依据 |
|---|---|---|
| 集合含 `POST /api/v1/questions` 成功用例 | ✅ | 集合「问题 Question」文件夹首条即该请求 |
| 成功用例返回 201 且响应含 `questionId` | ✅ | 第 4 步 `201 {"id":1}`（返回字段名 `id`，语义即 `questionId`） |
| 数据真实落库 | ✅ | §4 `qa_question.id = 1` |
| 列表接口能检索到该问题 | ✅ | 第 5 步 `total=1` 且 items 含 id=1 |

## 6. 局限说明

- 本地 `id_course` 未种课程数据，`course_id=1` 未被校验存在性（该表无外键约束），
  这不影响「发布问题」链路的验收，但正式演示前建议先建课程再发问。
- 本文档是命令行等价证据；如需 Postman GUI 截图形态，可用同目录脚本在 Postman Runner
  重跑一遍后补充截图，两者请求与断言完全一致。
