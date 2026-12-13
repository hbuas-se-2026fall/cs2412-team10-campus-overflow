# 监控指标与告警落地（T-098 ~ T-100）

## 目录

正文章节：

1. 改动清单
2. T-098 指标可用性
   - 2.1 histogram 开关
   - 2.2 Grafana provisioning
   - 2.3 看板 uid 与 URL 中的 slug
   - 2.4 七指标看板
3. T-099 三条告警
   - 3.1 ServerErrorRateHigh 触发与恢复
   - 3.2 ApiP95High 触发与恢复
   - 3.3 OutboxDeadLetter 触发与恢复
   - 3.4 三轮演练的邮件投递统计
4. T-100 真实流量采集（含看板截图清单）
5. 校验
   - 5.1 静态校验
   - 5.2 动态校验
6. 回填记录
7. 局限与待确认

截图清单（`images/`，共 8 张，均取自看板 `co-overview`，时间范围 17:20:00–17:45:00 本地）：

| # | 截图 | 面板 | 时段 |
|---|---|---|---|
| 1 | [看板整页](images/grafana-overview-full.png) | 7 个面板同屏 | 17:20:00–17:45:00 |
| 2 | [grafana-panel-1-p95.png](images/grafana-panel-1-p95.png) | 面板 1 接口 P95 延迟 | 17:20:00–17:45:00 |
| 3 | [grafana-panel-2-error-rate.png](images/grafana-panel-2-error-rate.png) | 面板 2 5xx 错误率 | 17:20:00–17:45:00 |
| 4 | [grafana-panel-3-backlog.png](images/grafana-panel-3-backlog.png) | 面板 3 发件箱积压 | 17:20:00–17:45:00 |
| 5 | [grafana-panel-4-dead-letters.png](images/grafana-panel-4-dead-letters.png) | 面板 4 死信事件 | 17:20:00–17:45:00 |
| 6 | [grafana-panel-5-mismatches.png](images/grafana-panel-5-mismatches.png) | 面板 5 声誉对账不一致 | 17:20:00–17:45:00 |
| 7 | [grafana-panel-6-pool.png](images/grafana-panel-6-pool.png) | 面板 6 连接池占用 | 17:20:00–17:45:00 |
| 8 | [grafana-panel-7-heap.png](images/grafana-panel-7-heap.png) | 面板 7 堆内存占用 | 17:20:00–17:45:00 |

| 项 | 内容 |
|---|---|
| 责任人 | 柯博（Ke-1226） |
| 对应任务 | T-098 指标可用性（histogram + Grafana provisioning）；T-099 三条告警规则；T-100 真实流量采集 |
| 改动文件 | `backend/co-bootstrap/src/main/resources/application.yml`（仅 metrics 段）、`deploy/alerts.yml`、`deploy/alertmanager.yml`、`deploy/prometheus.yml`、`deploy/docker-compose.yml`（仅监控服务挂载）、`deploy/grafana/**` |
| 基线提交 | main @ 4afdd1d（2026-12-08，Lab 7 全部合入后） |

> 前提与口径：配置落地时本机未安装 Docker（`docker --version` 不可用），Prometheus / Grafana /
> Alertmanager 均无法在本机拉起，当时只完成了 YAML / JSON 静态解析校验（§5.1）。2026-12-13 本机
> 安装 Docker 并以 `--profile observability` 拉起整套监控栈，三条动态判据——「重建 grafana 容器后
> 看板自动出现」「人为制造 5xx 后告警 firing 并收到告警与 resolved 通知」「七指标有真实曲线 + 截图 +
> 压测日志」——已全部实测通过。实测过程见 §2–§4，回填记录见 §6，可复跑的核验命令见 §5.2；
> 静态校验结果只作配置正确性的旁证，判据是否成立以动态实测为准。

## 1. 改动清单

| 文件 | 任务 | 内容 | 状态 |
|---|---|---|---|
| `backend/co-bootstrap/src/main/resources/application.yml` | T-098 | `management.metrics.distribution.percentiles-histogram.http.server.requests: true`（第 75–79 行） | 修改，5 行 |
| `deploy/grafana/provisioning/datasources/prometheus.yml` | T-098 | Prometheus 数据源，固定 uid `co-prometheus` | 新建 |
| `deploy/grafana/provisioning/dashboards/dashboards.yml` | T-098 | 看板 provider，从 `/var/lib/grafana/dashboards` 读取 | 新建 |
| `deploy/grafana/dashboards/campus-overflow-overview.json` | T-098 | 7 指标看板，uid `co-overview` | 新建 |
| `deploy/alerts.yml` | T-099 | ApiP95High / ServerErrorRateHigh / OutboxDeadLetter 三条规则 | 新建 |
| `deploy/alertmanager.yml` | T-099 | 分组与投递路由，`send_resolved: true` | 新建 |
| `deploy/prometheus.yml` | T-099 | 增加 `rule_files` 与 `alerting.alertmanagers` | 修改 |
| `deploy/docker-compose.yml` | T-098/099 | prometheus 挂载 alerts.yml；新增 alertmanager 服务；grafana 挂载 provisioning 与 dashboards | 修改（仅 observability profile 内） |

