# Lab 8 监控告警证据目录

本目录存放 Lab 8「监控指标与告警」部分的验收证据（T-098 ~ T-100）。
CI/CD 与部署部分的六项证据在另一处索引：[`docs/lab8/evidence/README.md`](../../../docs/lab8/evidence/README.md)。

## 证据 7 监控告警验收

- 文档：[monitoring-alerts-ke1226.md](monitoring-alerts-ke1226.md)
- 内容：7 个核心指标的真实曲线；3 条告警规则（ServerErrorRateHigh / ApiP95High / OutboxDeadLetter）的触发与恢复实录；
  Grafana provisioning 与「删卷重建后看板自动出现」的校验。
- 截图：本目录 `images/` 下 8 张 Grafana 看板截图，均取自看板 `co-overview`，时间范围 17:20:00–17:45:00（本地），
  逐张清单与时段说明见文档顶部目录。
- 压测日志：`load-test-list.log`（压测 1，列表页 475916 请求 / 7931.25 QPS）、`load-test-detail.log`（压测 2，详情页 249615 请求 / 4159.48 QPS）。
- 判定：三条规则均实测 pending → firing → inactive；Alertmanager 邮件通知计数 2→8、失败数 0；收尾后活动告警数为 0。

## 目录内容

| 文件 | 说明 |
| --- | --- |
| `monitoring-alerts-ke1226.md` | 监控指标与告警落地总文档（§1–§7） |
| `images/` | 8 张 Grafana 看板截图 |
| `load-test-list.log` | 压测 1 的 hey 原始输出 |
| `load-test-detail.log` | 压测 2 的 hey 原始输出 |
| `image-size.md` | 镜像体积实测，正式索引见 [`docs/lab8/evidence/README.md`](../../../docs/lab8/evidence/README.md) |
