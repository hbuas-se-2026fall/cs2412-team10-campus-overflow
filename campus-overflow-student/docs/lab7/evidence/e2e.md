# 端到端测试（E2E）· 证据

> 对应判据：Lab 7「至少 1 条端到端测试」｜落地时间：2026-12-14｜执行入口：`frontend/e2e/qa-flow.spec.ts` + CI 阶段 5b
> 一句话结论：**2 条用例在真实浏览器里跑通「登录 → 提问 → 详情 → 回列表」，本机实测 2 passed / 6.6s，数据库落库可查；CI 由「阶段 5b 端到端冒烟（Playwright）」承担，失败即门禁判红。**

## 一、为什么必须补这一层

原有测试链最远到「组件单测」与「后端集成」，各段之间靠 mock 缝合，**没有任何一条测试真正穿过下面四道关卡**：

| # | 关卡 | 只有浏览器才走得到的地方 |
| --- | --- | --- |
| 1 | CSRF 双提交 Cookie | 前端拦截器先 `GET /api/v1/auth/csrf` 取 `XSRF-TOKEN`，写请求再回带 `X-XSRF-TOKEN`；单测里 axios adapter 被替换，等于假定它对 |
| 2 | Spring Session 会话 | 登录写 Redis 会话，后续请求靠 `SESSION` Cookie 维持；curl/单测都不验证 Cookie 生命周期 |
| 3 | nginx 反代与 SPA fallback | `/api` → `backend:8080`、深链回退 `index.html`；只有过 nginx 才验证得到 |
| 4 | 后端 `@Valid` 与领域校验 | 标题 10–150 字、正文 ≥10 字、标签 1–5 个；前端不拦时后端是否真的拒绝 |

对应现象：本项目历史上「镜像构建成功、服务却一跑就死」（`Illegal mix of collations` 导致 seeder 崩、backend exit 1）就是这类断层的典型 —— 每一段都绿，串起来不通。

## 二、用例清单（2 条，`frontend/e2e/qa-flow.spec.ts`）

| 编号 | 用例 | 断言要点 |
| --- | --- | --- |
| E2E-01 | 未登录访问 `/questions/new` | 路由守卫渲染「加载中…」等 `/auth/me` 落地后 `Navigate` 到 `/login`；登录表单可见 |
| E2E-02 | 登录 → 提问 → 详情 → 回列表 | ① `/` 重定向到 `/questions` 且列表有数据；② `admin01` 登录后 Header 出现「退出」；③ 进 `/questions/new` 填三字段；④ 发布后 URL 变 `/questions/{id}`，`h1` 等于所填标题、正文可见、`0 个回答`；⑤ 回列表能按标题找到新问题（**T-016「发布后列表刷新」的回归点**） |

E2E-02 的标题带时间戳（`E2E 冒烟 · …（2026-12-14T12-11-07）`），既可避免历史数据干扰断言，又能在库里直接定位本次记录。

## 三、复算命令

```bash
# 0) 前提：完整栈已就绪（四个容器 healthy）。首次或改过代码时：
cd campus-overflow-student
docker compose -f deploy/docker-compose.yml up -d --build
curl -fsS http://localhost:8080/actuator/health/readiness   # {"status":"UP"}

# 1) 装依赖与浏览器（首次）
cd frontend
pnpm install --frozen-lockfile
pnpm exec playwright install chromium

# 2) 跑
pnpm e2e
# 本机没有 Playwright 自带的 Chromium 时，可用系统 Chrome：
#   E2E_CHANNEL=chrome pnpm e2e
# 指向别的环境：
#   E2E_BASE_URL=http://<host> pnpm e2e

# 3) 看失败现场
pnpm e2e:report      # 打开 playwright-report/，含截图与 trace
```

## 四、实测记录

**本机（2026-12-14 20:11，Windows 11 + Docker Desktop，Chrome 131，栈由 `deploy/docker-compose.yml` 起）**