`deploy/docker-compose.yml` 属于何欣怡 T-097 之外的开发编排文件（T-097 新建的是 `docker-compose.prod.yml`），
本次只加监控栈自身需要的卷挂载与一个 alertmanager 服务，未触碰 mysql / redis / backend / web 四个既有服务，请 SM 复核。

## 2. T-098 指标可用性

### 2.1 histogram 开关

改动位置 `application.yml` 第 72–79 行：

```yaml
management:
  metrics:
    tags:
      application: campus-overflow
    distribution:
      percentiles-histogram:
        http.server.requests: true
```

改动前 `management` 段只有 `endpoints.web.exposure`、`endpoint.health` 与 `metrics.tags`，
Micrometer 对 `http.server.requests` 只输出 `_count` 与 `_sum`，**不存在 `_bucket` 序列**，
`histogram_quantile()` 的输入为空集，返回 NaN，P95 面板永远是 `No data`、ApiP95High 规则永远不会 firing。
这一行是整个监控链路的起点，也是 T-099 的前置条件。

开关生效后 `http_server_requests_seconds_bucket` 按 Micrometer 默认桶（1ms ~ 10s）展开，
500ms 附近的桶边界分辨率为 50ms 量级，满足 500ms 门限的判定精度。

### 2.2 Grafana provisioning

```
deploy/grafana/
├── provisioning/
│   ├── datasources/prometheus.yml    # 数据源
│   └── dashboards/dashboards.yml     # 看板 provider
└── dashboards/
    └── campus-overflow-overview.json # 看板本体
```

容器内映射：`deploy/grafana/provisioning → /etc/grafana/provisioning`（只读）、
`deploy/grafana/dashboards → /var/lib/grafana/dashboards`（只读）。
Grafana 启动时先读 datasources（建 Prometheus 数据源），再按 provider 扫描 dashboards 目录入库，
全程不需要在 UI 里点 Import —— 这是 T-098 完成判据的落点。

数据源 uid 固定为 `co-prometheus`，看板 JSON 内 7 个 panel 的 `datasource.uid` 全部指向它。
改名会让看板整体报 datasource not found，因此 uuid 与指标名一样，属于不可随意变更的标识。

### 2.3 看板 uid 与 URL 中的 slug

看板 URL 的结构是 `/d/<uid>/<slug>`，两段含义不同，排查时容易把第二段误当成 uid：

| 项 | 取值 | 来源 | 是否可变 |
|---|---|---|---|
| uid | `co-overview` | `campus-overflow-overview.json` 中 `"uid": "co-overview"` 声明，provisioning 生效后写入 `dashboard.uid` | 固定，改 JSON 才会变 |
| slug | `db97720f-c9df-507b-be2d-70087c1390bc` | 由标题 `CampusOverflow · 核心指标总览` 派生 | 确定性生成，重建后不变 |

实测依据：

- `GET /api/dashboards/uid/co-overview` 返回 200；`GET /api/dashboards/uid/db97720f-c9df-507b-be2d-70087c1390bc` 返回 404
  （`{"message":"Dashboard not found"}`）。后者不是 uid，只是 URL 第二段。
- 直接读取容器内 `grafana.db`：`id=2 | uid=co-overview | slug=db97720f-c9df-507b-be2d-70087c1390bc`，
  `dashboard_provisioning` 中 `(dashboard_id=2, name=campus-overflow, external_id=.../campus-overflow-overview.json)`，
  说明该看板确由 provisioning 建立，不存在二次导入的副本。
- slug 的生成规则：标题含中文，无法转成 ASCII slug，Grafana 回退为 `uuidv5(NAMESPACE_OID, 标题)` 确定性生成。
  该串第 3 段首字符为 `5`（UUID version 5），用 Python 复算与库内值完全一致；因此它在不同实例、
  删除数据卷重建之后都恒定，不是随机值。

结论：判断「看板是否由 provisioning 自动加载」要看 uid 是否存在（`/api/dashboards/uid/co-overview` 与
`/api/search` 的 `uid` 字段），不要看 URL 第二段。

### 2.4 七指标看板

看板 uid `co-overview`，标题「CampusOverflow · 核心指标总览」，默认时间范围 `now-6h`，30s 刷新。

