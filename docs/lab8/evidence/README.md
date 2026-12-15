---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: 31e7cf1207b8d082b268a2ac107cd18b_aeeac978f37411f189f7525400f8a581
    ReservedCode1: vVZoXwfvcPEvDAy7r+3fCBbQKNVW5Ba9NL+mCiHEeHGDCvw+cJGA1dCI7hcZFgOa0o0JDTij3PNeH4w5c/n2dbBwMBMdcvd08lhV6GLu/CPX3ocs9irFxW1xDbK6h7r7UCdtG42gY++uMB/se+M36y4w6dKyOXvp/VdM53k/m6UdJwtPnzAbxHG8f5M=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: 31e7cf1207b8d082b268a2ac107cd18b_aeeac978f37411f189f7525400f8a581
    ReservedCode2: vVZoXwfvcPEvDAy7r+3fCBbQKNVW5Ba9NL+mCiHEeHGDCvw+cJGA1dCI7hcZFgOa0o0JDTij3PNeH4w5c/n2dbBwMBMdcvd08lhV6GLu/CPX3ocs9irFxW1xDbK6h7r7UCdtG42gY++uMB/se+M36y4w6dKyOXvp/VdM53k/m6UdJwtPnzAbxHG8f5M=
---



# Lab 8 课内证据索引

本目录是 Lab 8「CI/CD 流水线、容器化部署与自动化冒烟」的课内验收证据。
按要求**六项证据逐项可点开**，每项都写明「这是什么 / 怎么复现 / 判定标准」。
教师的点检路径就是这个文件从上往下，任一项缺失即该项不计分。

- 负责角色：SM（左焱之 / Flagg32）
- 对应任务：T-084 ~ T-088
- 验收时间：2026-12-29 课内第 108–120 分钟
- 流水线定义：[`../../../.github/workflows/ci.yml`](../../../.github/workflows/ci.yml)
- 部署脚本：[`../../../campus-overflow-student/deploy/scripts/deploy.sh`](../../../campus-overflow-student/deploy/scripts/deploy.sh) ｜ [`smoke.sh`](../../../campus-overflow-student/deploy/scripts/smoke.sh) ｜ [`rollback.sh`](../../../campus-overflow-student/deploy/scripts/rollback.sh)

---

## 当前证据状态（2026-12-10 复核）

> 复核口径按本文件各项「判定」逐条对照，不看计划、只看已落盘内容。

| 证据 | 文件 | 当前状态 | 缺口 / 阻塞 |
| --- | --- | --- | --- |
| 1 九阶段运行记录 | `ci-run.png` + `ci-runs.md` | **部分具备**：`ci-runs.md` 已回填 3 次真实运行（run 48443158968 / 48445587097 / 48446017463），九阶段 1–7 全绿；`ci-run.png` 缺失 | 阶段 8/9 为 skipped（Secrets 未配），按判定「阶段 8/9 实际执行」不成立 |
| 2 红灯与自动回滚 | `ci-failed-rollback.png` + `smoke-fail-rollback.log` | **未产出** | 需测试机 + Secrets；`simulate_smoke_failure` 演练尚未真实跑过 |
| 3 部署成功记录 | `deploy-<sha>.txt` | **未产出** | `deploy.sh` 仅在阶段 8 实际执行时生成，阶段 8 当前短路 |
| 4 镜像体积对比 | `campus-overflow-student/docs/lab8/evidence/image-size.md` | **已回填实测**：backend 117 MB（content）/ 271 MB（disk）、web 21.2 MB / 74.5 MB，tag `e6e5052852` | 117 MB 超 110 MB 目标 7 MB；jlink JRE 层体积未采集 |
| 5 线上地址 + https 头 | `online-url.md` + `https-headers.txt` | **待填**（当前为模板） | 无测试服务器，无对外地址 |
| 6 运维手册引用 | `runbook-ref.md` → `../../../campus-overflow-student/ops/runbook.md` | **已具备**：`campus-overflow-student/ops/runbook.md` v1.0（2026-12-15 按 main 当前内容修订），四块要求逐条覆盖 | 待 SM 按四块内容点检 |
| 7 监控告警验收（补充） | [`campus-overflow-student/docs/lab8/evidence/monitoring-alerts-ke1226.md`](../../../campus-overflow-student/docs/lab8/evidence/monitoring-alerts-ke1226.md) | **已具备**（2026-12-13）：7 指标有真实曲线，三条告警均实测 pending → firing → inactive 并各投递 firing 与 resolved，8 张看板截图与两份压测日志已落盘 | 无（`alertmanager.yml` 仍为占位收件人，真实收件端不入库） |

