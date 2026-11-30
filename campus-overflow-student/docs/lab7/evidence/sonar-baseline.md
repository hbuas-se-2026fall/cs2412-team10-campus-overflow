# Lab 7 SonarQube 首扫基线（T-067）

> 责任：SM 左焱之（Flagg32）｜更新日期：2026-11-30
> **状态：服务编排与扫描配置已交付；首扫基线尚未采集（本机无 Docker，属阻塞项）。**

## 1. 已交付

| 交付物 | 路径 | 说明 |
| --- | --- | --- |
| 服务编排 | `deploy/sonar/docker-compose.sonar.yml` | `sonarqube:9.9-community` + `postgres:15-alpine`，固定版本，端口 9000 |
| 扫描配置 | `sonar-project.properties` | 项目键 `campus-overflow`，源码范围 `backend`，排除清单与 JaCoCo 同口径，覆盖率来源指向 `backend/co-coverage/target/site/jacoco/jacoco.xml` |
| 流水线步骤 | `.github/workflows/ci.yml` 阶段 7 | `mvn sonar:sonar`，未配置 `SONAR_TOKEN` 时自动跳过，避免主干因服务未就绪而变红 |

## 2. 启动与首扫步骤（在具备 Docker 的机器上执行）

```bash
# 1) 起服务（首次拉镜像约 1-2 分钟，Sonar 自身启动约 60-90 秒）
docker compose -f deploy/sonar/docker-compose.sonar.yml up -d
docker compose -f deploy/sonar/docker-compose.sonar.yml logs -f sonar   # 等 "SonarQube is operational"

# 2) 浏览器打开 http://localhost:9000 ，admin/admin 首登改密，生成 User Token

# 3) 先出覆盖率 XML，再扫描
cd campus-overflow-student
mvn -B -ntp -f backend/pom.xml clean verify -DskipITs -Djacoco.check.skip=true -Djacoco.merged.datafile="$PWD/target/jacoco-all.exec"
mvn -B -ntp -f backend/pom.xml verify -Dsurefire.skip=true -Djacoco.merged.datafile="$PWD/target/jacoco-all.exec"
mvn -B -ntp -f backend/pom.xml sonar:sonar -Dsonar.host.url=http://localhost:9000 -Dsonar.token=<TOKEN>
```

## 3. 首扫后必须回填的四项 Dashboard 数据（任务书判据）

| 指标 | 任务书要求 | 当前 | 证据文件（待补） |
| --- | --- | --- | --- |
| Coverage | ≥ 70% | 待采集（本地 JaCoCo 已测 73.89%） | `sonar-dashboard.png` |
| Bugs | 0 | 待采集 | `sonar-dashboard.png` |
| Vulnerabilities | 0 | 待采集 | `sonar-dashboard.png` |
| Quality Gate | 通过 | 待采集 | `sonar-scan.log` |

## 4. 阻塞说明（不掩盖）

- 本机 `docker` 命令不存在，`wsl --status` 无输出，无法在本机拉起 Sonar 容器，因此 D-6 节点（12-09）前的首扫基线只能在具备 Docker 的机器或学院服务器上补做。
- 已做的替代验证：JaCoCo 侧覆盖率数字与核心类逐类数字均已本地实跑可复算（见 `coverage-baseline.md`），Sonar 只是同一份 XML 的展示端，不改变门禁结论。
- 回填后需把 `sonar-scan.log` 与 `sonar-dashboard.png` 放入本目录，并把上表"当前"列改写为实测值——**未采集前不得填写推测数字**。