| # | 面板 | PromQL | 阈值 | 面板类型 |
|---|---|---|---|---|
| 1 | 接口 P95 延迟 | `histogram_quantile(0.95, sum by (le) (rate(http_server_requests_seconds_bucket{uri=~"/api/v1/.*"}[5m])))` | ≤ 500ms（黄 300ms / 红 500ms） | timeseries |
| 2 | 5xx 错误率 | `sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m])) / clamp_min(sum(rate(http_server_requests_seconds_count[5m])), 0.001)` | < 1% | timeseries |
| 3 | 发件箱积压 | `co_outbox_backlog` | < 100 | timeseries |
| 4 | 死信事件 | `co_outbox_dead_letters` | = 0 | timeseries |
| 5 | 声誉对账不一致 | `co_reputation_mismatches` | = 0 | timeseries |
| 6 | 连接池占用 | `sum(hikaricp_connections_active) / clamp_min(sum(hikaricp_connections_max), 1)` | < 80% | timeseries |
| 7 | 堆内存占用 | `sum(jvm_memory_used_bytes{area="heap"}) / clamp_min(sum(jvm_memory_max_bytes{area="heap"}), 1)` | < 85% | timeseries |

指标来源核对（指标名与代码逐条对齐，不改名）：

| 指标 | 注册位置 |
|---|---|
| `co_outbox_backlog` | `co-bootstrap/.../outbox/OutboxRelay.java:70` `Gauge.builder("co_outbox_backlog", ...)` |
| `co_outbox_dead_letters` | `co-bootstrap/.../outbox/OutboxRelay.java:71` `Gauge.builder("co_outbox_dead_letters", ...)` |
| `co_reputation_mismatches` | `co-reputation-infrastructure/.../jobs/ReputationJobs.java:26` `registry.gauge(...)` |
| `http_server_requests_seconds` | Micrometer `spring-boot-starter-actuator` 自动注册，需本节的 histogram 开关才会产生 `_bucket` |
| `hikaricp_connections_*` | Micrometer 对 `HikariDataSource` 自动绑定（`spring-boot-starter-data-jpa` 的默认连接池） |
| `jvm_memory_*` | Micrometer JVM binder 默认开启 |

导出端点 `/actuator/prometheus` 已在 `management.endpoints.web.exposure.include` 中放行；
`micrometer-registry-prometheus` 与 `spring-boot-starter-actuator` 均在 `backend/co-bootstrap/pom.xml`（第 69、81 行）。

第 3–5 项为本次验收的达标项，第 6–7 项为加分项 —— 七项全部落在一个看板上，避免评审时来回切换。

## 3. T-099 三条告警

规则文件 `deploy/alerts.yml`，组 `campus-overflow-api`，求值间隔 30s。

| 规则名 | 表达式（摘要） | for | 级别 | 处置动作 |
|---|---|---|---|---|
| ApiP95High | P95 `/api/v1/*` > 0.5s | 5m | warning | 查慢查询日志与 EXPLAIN；核对 ADR-005 的 ngram 索引是否被前置通配 LIKE 绕过 |
| ServerErrorRateHigh | 5xx 占比 > 1% | 5m | critical | 按 GlobalExceptionHandler 日志异常类型 Top3 定位；生产先回滚再排查 |
| OutboxDeadLetter | `co_outbox_dead_letters > 0` | 1m | critical | 查 `outbox_event` 中 attempts ≥ 10 的行，人工重放或标记跳过并记录原因 |

两处细节：

- 5xx 率的分母用 `clamp_min(..., 0.001)` 兜底。否则空流量时 `0/0` 得到 NaN，比较运算恒为假，
  规则会在最该报警的时刻（服务刚起来、请求全挂）静默。
- OutboxDeadLetter 的 `for` 只给 1 分钟。死信是确定性事件而不是抖动，多等没有意义；
  而 attempts 达到上限需要多轮投递，1 分钟的窗口不会误报。

加载链路：

```
docker compose --profile observability up -d
  └── prometheus  ──读──▶ /etc/prometheus/alerts.yml（deploy/alerts.yml 只读挂载）
        │                  ↑ rule_files 指向它；不配 rule_files，规则文件只是一份没人读的静态文件
        └──firing──▶ alertmanager:9093（deploy/alertmanager.yml，group_wait 10s，send_resolved true）
```

Alertmanager 不支持 `${ENV}` 变量替换，因此入库的 `alertmanager.yml` 只保留占位值（收件人、SMTP 主机、
授权码均为 `REPLACE_WITH_*`）。演练用的真实接收端写在 `deploy/alertmanager.local.yml`（已在 `.gitignore`
内，不入库），compose 优先读取该文件、缺失时回落到占位版本。这意味着「判据能否成立」取决于演练前是否
填好该文件，是整条链路上唯一的人工环节。

`send_resolved: true` 是刻意配的：验收要看「告警 + resolved」两条通知成对出现，
只收到告警说明恢复路径没通。

### 3.1 ServerErrorRateHigh 触发与恢复（2026-12-13）

演练对象 ServerErrorRateHigh，`for: 5m`，未使用 OutboxDeadLetter 兜底。本节时间为本地时间（UTC+8）。

触发点探测（先确认哪个请求能稳定打出 5xx）：

| 请求 | 返回 |
|---|---|
| `GET /api/v1/questions?page=1000000000&size=100` | 500（6/6 复现） |
| `GET /api/v1/questions?page=2147483647&size=100` | 500 |
| `GET /api/v1/questions?page=214748364&size=100` | 200 |
| `page=-1` / `size=999999` / `limit=-1` | 200 |
| `questionId=abc` / `period=xxx` | 400 |
| 匿名写接口 | 403 |
| 不存在的资源 | 404 |

