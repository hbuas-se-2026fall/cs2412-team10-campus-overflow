---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: 31e7cf1207b8d082b268a2ac107cd18b_b09d18eef37411f189f7525400f8a581
    ReservedCode1: MAev2UWpwn3Gk9AHv+t+3dCJxrLeM6SLQDzLdmxBUV5aCeWTTgsOJ+to9rGbsXnCfYjO8ovkDvK057lXL+bu9Afgcf3GGE1SKXUBHYz/BVvdgyi63WUyPGrp3z4f7e85D5nYW70mHNlJen4rudG7IgXiXaG7VO4UM8kKInG6db1LJl/yo/59gbrqQB0=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: 31e7cf1207b8d082b268a2ac107cd18b_b09d18eef37411f189f7525400f8a581
    ReservedCode2: MAev2UWpwn3Gk9AHv+t+3dCJxrLeM6SLQDzLdmxBUV5aCeWTTgsOJ+to9rGbsXnCfYjO8ovkDvK057lXL+bu9Afgcf3GGE1SKXUBHYz/BVvdgyi63WUyPGrp3z4f7e85D5nYW70mHNlJen4rudG7IgXiXaG7VO4UM8kKInG6db1LJl/yo/59gbrqQB0=
---

# Sonar 扫描配置说明（对应 `.github/workflows/sonar.yml`）

> 结论先行：Sonar **不在九阶段门禁内**，配不配都不影响流水线判定与合并。
> 没配 `SONAR_TOKEN` 时 workflow 会自己 skip 并在 Summary 说明原因，不会报红。

## 一、为什么从门禁里迁出来

| 维度 | 九阶段门禁 | Sonar 扫描 |
| --- | --- | --- |
| 判定 | 硬性通过/失败 | 只出数据，不卡合并 |
| 依赖 | 只需 GitHub runner | 需要一台可达的 Sonar 服务器 |
| 耗时 | 阶段 4 约 3 分钟 | 全量扫描约 6–9 分钟 |
| 存量问题 | 无（只判本次提交） | 有历史 code smell，短期内清不完 |

把 Sonar 放进每次 PR 的必过路径，结果是这条流水线长期发红，团队学会忽略红灯，
真正该拦的覆盖率倒退反而看不出来。Lab 7 覆盖率的三个 ratchet 阈值全部原样保留在
阶段 4，没有因为迁出而放松。

## 二、两种服务器怎么选

| 方式 | 适合 | 配置 |
| --- | --- | --- |
| SonarCloud | 公开仓库，零运维 | 只配 `SONAR_TOKEN`，`SONAR_HOST_URL` 留空走默认 |
| 自建 SonarQube | 私有仓库，或课内要求演示自建服务 | 配 `SONAR_HOST_URL=http://<host>:9000` + `SONAR_TOKEN` |

自建服务器必须**从 GitHub runner 可达**。Lab 7 那份 `sonar-local-attempt.md` 里的本机
9000 端口属于 `127.0.0.1`，runner 连不上——这是它当时被记为「路径 A 排除」的同一条原因。

## 三、配置项（Settings → Secrets and variables → Actions）

| 名称 | 类型 | 必填 | 值 |
| --- | --- | --- | --- |
| `SONAR_TOKEN` | Secret | 是（不配则跳过） | SonarCloud/自建服务器生成的用户 token |
| `SONAR_HOST_URL` | Secret | 否 | 默认 `https://sonarcloud.io`；自建填 `http://<host>:9000` |
| `SONAR_ORGANIZATION` | Variable | 否 | 默认 `hbuas-se-2026fall`，SonarCloud 必填 |
| `SONAR_PROJECT_KEY` | Variable | 否 | 默认 `hbuas-se-2026fall_cs2412-team10-campus-overflow` |

SonarCloud 侧步骤：登录 → `+` → Analyze new project → 选本仓库 → 生成 token → 粘到上面第一行。

## 四、怎么跑

| 方式 | 操作 |
| --- | --- |
| 自动 | 每日北京时间 02:00 扫默认分支 |
| 打标签 | `git tag v1.0.0 && git push origin v1.0.0` 时扫该提交留快照 |
| 手动 | Actions → `SonarQube 扫描（非门禁）` → Run workflow → 可选填分支/提交 |

跑完在 Actions 的运行摘要里能看到 Dashboard 链接，点进去看 code smell / 复杂度 /
重复率趋势。

## 五、课内被问到时怎么答

> Q：方案写的是九阶段，你的 Sonar 去哪了？
> A：九阶段是每次提交必须判定通过的硬门禁，Sonar 依赖外部服务器且耗时较长，
> 放在必过路径会让流水线长期发红，失去门禁意义。因此 Sonar 改为每日定时与打标签
> 时执行的体检 workflow，覆盖率仍由阶段 4 唯一判定，三个 ratchet 阈值没有一处下调。
> 这也是 Lab 7 覆盖率口径纪律的延续。

## 六、状态

| 项 | 状态 |
| --- | --- |
| workflow 文件 | 已写，YAML 校验通过 |
| 真实扫描记录 | 待配 `SONAR_TOKEN` 后手动触发一次，把运行链接补到 `ci-runs.md` |
| 扫描截图 | 待上述运行后截取 Dashboard 首页，存 `sonar-dashboard.png` |
*（内容由AI生成，仅供参考）*