结论：六项证据中第 4、6 项达到判定标准；第 1 项缺截图且 8/9 未执行；第 2/3/5 项尚未产出。
共性根因是**缺少测试服务器**（仓库 Actions secrets 与 variables 均为空，`vars.APP_URL` 为空），
不是流水线代码缺陷——阶段 1–7 已在 main 上连续 3 次全绿，阶段 6 的容器冒烟 5 条断言全部通过。

---

## 证据 1：九阶段流水线运行成功记录 `ci-run.png`

| 项 | 内容 |
| --- | --- |
| 文件 | [`ci-run.png`](ci-run.png) |
| 证明什么 | 九阶段全部为绿色，且阶段 8/9 实际执行而非跳过 |
| 复现 | 向 `main` 推一次提交，或 Actions → CI → Run workflow 勾选 `deploy` |
| 判定 | 截图内可见 1/9 至 9/9 九个 job 名，状态均为 success；末行「九阶段门禁」为绿 |
| 配套 | 运行链接与耗时同时抄录在 [`ci-runs.md`](ci-runs.md) |

判定时注意区分**真跳过**与**假通过**：若 Secrets 未配置，阶段 8/9 会显示 skipped 并在 Summary 写明缺失项，这种状态下不能算「部署成功」。

---

## 证据 2：失败红灯与自动回滚 `ci-failed-rollback.png`

| 项 | 内容 |
| --- | --- |
| 文件 | [`ci-failed-rollback.png`](ci-failed-rollback.png) |
| 证明什么 | 冒烟失败会真实变红，并在同一运行内自动回退到上一个好版本 |
| 复现 | Run workflow 勾选 `simulate_smoke_failure`，阶段 9 的 health 断言会打向不存在的路径 |
| 判定 | 截图中阶段 9 为红色，日志出现「冒烟失败，开始自动回滚」，且回滚后输出「回滚成功：已恢复至 <上一 tag>」 |
| 配套 | 完整文本见 [`smoke-fail-rollback.log`](smoke-fail-rollback.log) |

失败必须停在原地保留现场：容器不删、数据卷不清、日志不截断。截图里应当能看到失败时的 `docker compose ps` 与后端日志尾部。

---

## 证据 3：部署成功记录 `deploy-<sha>.txt`

| 项 | 内容 |
| --- | --- |
| 文件 | `deploy-<sha>.txt`（由 `deploy.sh` 成功后自动写入本目录） |
| 证明什么 | 某次提交确实在测试机上完成了 pull → up → readiness 就绪 → 冒烟三条断言 |
| 复现 | `bash deploy/scripts/deploy.sh <sha>`，或在 CI 中触发阶段 8 |
| 判定 | 文件内含部署时间、提交 sha、readiness 耗时、`docker compose ps` 与 `/actuator/health` 返回 |
| 说明 | 该文件由脚本生成而非手写，时间戳与 CI 运行时间对得上才算数 |

---

## 证据 4：镜像体积与优化 `image-size.md`

| 项 | 内容 |
| --- | --- |
| 文件 | [`campus-overflow-student/docs/lab8/evidence/image-size.md`](../../../campus-overflow-student/docs/lab8/evidence/image-size.md)（本目录下无同名文件，此处修正原链接） |
| 证明什么 | 镜像体积经过优化并有前后对比，不是把 JDK 全量塞进运行镜像 |
| 复现 | `docker images \| grep campus-overflow`；CI 阶段 6 也会把体积写进 Step Summary |
| 判定 | 表内 backend 与 web 两行都有优化前后的数值与百分比；backend 运行阶段基于 jlink 裁剪而非完整 JDK |

体积数字必须来自真实 `docker images` 输出，不接受估算值。

---

## 证据 5：线上可访问地址 `online-url.md`

| 项 | 内容 |
| --- | --- |
| 文件 | [`online-url.md`](online-url.md) + [`https-headers.txt`](https-headers.txt) |
| 证明什么 | 系统在测试机上真实可访问，且三条冒烟断言在当前时刻仍然成立 |
| 复现 | `curl -s <URL>/actuator/health`、`curl -s -o /dev/null -w '%{http_code}' <URL>/`、空体 POST 登录接口 |
| 判定 | 文档中的 URL 当场点得开；`https-headers.txt` 为真实 `curl -I` 输出，含响应码与服务器标识 |