根因：超大 `page` 使 SQL OFFSET 溢出，`GlobalExceptionHandler` 记录
`org.springframework.jdbc.BadSqlGrammarException`（`... ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`），
接口落到 500 分支。

完整时间线：

| 时刻 | 状态 | 错误率 | 说明 |
|---|---|---|---|
| 17:30:52 | inactive | 0.0000509 | 基线 |
| 17:31:53 | inactive → pending | 0.1691 | 跨过 1% 阈值，开始计 `for` |
| 17:32:18.547 | — | — | 开始持续注入 5xx（40 并发批） |
| 17:36:53 | pending → firing | 0.9995 | `activeAt=17:31:50`，`/api/v1/alerts` 中 state=firing |
| 17:38:01.677 | — | — | 停止注入并切换正常流量稀释 |
| 17:43:23 | firing → inactive | 0 | 5xx 滑出 5m 窗口，自动恢复 |

投递侧：`notifications_total{integration="email"}` 由 2 → 3（firing 通知）→ 4（resolved 通知），
`notifications_failed_total` 各 reason 全程为 0；firing 期间 `/api/v2/alerts` 可见 ServerErrorRateHigh
（state=active，startsAt 17:36:50），恢复后该接口返回空数组；容器日志全时段无 error / warn / 投递失败记录。
累计注入请求 136840 次，全部返回 500。

结论：5xx 触发 → pending → firing → 邮件投递成功 → 自动恢复 inactive → resolved 邮件，全链路通过；
演练结束后三条规则均回到 inactive、health=ok。

证据：

![面板 2：5xx 错误率，17:20:00–17:45:00（本地）](images/grafana-panel-2-error-rate.png)

面板 2 · 5xx 错误率；时段 17:20:00–17:45:00（本地），曲线在 17:32–17:38 出现 5xx 平台，对应本节注入窗口。

![看板整页：7 个面板同屏，17:20:00–17:45:00（本地）](images/grafana-overview-full.png)

看板 `co-overview` 整页 · 7 个面板同屏；时段 17:20:00–17:45:00（本地），含时间轴与时间范围。

### 3.2 ApiP95High 触发与恢复（2026-12-13）

演练对象 ApiP95High，表达式对 `uri=~"/api/v1/.*"` 的 P95 求值，阈值 0.5s，`for: 5m`。
本节及 §3.3 的时间均为 UTC（本地时间加 8 小时），与 Prometheus 接口返回的时间戳保持同一时区，
避免与 §3.1 的本地时间混读。

注入方式：慢请求压力脚本 `t099_p95_load.py`（临时置于中间产物目录，不入库），对 `/api/v1` 接口持续施压，
把 5 分钟窗口内的 P95 抬到阈值之上。

完整时间线：

| 时刻（UTC） | 状态 | P95 | 说明 |
|---|---|---|---|
| 10:56:20 | inactive → pending | 734.1ms | 跨过 0.5s 阈值开始计 `for`，`activeAt=10:56:20Z` |
| 11:01:20 | pending → firing | 944.98ms | `for` 满 5 分钟，`/api/v1/alerts` 中 state=firing |
| 11:02:45 | — | — | 停止注入，进程 PID 7852 已确认退出 |
| 11:06:00 | firing | 973ms | 停止注入后窗口内仍有残留慢请求样本，数值仍在阈值之上 |
| 11:07:00 | firing | 空集 | `/api/v1` 请求已滑出 5m 窗口，`histogram_quantile` 返回 NaN |
| 11:07:50 | firing（序列最后有效点） | 空集 | 该点为 ALERTS 序列的最后一个值，此后序列消失 |
| 11:07:50～11:08:20 | firing → inactive | — | 一次评估周期内序列消失，规则退出 firing |

口径说明：本次的恢复不是「P95 数值回落到 0.5s 以下」，而是窗口内已无 `/api/v1` 样本，直方图分母为零，
`histogram_quantile` 得到空集，规则按无数据判定为 inactive。两条恢复路径在验收上等价（都要求回到
inactive 并投递 resolved），但报告里若写成「延迟回落后阈值以下恢复」与实测不符，故按实际机制记录。
若需要复现数值型恢复，应在停止注入后继续发送正常请求重新填充 5m 窗口，P95 会以数值形式下降并随之恢复。

投递侧：`notifications_total{integration="email"}` 由 4 → 5（firing 通知）→ 6（resolved 通知）；
`notifications_failed_total{integration="email"}` 各 reason 全程为 0；恢复后 `/api/v2/alerts` 活动告警数为 0。

结论：P95 抬升 → pending → firing → 邮件投递成功 → 序列消失后自动恢复 inactive → resolved 邮件，全链路通过。

