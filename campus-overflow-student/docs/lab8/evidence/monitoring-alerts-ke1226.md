# 监控指标与告警落地（T-098 ~ T-100）

| 项 | 内容 |
|---|---|
| 责任人 | 柯博（Ke-1226） |
| 对应任务 | T-098 指标可用性（histogram + Grafana provisioning）；T-099 三条告警规则；T-100 真实流量采集 |
| 改动文件 | `backend/co-bootstrap/src/main/resources/application.yml`（仅 metrics 段）、`deploy/alerts.yml`、`deploy/alertmanager.yml`、`deploy/prometheus.yml`、`deploy/docker-compose.yml`（仅监控服务挂载）、`deploy/grafana/**` |
| 基线提交 | main @ 4afdd1d（2026-12-08，Lab 7 全部合入后） |

> 前提与口径：本机未安装 Docker（`docker --version` 不可用），Prometheus / Grafana / Alertmanager
> 都无法在本机拉起，因此两项动态判据——「重建 grafana 容器后看板自动出现」与「人为制造 5xx 后
> 2 分钟内收到告警」——**尚未取得运行证据**，需在测试服务器或 CI 环境按 §5 的命令执行后回填 §6。
> 本次落地的配置已通过 YAML / JSON 静态解析校验（§5.1），静态校验不等同于判据满足，不作为评分实测值。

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

### 2.3 七指标看板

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

`alertmanager.yml` 的 `url` 目前是占位地址 `http://alert-sink:8080/alerts`。
Alertmanager 不支持 `${ENV}` 变量替换，演练前必须手工改成当次可用的接收端（群机器人 webhook 或邮件），
否则告警确实会 firing，但选不到人 —— 判据「收到过一条通知」不成立。

`send_resolved: true` 是刻意配的：验收要看「告警 + resolved」两条通知成对出现，
只收到告警说明恢复路径没通。

## 4. T-100 真实流量采集

计划执行（测试服务器，`--profile observability` 全套起来之后）：

```bash
# 1) 打列表页与详情页各 60 秒、50 并发
hey -z 60s -c 50 'http://<host>/api/v1/questions?page=0&size=20'  | tee load-test-list.log
hey -z 60s -c 50 'http://<host>/api/v1/questions/1'               | tee load-test-detail.log

# 2) 确认七条目标序列都有非零数据
curl -s http://localhost:9090/api/v1/query --data-urlencode 'query=co_outbox_backlog' | jq '.data.result'
curl -s http://localhost:9090/api/v1/query \
  --data-urlencode 'query=histogram_quantile(0.95, sum by (le) (rate(http_server_requests_seconds_bucket{uri=~"/api/v1/.*"}[5m])))' \
  | jq '.data.result'

# 3) 抓图：看板选 now-15m，右上角时间范围与数据点必须同时入镜
```

截图要求（PDF 表 14）：`docs/lab8/evidence/grafana-dashboard.png` 需含真实流量曲线、
时间范围与数据点；`load-test.log` 保存 hey 的输出。

**当前状态：未执行。** 本机无 Docker，`hey` 也未安装，无法产生任何真实曲线；
本目录下没有、也不应该有 grafana-dashboard.png 与 load-test.log —— 用空图或截图拼接代替会直接
违反「指标全部有数据」的判据，这里如实留空待回填。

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

### 5.2 动态校验（待服务器环境）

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

- ServerErrorRateHigh：对已知会抛未捕获异常的分支发一次非法 JSON 请求，连续发几十次撑过 1% 阈值并保持 5 分钟；
- OutboxDeadLetter：临时把 `co.outbox.max-attempts` 调成 1，投一个必然失败的投影事件，1 分钟后规则 firing。

## 6. 回填记录

| 日期 | 环境 | 判据 | 结果 | 记录人 |
|---|---|---|---|---|
| 2026-12-09 | 本机（无 Docker） | 配置静态校验 | 通过（§5.1） | 柯博 |
| _待测试服务器_ | `--profile observability` | 重建 grafana 后看板自动出现 | — | — |
| _待测试服务器_ | `--profile observability` | 收到告警与 resolved 两条通知 | — | — |
| _待测试服务器_ | hey 60s × 50 并发 | 七指标非零曲线 + 截图 + load-test.log | — | — |

三条动态判据按 PDF 表 17 的点检口径，课内第 108–120 分钟由 SM 逐条勾选；
回填完成前不得把本文件当作判据已满足的证明。

## 7. 局限与待确认

- 动态判据全部依赖部署环境，本机只完成了配置层面的校验。首次在服务器执行 §5.2 时若 `rules` 接口
  返回空数组，先查 `docker compose logs prometheus` 的 `rule_files` 解析报错，而不是去改 alerts.yml 的内容。
- `alertmanager.yml` 的接收地址是占位值，必须在演练前替换成当次可用的 webhook 或邮箱；这是判据能否成立的
  唯一人工环节。
- 七指标的 `uri` 标签依赖 Spring Boot 的路径规范化。若后续有人把 `management.metrics.web.server.request.autotime`
  或自定义 `WebMvcTagsProvider` 打开，`uri=~"/api/v1/.*"` 的匹配范围会随之变化，需同步复核 P95 面板与规则。
- 三个 `co_` 前缀的自定义指标名已写入 `prometheus.yml` 注释与 FF-8 适应度函数说明，属于不可改名项；
  新增指标沿用 `co_` 前缀，不与 Micrometer 的 `http_` / `jvm_` / `hikaricp_` 命名空间混用。
- 表 2 的「7 个核心指标 + 3 条告警全部有数据」在动态回填完成前只能记为「配置就绪、数据待验」。
