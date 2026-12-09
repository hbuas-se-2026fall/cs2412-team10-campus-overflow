# 最终回归验收执行单（江思达 · 2026-12-09 分工表第六节）

> 依据：`缺口整改分工-1209.md` 第六节「验收口径（江思达最终回归）」
> 负责人：江思达（`houhai6`）　|　状态基线：`main` = `e2298bd`
> 执行前提：P0-1/P0-3（PR #51）、P0-4（PR #83）、P0-6（PR #54）已合入 main，否则下列第 1、4 条必然判红

## 一、执行状态一览

| # | 验收项 | 命令/入口 | 当前状态 | 阻塞点 |
| --- | --- | --- | --- | --- |
| 1 | 冷启动成功 | `docker compose -f deploy/docker-compose.yml --profile observability up -d` 后 `docker compose ps` | **待执行**（需先合 PR #51） | 后端镜像 jlink 缺 `java.desktop`、无 `logs/` 目录，未合入时容器起不来 |
| 2 | 主链路 28/28、角色链路 19/19 冒烟 | 按 Lab 5 冒烟清单逐条执行，结果记录在下方第三节 | **待执行** | 依赖第 1 条冷启动可用 |
| 3 | `mvn verify` 绿：覆盖率 ≥70%、核心类 ≥90%、Checkstyle 0 新增、契约测试通过 | `mvn -B -ntp -f backend/pom.xml verify` | **契约测试部分已通过**（本次交付），覆盖率/Checkstyle 需在合并后的 main 上复跑 | 覆盖率需 MySQL 3307 / Redis 6379 |
| 4 | CI 四 job（后端/前端/镜像/smoke）在 PR 事件下全绿 | 任一 PR 的 Actions 页面 | **待执行**（需 PR #83 的 smoke job 合入） | 现有 CI 只 build 不 run |
| 5 | README 的 Lab1–Lab8 索引逐条可点、无死链 | `README.md` 六节索引逐条点击 | **待执行**（需 PR #83 合入） | 索引尚未入 main |

## 二、逐条复算命令

```powershell
# 3.1 后端全量门禁（含契约测试、覆盖率、Checkstyle）
mvn -B -ntp -f backend/pom.xml verify

# 3.2 只跑契约测试（约 4 秒，可单独贴到 PR 里）
mvn -B -ntp -f backend/pom.xml -pl co-bootstrap -am test `
  -Dtest=OpenApiContractTest -Dsurefire.failIfNoSpecifiedTests=false

# 1. 冷启动（在仓库根执行）
docker compose -f campus-overflow-student/deploy/docker-compose.yml --profile observability up -d
docker compose -f campus-overflow-student/deploy/docker-compose.yml ps
curl.exe -s http://localhost:8080/actuator/health/readiness
```

## 三、冒烟记录（执行时填写）

| 时间 | 环境 | 主链路 | 角色链路 | 结论 | 截图/日志 |
| --- | --- | --- | --- | --- | --- |
| 待填 | 本机 / 线上 | __/28 | __/19 | 待填 | 待填 |

## 四、口径说明

1. **契约测试是本次新增的第四道门禁**：它随 `mvn verify` 的 surefire 阶段自动执行，不额外配置 CI 步骤；详见 `docs/lab7/evidence/contract-test.md`。
2. **覆盖率与 Checkstyle 数字不重复发布**：沿用 Lab7 口径（只发布合并后的一个覆盖率数字，见 `docs/lab7/evidence/README.md` 第四节），本单只引用 `mvn verify` 的最终结论，不另算。
3. **冒烟 28/19 的条目以 Lab 5 冒烟清单为准**（该材料在 `feature/lab5-*` 分支，合入后本节改写为链接）：本单只记录执行结果与差异，不重复定义场景。
4. **判红即回退**：任一条不过，先定位是否属于 P0 未合入导致，再决定在合并后的 main 上复跑，不以本地环境差异作为通过依据。