证据：本节两次时间点取自 Prometheus `/api/v1/alerts` 与 `/api/v1/query` 的返回，投递计数取自
Alertmanager 自身指标；截图窗口（17:20–17:45，本地）早于本节演练，故本节无对应截图。

![面板 1：接口 P95 延迟，17:20:00–17:45:00（本地）](images/grafana-panel-1-p95.png)

面板 1 · 接口 P95 延迟；时段 17:20:00–17:45:00（本地），仅覆盖 §4 压测段的 P95 曲线，不作为本节（§3.2）证据。

### 3.3 OutboxDeadLetter 触发与恢复（2026-12-13）

演练对象 OutboxDeadLetter，表达式 `co_outbox_dead_letters > 0`，`for: 1m`，级别 critical。

构造方式：直接在 co-mysql 的 `outbox_event` 表插入一条必然投递失败的记录——`event_type` 写成不存在的类名
`com.campusoverflow.shared.event.NonExistentT099Event`，`attempts` 预置 9（下一轮失败即为第 10 次，达到
最大重试次数后转入死信，省去指数退避的十余分钟等待），`locked_until` 置为过去时间 `2000-01-01` 使其立即可被
relay 取走，`published_at` 留 NULL。该路径替代了 §5.2 里「调小 `max-attempts`」的备用方案，不涉及配置改动。

完整时间线：

| 时刻（UTC） | 状态 | 指标值 | 说明 |
|---|---|---|---|
| 11:12:01 | — | 0 | 插入演练记录 id=27（不存在的 `event_type`、`attempts=9`、`locked_until=2000-01-01`） |
| 11:12:20.666 | inactive → pending | 1 | relay 完成第 10 次投递失败，记录转入死信，`for` 开始计时（`activeAt` 即该时刻） |
| 11:13:20.666 | pending → firing | 1 | `for` 满 1 分钟，ALERTS 首点 11:13:21 值=1，Alertmanager 侧 startsAt 与之一致 |
| 11:13:58 | firing | 1 | 复核该行 `attempts=10`、`last_error` 为上述不存在的类名 |
| 11:16:29 | firing | 0 | `DELETE` 该行（影响 1 行），表内剩余 26 行、死信行 0 |
| 11:16:36 | firing（序列最后有效点） | 0 | 该点仍为 firing，下一评估周期转为 inactive |
| 11:16:56 | inactive | 0 | 指标已为 0，规则恢复 |

投递侧：`notifications_total{integration="email"}` 由 6 → 7（firing 通知）→ 8（resolved 通知）；
`notifications_failed_total{integration="email"}` 各 reason 全程为 0；清理后 `/api/v2/alerts` 活动告警数为 0。

结论：死信指标由 0 变 1 → pending → firing → 邮件投递成功 → 清理死信使指标回 0 → 恢复 inactive → resolved 邮件，
firing 与 resolved 各一次，全链路通过；`outbox_event` 表演练前后均为 26 条有效事件，未残留演练数据。

证据：时间线与指标值取自 Prometheus `/api/v1/alerts`、`/api/v1/query` 与 co-mysql 的表内查询结果，
投递计数取自 Alertmanager 自身指标；本节同样无截图，理由同 §3.2。

### 3.4 三轮演练的邮件投递统计

| 顺序 | 规则 | 通知类型 | 累计 `notifications_total{integration="email"}` | `notifications_failed_total{integration="email"}` |
|---|---|---|---|---|
| 1 | ServerErrorRateHigh | firing | 3 | 0 |
| 2 | ServerErrorRateHigh | resolved | 4 | 0 |
| 3 | ApiP95High | firing | 5 | 0 |
| 4 | ApiP95High | resolved | 6 | 0 |
| 5 | OutboxDeadLetter | firing | 7 | 0 |
| 6 | OutboxDeadLetter | resolved | 8 | 0 |

三条规则各一对通知、共 6 次投递，累计 `notifications_total` = 8（含演练前的 2 次），
`notifications_failed_total` = 0。演练收尾后（11:18 UTC）实测三条规则的 state 与 health：

| 规则 | state | health |
|---|---|---|
| ApiP95High | inactive | ok |
| ServerErrorRateHigh | inactive | ok |
| OutboxDeadLetter | inactive | ok |

## 4. T-100 真实流量采集

执行环境：本机 Docker，`--profile observability` 全套服务在线（co-backend 状态 `Up (healthy)`，
`/actuator/health` 返回 `{"status":"UP","groups":["liveness","readiness"]}`，
Prometheus 抓取目标 `campus-overflow` 为 up）。本机未装 hey，压测以容器方式执行（镜像 `williamyeh/hey`，
经容器网络访问宿主机已映射的后端端口），命令形如：

```bash
hey -z 60s -c 50 'http://<host>/api/v1/questions?page=0&size=20'
hey -z 60s -c 50 'http://<host>/api/v1/questions/1'
```

两轮各 60 秒、50 并发，均 `EXIT=0`：

