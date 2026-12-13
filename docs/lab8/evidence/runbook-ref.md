---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: 31e7cf1207b8d082b268a2ac107cd18b_c7836199f37311f1837252540072b1e8
    ReservedCode1: CVd3WNem9fxGcdvWEVNebn9o+nr+v/zm3du/eo6DWsydtCgffhHY7xSku/SRjFinuC7/nKDr/DAkd239/wKtBOlwrt0fjGJ7fMQGXgabgbsyorttYf991UZsLzI0aQto/yOOrhsKs8KSw/bQHoJgLMLsnOA/GOYu5OrTDJk/lzvsE9u8l47/uLkq3Ac=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: 31e7cf1207b8d082b268a2ac107cd18b_c7836199f37311f1837252540072b1e8
    ReservedCode2: CVd3WNem9fxGcdvWEVNebn9o+nr+v/zm3du/eo6DWsydtCgffhHY7xSku/SRjFinuC7/nKDr/DAkd239/wKtBOlwrt0fjGJ7fMQGXgabgbsyorttYf991UZsLzI0aQto/yOOrhsKs8KSw/bQHoJgLMLsnOA/GOYu5OrTDJk/lzvsE9u8l47/uLkq3Ac=
---

# 运维手册引用

《运维手册 v1.0》由 PO 维护，路径：[`../../ops/runbook.md`](../../ops/runbook.md)

> 状态：**已提交**（`docs/ops/runbook.md` v1.0，2026-12-13，P1-8 交付；由 Dev/QA 何心怡主笔，监控章与柯博对齐）。SM 点检时逐条核对以下四块是否覆盖。

| 手册章节 | 必须覆盖的内容 | 是否具备 |
| --- | --- | --- |
| 发布流程 | pull → up(--no-deps) → 等 readiness → 冒烟，四步各自失败的处置 | 具备（§1，含四步失败对照表） |
| 回滚流程 | `rollback.sh` 用法，回退目标从哪来，回滚后如何复核 | 具备（§2，含三项复核清单） |
| Secrets 说明 | GHCR_TOKEN / SSH_HOST / SSH_USER / SSH_KEY / DB_PASSWORD / CO_FIELD_KEY 六个的用途与申请方式 | 具备（§3，含缺失现象对照） |
| 故障排查 | 502（后端未起）、500（校验异常未处理）、readiness 超时（依赖未就绪）的排查顺序 | 具备（§4，另补容器启动即退出） |
*（内容由AI生成，仅供参考）*