```
Running 2 tests using 1 worker
  ok 1 [chromium] › qa-flow.spec.ts:30:3 › 未登录访问提问页：路由守卫把用户送回登录页 (842ms)
  ok 2 [chromium] › qa-flow.spec.ts:39:3 › 登录 → 提问 → 详情 → 回到列表看到新问题 (3.6s)

  2 passed (6.6s)
```

**落库佐证**（证明不是「前端自己变绿」，数据确实穿过四道关卡写进 MySQL）：

```sql
mysql> select id, left(title,30), created_at from qa_question order by id desc limit 2;
+----+----------------------------------------+----------------------------+
| 4  | E2E 冒烟 · 红黑树插入为什么要向上回溯（2026-12 | 2026-12-14 12:11:07.850659 |  ← 本次用例创建
| 3  | MySQL 的 ngram 全文索引是如何支持中文检索的？    | 2026-12-14 07:57:20.497988 |  ← demo 种子
```

**质量门不受影响**：`pnpm lint`（0 warning）、`pnpm format:check`、`pnpm typecheck`、`pnpm test`（33 passed）全部通过。

## 五、接入 CI

新增 job **`阶段 5b 端到端冒烟（Playwright）`**（`.github/workflows/ci.yml`，`needs: [stage1-compile]`，`timeout-minutes: 25`），并纳入「九阶段门禁」的 `needs` 与失败判定 —— **它红则门禁红**，不是只出数据不拦人。

| 步骤 | 内容 |
| --- | --- |
| 起完整栈 | `docker compose -f deploy/docker-compose.yml up -d --build`，轮询 readiness + 首页最多 180s；不就绪则打印后端最后 80 行日志并判红 |
| 装浏览器 | `pnpm exec playwright install --with-deps chromium` |
| 跑用例 | `pnpm e2e`（`E2E_BASE_URL=http://localhost`） |
| 留证 | 无论成败上传 `playwright-report/` 与 `test-results/`（截图、trace），保留 7 天 |
| 收栈 | `if: always()` 执行 `docker compose down -v`，避免占满 runner 磁盘 |

为什么不复用阶段 6 的 buildx 产物：compose 的 `backend`/`web` 是 `build` 段、没有 `image` 字段，与阶段 6 打的 ghcr 标签不是同一套命名，跨 job 传递需额外导出/导入；本阶段与阶段 6 在不同 runner 并行，重复构建（约 5 分钟）换来「一条命令起整套栈」的可复现性，且不拖慢必过路径。

## 六、实现要点与踩过的坑

1. **antd 的 Button 会给两个汉字自动插空格**：`登录` 渲染成 `登 录`，`getByRole('button', { name: '登录' })` 永远等不到。用例改为正则 `/登\s*录/`，不为测试去关产品行为。
2. **录像默认关闭**：`video` 依赖 Playwright 自带 ffmpeg，未执行 `playwright install` 的机器上是 `Executable doesn't exist …ffmpeg-win64.exe`，会把失败原因指向无关处。需要时 `E2E_VIDEO=1`。
3. **不配 `webServer`**：若用 `vite dev server` 起前端，等于绕过 nginx 与后端镜像，测的是另一套东西。本层必须打在已就绪的完整栈上。
4. **串行执行（`workers: 1`）**：用例共享同一份后端数据与登录态，并行会互相踩数据；代价是 6.6s，不构成问题。
5. **不复用登录态（storageState）**：登录本身就是要验证的链路之一，复用会把它从证据里抹掉。

## 七、已知限制（如实记录）

- **数据会累积**：每次运行都会真实创建一条问题（本机库中可见 `id=4`）。这是有意为之 —— 若改成事务回滚或删库重来，就等于不再验证真实写入。CI 上每次 `down -v` 重置，不受影响。
- **需要栈先起来**：本层不负责启动环境，`pnpm e2e` 在栈未就绪时会以「列表加载失败」报错。这是正确的失败方式（说明环境没准备好），不是用例设计缺陷。
- **未覆盖**：投票、采纳、评论、悬赏、通知失效链接等交互仍只有单测/接口级覆盖；本层当前定位是「把主链路钉住」，不是替代 P2 用例。