| 轮次 | 目标 | 总请求 | QPS | 平均 | P95 | P99 | 最慢 | 状态码 | 错误数 |
|---|---|---|---|---|---|---|---|---|---|
| 压测 1（列表页） | `/api/v1/questions?page=0&size=20` | 475916 | 7931.25 | 6.3ms | 12.6ms | 20.1ms | 86.5ms | 200 × 475916 | 0 |
| 压测 2（详情页） | `/api/v1/questions/1` | 249615 | 4159.48 | 12.0ms | 23.5ms | 33.6ms | 114.5ms | 200 × 249615 | 0 |

七指标在压测窗口（17:24:00–17:27:30，step 15s）的实测取值：

| # | 指标 | PromQL | 返回值 |
|---|---|---|---|
| 1 | 接口 P95 延迟 | `histogram_quantile(0.95, sum by (le) (rate(http_server_requests_seconds_bucket{uri=~"/api/v1/.*"}[5m])))` | last 0.0188s / max 0.0196s，13 个数据点 |
| 2 | 5xx 错误率 | `(sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m])) / clamp_min(sum(rate(http_server_requests_seconds_count[5m])), 0.001)) or on() vector(0)` | 0（原查询为空集，加 `or on() vector(0)` 后才得 0） |
| 3 | 发件箱积压 | `co_outbox_backlog` | 0（窗口内恒为 0） |
| 4 | 死信事件 | `co_outbox_dead_letters` | 0（窗口内恒为 0） |
| 5 | 声誉对账不一致 | `co_reputation_mismatches` | 0（窗口内恒为 0） |
| 6 | 连接池占用 | `sum(hikaricp_connections_active) / clamp_min(sum(hikaricp_connections_max), 1)` | last 0 / max 1.0（瞬时单点） |
| 7 | 堆内存占用 | `sum(jvm_memory_used_bytes{area="heap"}) / clamp_min(sum(jvm_memory_max_bytes{area="heap"}), 1)` | last 4.94% / max 5.48% |

`http_server_requests_seconds_count` 累计值 725596，与两轮压测合计 725531 的差额来自健康探针请求，
说明看板上的曲线就是这两轮压测产生的流量，不是预置数据。

截图取自看板 `co-overview`，时间范围 17:20:00–17:45:00，覆盖压测与告警演练两段窗口，7 个面板均有
实际绘制像素、无 No data：面板 1 的 P95 曲线在压测段抬到 22ms 量级后回落；面板 2 的错误率曲线在
17:32–17:38 出现 5xx 平台（对应 §3.1 的注入窗口）；面板 3–5 为 0 附近的水平直线；面板 7 堆内存在
1.35%–5.48% 区间波动。

证据路径（PDF 表 14 要求的 Dashboard 截图与压测日志）。8 张截图均取自看板 `co-overview`，
时间范围 17:20:00–17:45:00（本地），同时覆盖 §4 压测段与 §3.1 告警演练段。

![看板整页 · 17:20:00–17:45:00](images/grafana-overview-full.png)

截图 1／8 · 看板整页；时段 17:20:00–17:45:00（本地），看板 `co-overview` 整页，7 个面板同屏，含时间轴与时间范围。

![面板 1 接口 P95 延迟 · 17:20:00–17:45:00](images/grafana-panel-1-p95.png)

截图 2／8 · 面板 1 接口 P95 延迟；时段 17:20:00–17:45:00（本地），P95 曲线在压测段抬到 22ms 量级后回落。

![面板 2 5xx 错误率 · 17:20:00–17:45:00](images/grafana-panel-2-error-rate.png)

截图 3／8 · 面板 2 5xx 错误率；时段 17:20:00–17:45:00（本地），错误率曲线在 17:32–17:38 出现注入平台。

![面板 3 发件箱积压 · 17:20:00–17:45:00](images/grafana-panel-3-backlog.png)

截图 4／8 · 面板 3 发件箱积压；时段 17:20:00–17:45:00（本地），窗口内为 0 附近的水平直线。

![面板 4 死信事件 · 17:20:00–17:45:00](images/grafana-panel-4-dead-letters.png)

截图 5／8 · 面板 4 死信事件；时段 17:20:00–17:45:00（本地），窗口内为 0 附近的水平直线。

![面板 5 声誉对账不一致 · 17:20:00–17:45:00](images/grafana-panel-5-mismatches.png)

截图 6／8 · 面板 5 声誉对账不一致；时段 17:20:00–17:45:00（本地），窗口内为 0 附近的水平直线。

![面板 6 连接池占用 · 17:20:00–17:45:00](images/grafana-panel-6-pool.png)

截图 7／8 · 面板 6 连接池占用；时段 17:20:00–17:45:00（本地），瞬时单点触顶 1.0 后回落。

![面板 7 堆内存占用 · 17:20:00–17:45:00](images/grafana-panel-7-heap.png)

截图 8／8 · 面板 7 堆内存占用；时段 17:20:00–17:45:00（本地），1.35%–5.48% 区间波动。

压测日志：

| 文件 | 内容 |
|---|---|
| `load-test-list.log` | 压测 1 的 hey 原始输出 |
| `load-test-detail.log` | 压测 2 的 hey 原始输出 |

