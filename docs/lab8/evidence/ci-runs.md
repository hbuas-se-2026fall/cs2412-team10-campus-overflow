---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: 31e7cf1207b8d082b268a2ac107cd18b_c519a008f37311f189f7525400f8a581
    ReservedCode1: hF7k7zYG9PhRtquO2hxLPBOzhjLHC3Sy8hL3c66Dh69jGOf9Vx3+nZl/Lya6SdVqc+BWWfWX7Kr2xoFgPEp7lyIGnI7bH7KGxnGcERnoZ7eoq5twjYMxCrdjbiZ8ewvhlMEHMksa2rjgbF7tSc+Rt57zgV1bo2agh5uHylOijHUAVZZeR8yN7h+KaRA=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: 31e7cf1207b8d082b268a2ac107cd18b_c519a008f37311f189f7525400f8a581
    ReservedCode2: hF7k7zYG9PhRtquO2hxLPBOzhjLHC3Sy8hL3c66Dh69jGOf9Vx3+nZl/Lya6SdVqc+BWWfWX7Kr2xoFgPEp7lyIGnI7bH7KGxnGcERnoZ7eoq5twjYMxCrdjbiZ8ewvhlMEHMksa2rjgbF7tSc+Rt57zgV1bo2agh5uHylOijHUAVZZeR8yN7h+KaRA=
---

# 流水线运行记录

> 状态：已回填 2026-12-10 的三次 main 运行（真实数据取自 Actions API，非估算）。

| 日期 | 运行链接 | 触发方式 | 提交 sha | 总耗时 | 阶段 8/9 是否执行 |
| --- | --- | --- | --- | --- | --- |
| 2026-12-10 | https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/actions/runs/48443158968 | push（main） | `5b721950` | 4 分 51 秒 | 已跳过（Secrets 未配） |
| 2026-12-10 | https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/actions/runs/48445587097 | push（main，PR #86 合入） | `24b74e5f` | 10 分 55 秒 | 已跳过（Secrets 未配） |
| 2026-12-10 | https://github.com/hbuas-se-2026fall/cs2412-team10-campus-overflow/actions/runs/48446017463 | push（main，PR #90 合入） | `e6e50528` | 8 分 25 秒 | 已跳过（Secrets 未配） |

## 运行 150（`e6e50528`）九阶段实测结论

| 阶段 | 结论 | 说明 |
| --- | --- | --- |
| 1/9 编译 | success | 18 秒 |
| 2/9 单元测试 | success | 48 秒 |
| 3/9 静态质量（架构适应度 + 规范 + 前端） | success | 68 秒 |
| 4/9 覆盖率门禁 | success | 5 秒，复算整体行覆盖率并判定 ≥70% |
| 5/9 集成测试 | success | 99 秒 |
| 6/9 镜像构建（不推送） | success | 250 秒；含 **5 条断言的容器冒烟，全部通过**（stage 名即「容器冒烟（起完整栈，五条断言）」） |
| 7/9 镜像推送 | success | 42 秒；推 ghcr.io 的 sha + latest |
| 8/9 部署 | success（**实为提前短路**） | 13 秒；precheck 判定 `secrets.SSH_HOST/SSH_USER/SSH_KEY` 缺失，置 `skipped=true` 并输出「已跳过」 |
| 9/9 冒烟 | skipped | needs 阶段 8 的输出为 skipped，未执行 |
| 九阶段门禁 | success | 汇总上表判定 |

- 阶段 6 的容器冒烟（job `148811220393`）共 5 条断言，全部通过：①`/actuator/health/readiness` = UP（第 7 次探测 HTTP 200）；② 首页 `/` = 200；③ 经 nginx 反代的 `/api/v1/questions` = 200 且响应含 `items`；④ **带** CSRF token 的空体登录 = 400（请求到达 `@Valid` 层）；⑤ **不带** CSRF token 的空体登录 = 403（在 `CsrfFilter` 即被拦截）。④⑤成对构成「CSRF 双提交真的生效」的正反向证据，缺⑤则只证明了正向放行。
  同次运行镜像体积：后端 `271MB（DISK USAGE）/ 117MB（CONTENT SIZE）`、前端 `74.5MB / 21.2MB`，口径见 `campus-overflow-student/docs/lab8/evidence/image-size.md` §2。
- 阶段 8/9 跳过的根因：仓库 Actions 的 secrets 与 variables 均为空（`SSH_HOST` / `SSH_USER` / `SSH_KEY` / `GHCR_TOKEN` / `DB_PASSWORD` / `CO_FIELD_KEY` 未配，`vars.APP_URL` 为空），**不是流水线代码问题**。

填写要点：
- 运行链接取 Actions 页面地址，点开即到本次运行
- 「阶段 8/9 是否执行」必须如实写：Secrets 未配置时是 skipped，不能算部署成功
- 补齐 Secrets 与 `APP_URL` 后，用 `workflow_dispatch`（勾选 `deploy`）可强制跑一次真实的 8/9 阶段，届时在本表追加该行并把「已跳过」改为「是」
*（内容由AI生成，仅供参考）*
