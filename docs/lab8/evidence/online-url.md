---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: 31e7cf1207b8d082b268a2ac107cd18b_c6446c50f37311f1837252540072b1e8
    ReservedCode1: gipSDRWF2Pwd2vAuqzLM1IkXH2clelSJsb7H9VHhxAINFVabZmRXyCn3AGK3FxlpPr791xHalwjcJFYNEewDkI4B8K4t1PzyM8wYbwf2Nbf76hDPw6qjYk+8bgtxMY+qyKTixgWbhWCvWRV+DeOqaNMkIN8pEdRMXSJb3XQghr1cle4XArZklLGg6CU=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: 31e7cf1207b8d082b268a2ac107cd18b_c6446c50f37311f1837252540072b1e8
    ReservedCode2: gipSDRWF2Pwd2vAuqzLM1IkXH2clelSJsb7H9VHhxAINFVabZmRXyCn3AGK3FxlpPr791xHalwjcJFYNEewDkI4B8K4t1PzyM8wYbwf2Nbf76hDPw6qjYk+8bgtxMY+qyKTixgWbhWCvWRV+DeOqaNMkIN8pEdRMXSJb3XQghr1cle4XArZklLGg6CU=
---

# 线上可访问地址

> 状态：待填（由 PO 提供测试机域名，SM 复核三条断言当场成立）

| 项 | 值 |
| --- | --- |
| 访问地址 | https://__ |
| 部署提交 | __ |
| 复核时间 | 2026-12-__ __:__ |
| `/actuator/health` | __（期望 UP） |
| 首页 `/` | __（期望 200） |
| 空体 `POST /api/v1/auth/login` | __（期望 400） |

复核命令（输出须与上表一致）：

```bash
curl -s <URL>/actuator/health
curl -s -o /dev/null -w '%{http_code}' <URL>/
curl -s -o /dev/null -w '%{http_code}' -X POST <URL>/api/v1/auth/login \
  -H 'Content-Type: application/json' -d '{}'
```
*（内容由AI生成，仅供参考）*