## 5. 校验

### 5.1 静态校验（已在本地完成，2026-12-09）

| 对象 | 方法 | 结果 |
|---|---|---|
| `deploy/alerts.yml` | PyYAML 解析 + 结构断言 | 1 组 3 条规则，`for` 分别为 5m / 5m / 1m，级别 warning / critical / critical |
| `deploy/alertmanager.yml` | PyYAML 解析 | 通过，route + receivers 各 1 |
| `deploy/prometheus.yml` | PyYAML 解析 + 字段断言 | `rule_files: [/etc/prometheus/alerts.yml]`，alertmanagers `[alertmanager:9093]`，抓取目标 `backend:8080` |
| `deploy/docker-compose.yml` | PyYAML 解析 + 服务断言 | 7 个服务（mysql/redis/backend/web/prometheus/alertmanager/grafana），三处挂载路径正确 |
| `deploy/grafana/provisioning/*.yml` | PyYAML 解析 | 通过 |
| `deploy/grafana/dashboards/campus-overflow-overview.json` | json.load + 结构断言 | uid `co-overview`，7 个 panel，datasource uid 全部为 `co-prometheus` |
| `application.yml`（3 个文档） | PyYAML 多文档解析 | doc0 含 `metrics.distribution.percentiles-histogram.http.server.requests = true` |

### 5.2 动态校验（2026-12-13，本机 Docker，`--profile observability`）

三条判据均已实测：看板自动加载（§2）、告警触发与恢复（§3.1–§3.3，三条规则各一轮）、压测与七指标曲线（§4）。
下列命令为当次使用的核验方式，可重复执行：

```bash
# 规则是否真的被 Prometheus 加载
curl -s localhost:9090/api/v1/rules | jq '.data.groups[].rules[].name'

# Alertmanager 是否收到过告警
curl -s localhost:9093/api/v2/alerts | jq '.[].labels.alertname'

# 看板是否由 provisioning 自动加载（重建后不看 UI 也能验证）
docker compose -f deploy/docker-compose.yml --profile observability up -d --force-recreate grafana
curl -s -u admin:<GRAFANA_PASSWORD> localhost:3000/api/search?query=CampusOverflow | jq '.[].title'
```

演练触发方式（不依赖压测工具，5 分钟内见效）：

- ServerErrorRateHigh：对 `GET /api/v1/questions?page=2147483647&size=100` 持续发请求，
  使 SQL OFFSET 溢出返回 500，几十秒内即可越过 1% 阈值（本次实测路径，详见 §3.1）；
  非法 JSON 只返回 400，不会计入 5xx，不能用；
- ApiP95High：启动慢请求压力脚本对 `/api/v1` 接口施压，5 分钟内 P95 越过 0.5s 即进 pending，再等 5 分钟
  `for` 满转 firing；停止注入后窗口内样本自然滑出，规则恢复 inactive（本次实测路径，详见 §3.2）；
- OutboxDeadLetter：向 `outbox_event` 插入一条 `event_type` 为不存在类名、`attempts=9`、`locked_until`
  为过去时间的记录，relay 下一轮失败即达最大重试次数并转入死信，1 分钟后规则 firing；清理该行后指标回 0
  并恢复 inactive（本次实测路径，详见 §3.3）。调小 `co.outbox.max-attempts` 需要重启后端，仅在无法直连
  数据库时作为备用方案。

## 6. 回填记录