---

## 证据 6：运维手册引用 `runbook-ref.md`

| 项 | 内容 |
| --- | --- |
| 文件 | [`runbook-ref.md`](runbook-ref.md) → 指向 [`../../../campus-overflow-student/ops/runbook.md`](../../../campus-overflow-student/ops/runbook.md) |
| 证明什么 | 有人能在没有当事人指导的情况下照着手册完成发布、回滚与故障定位 |
| 判定 | 手册内至少覆盖：发布流程、回滚流程、六项 Secrets 说明、常见故障（502 / 500 / 启动超时）的排查顺序 |

---

## 证据 7：监控告警验收 `monitoring-alerts-ke1226.md`

| 项 | 内容 |
| --- | --- |
| 文件 | [`campus-overflow-student/docs/lab8/evidence/monitoring-alerts-ke1226.md`](../../../campus-overflow-student/docs/lab8/evidence/monitoring-alerts-ke1226.md)（同目录索引：[`evidence/README.md`](../../../campus-overflow-student/docs/lab8/evidence/README.md)） |
| 证明什么 | 7 个核心指标有真实曲线，3 条告警规则（ServerErrorRateHigh / ApiP95High / OutboxDeadLetter）真实触发、真实恢复，且邮件通知真实投递 |
| 复现 | `docker compose --profile observability up -d`，按文档 §3.1–§3.3 逐条制造触发条件，再用 §5.2 的命令核验规则与通知 |
| 判定 | 三条规则各自经历 pending → firing → inactive；`notifications_total{integration="email"}` 2→8，`notifications_failed_total` 各 reason 为 0；8 张看板截图无 No data |
| 配套 | 8 张 Grafana 看板截图（`images/grafana-overview-full.png`、`images/grafana-panel-1-p95.png`～`images/grafana-panel-7-heap.png`）与两份压测日志（`load-test-list.log`、`load-test-detail.log`），均在同目录 |

本项为 Lab 8 监控与告警部分的补充证据，不替代上述六项点检；截图清单与时段说明见该文档顶部目录。

---

## 验收复算命令（SM 现场执行）

点检不只靠看截图，以下命令当场复算，输出与截图不一致即按未达成计：

```bash
# 1. 编排文件语法与插值是否合法
docker compose -f deploy/docker-compose.yml config >/dev/null && echo COMPOSE_OK

# 2. 镜像是否按 sha 与 latest 两个 tag 存在
docker image ls | grep campus-overflow

# 3. 后端健康
curl -s localhost/actuator/health | jq -r .status      # 期望 UP

# 4. 业务接口可用
curl -s localhost:9090/api/v1/rules | head -c 200

# 5. 三条冒烟断言
bash deploy/scripts/smoke.sh && echo SMOKE_OK
```

## 课内八条点检对照

| # | 点检项 | 对应证据 |
| --- | --- | --- |
| 1 | 九阶段在 ci.yml 中全部存在且命名可读 | 证据 1 + `ci.yml` 文件本身 |
| 2 | 流水线有真实成功运行记录 | 证据 1 |
| 3 | 冒烟失败会自动回滚且已验证过 | 证据 2 |
| 4 | 镜像 tag 为 sha + latest，且 latest 只在 main 更新 | 证据 4 + 阶段 7 日志 |
| 5 | 部署只动应用层（--no-deps），不重建数据库 | `deploy.sh` 步骤 2 与运行日志 |
| 6 | Secrets 六个齐全，.env.example 入库、.env 不入库 | 证据 6 + `.env.example` |
| 7 | 线上地址可访问，三条断言当场成立 | 证据 5 |
| 8 | 运维手册可照做 | 证据 6 |

任一条未勾选按未达成计，不以「下周补」抵扣。

## 附：Sonar 扫描（不属八条点检）

Lab 7 的 SonarQube job 已从 `ci.yml` 迁出至 `.github/workflows/sonar.yml`，每日 02:00
与打 `v*` 标签时运行，不进九阶段必过路径，因此不列入上表八条。配置与口径见
[`sonar-setup.md`](sonar-setup.md)；覆盖率判定仍唯一由阶段 4 给出，ratchet 阈值未下调。

*（内容由AI生成，仅供参考）*
*（内容由AI生成，仅供参考）*