| 日期 | 环境 | 判据 | 实测结果 | 证据文件 | 记录人 |
|---|---|---|---|---|---|
| 2026-12-09 | 本机（无 Docker） | 配置静态校验 | 通过（§5.1） | — | 柯博 |
| 2026-12-13 | 本机 Docker，`--profile observability` | 删除 `grafana-data` 卷并 `--force-recreate` 重建 co-grafana 后，零手工操作看板自动出现 | 通过。`/api/search?type=dash-db` 返回 1 条，标题「CampusOverflow · 核心指标总览」，uid `co-overview`，folder `CampusOverflow`（folderUid `eg751pvawga9sa`），7 个面板齐全；数据源 uid `co-prometheus`（readOnly，来自 provisioning）；容器 ID 由 `10321b85…` 变为 `9c2ba994…`，可证为全新实例（§2） | [`images/grafana-overview-full.png`](images/grafana-overview-full.png)、[`images/grafana-panel-1-p95.png`](images/grafana-panel-1-p95.png)～[`images/grafana-panel-7-heap.png`](images/grafana-panel-7-heap.png) | 柯博 |
| 2026-12-13 | 本机 Docker，`--profile observability` | 三条规则逐一制造触发条件使其 firing，并各收到告警与 resolved 两条通知 | 通过，三条规则均实测。① ServerErrorRateHigh：17:31:53 pending（错误率 0.1691）→ 17:36:53 firing（0.9995，`activeAt` 17:31:50）→ 17:43:23 自动恢复 inactive；② ApiP95High：10:56:20Z pending（P95 734.1ms）→ 11:01:20Z firing（944.98ms，`for` 5m）→ 停止注入后 11:07:50Z～11:08:20Z 恢复 inactive；③ OutboxDeadLetter：11:12:01Z 插入演练死信记录（id=27）→ 11:12:20.666Z pending、11:13:20.666Z firing（`co_outbox_dead_letters`=1，`for` 1m）→ 11:16:29Z 清理死信使指标回 0 → 11:16:56Z 恢复 inactive。累计 `notifications_total{integration="email"}` 2→8（三条规则各 firing + resolved 一次），`notifications_failed_total` 各 reason 全程 0；收尾后 `/api/v2/alerts` 活动告警数 0，三条规则 state 均 inactive、health 均 ok（§3.1–§3.4） | [`images/grafana-panel-2-error-rate.png`](images/grafana-panel-2-error-rate.png)、[`images/grafana-overview-full.png`](images/grafana-overview-full.png)；§3.2 与 §3.3 的两次演练在截图窗口之后进行，证据为 Prometheus `/api/v1/alerts` 查询结果、Alertmanager 通知计数与 `outbox_event` 表内查询输出 | 柯博 |
| 2026-12-13 | 本机 Docker，hey 容器化，60s × 50 并发 | 七指标有真实曲线 + 看板截图 + 压测日志 | 通过。列表页 475916 请求 / 7931.25 QPS / P95 12.6ms / 错误 0；详情页 249615 请求 / 4159.48 QPS / P95 23.5ms / 错误 0；窗口 17:24:00–17:27:30 内 P95 last 0.0188s、5xx 0、积压 0、死信 0、对账不一致 0、连接池 max 1.0、堆内存 max 5.48%，7 个面板均无 No data（§4） | [`images/grafana-overview-full.png`](images/grafana-overview-full.png)、[`images/grafana-panel-1-p95.png`](images/grafana-panel-1-p95.png)～[`images/grafana-panel-7-heap.png`](images/grafana-panel-7-heap.png)、`load-test-list.log`、`load-test-detail.log` | 柯博 |

三条动态判据按 PDF 表 17 的点检口径，课内第 108–120 分钟由 SM 逐条勾选；
勾选依据为「实测结果」列与对应证据文件，未经 SM 复核前不得把本文件当作判据已满足的最终证明。

## 7. 局限与待确认

- 三条动态判据已在本机 Docker 上实测完成，结论见 §2–§4 与 §6。若换到另一台机器重跑，`rules` 接口
  返回空数组时先查 `docker compose logs prometheus` 的 `rule_files` 解析报错，而不是去改 alerts.yml 的内容。
- `alertmanager.yml` 的收件人与 SMTP 仍是占位值，真实接收端放在不入库的 `deploy/alertmanager.local.yml`。
  换机器或换邮箱时必须重建 co-alertmanager，否则告警会 firing 但通知发不出去，判据退化。
- 压测以容器方式执行 hey，宿主机未安装该工具；压测窗口内 5xx 为 0，改用压测制造 5xx 不可行，
  告警演练必须走 §3.1 的 `page` 溢出路径。
- ApiP95High 的恢复有两种路径：停止注入后继续发送正常请求，P95 以数值形式回落至阈值以下；停止注入后
  不再产生 `/api/v1` 流量，窗口内样本清空、序列变空集，规则同样判定恢复。本次实测属后者（§3.2），
  两种路径都会投递 resolved，但报告措辞须与实际机制一致，不能一律写成「延迟降到阈值以下」。
- OutboxDeadLetter 演练会在 `outbox_event` 表中插入并删除一行记录，若后续有脚本按行数做口径统计，
  需以演练后的 26 行为准（§3.3），不要拿演练中途的快照对比。
- 七指标的 `uri` 标签依赖 Spring Boot 的路径规范化。若后续有人把 `management.metrics.web.server.request.autotime`
  或自定义 `WebMvcTagsProvider` 打开，`uri=~"/api/v1/.*"` 的匹配范围会随之变化，需同步复核 P95 面板与规则。
- 三个 `co_` 前缀的自定义指标名已写入 `prometheus.yml` 注释与 FF-8 适应度函数说明，属于不可改名项；
  新增指标沿用 `co_` 前缀，不与 Micrometer 的 `http_` / `jvm_` / `hikaricp_` 命名空间混用。
- 5xx 错误率在正常流量下分子为空集，直接用 PromQL 查询会得到空结果，核验时须带 `or on() vector(0)` 兜底
  （§4 表中即为兜底后的写法）。看板面板 2 与告警规则用的是 `clamp_min(分母, 0.001)` 写法，两者口径等价，
  但面板在无 5xx 时靠分母兜底才不至于空白；如需再改其中一处，另一处同步复核。
- 表 2 的「7 个核心指标 + 3 条告警全部有数据」已具备实测结果与截图，可记为「配置就绪、数据已验证」，
  待 SM 按表 17 点检后转为最终结论。
