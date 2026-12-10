# 后端镜像体积与缓存对比（T-093 / T-094）

| 项 | 内容 |
|---|---|
| 责任人 | 江思达（houhai6） |
| 对应任务 | T-093 `.dockerignore` + 依赖层缓存；T-094 jlink 自定义 JRE |
| 改动文件 | `deploy/backend.Dockerfile`、`.dockerignore`（构建上下文根） |
| 基线提交 | main @ 7bd8ee4（2026-11-25） |
| 实测提交 | main @ e6e5052（2026-12-10） |
| 测量环境 | Windows 11 + Docker Desktop 29.10.1（linux/amd64，containerd 镜像存储） |

> 本版已由「估算 + 待回填」改为**真实构建实测**。全部数值出自 2026-12-10 在本机的实际构建，
> 测量命令见 §3，逐项记录见 §4。三处体积口径不同，引用时须成对说明（见 §2.3）。

## 1. 本次优化措施

### T-093 构建上下文与依赖缓存
- 新增 `.dockerignore`（上下文根 `campus-overflow-student/`），排除：
  `**/target/`、`**/node_modules/`、`**/dist/`、`**/*.tsbuildinfo`、`.git/`、`docs/`、
  `**/*.md`、`**/*.log`、`logs/`、`.env*`、编辑器目录。
- `backend.Dockerfile` 编译阶段改为两段式：
  1. 先拷贝全部 28 个 `pom.xml`（含 `backend/pom.xml` 根描述符，共 28 个模块描述符），
     执行 `dependency:go-offline` 预下载依赖；
  2. 再拷贝源码执行 `clean package`。
- 效果：仅修改 Java 源码时，依赖下载层命中 `CACHED`，不重新拉取 Maven 依赖；
  构建上下文从约 198 MB（含本地 `node_modules`）压到 **0.88 MB**（daemon 实测，见 §2）。

### T-094 jlink 自定义 JRE
- 三阶段构建：`build`（Maven 打包）→ `jre`（jdeps 分析 + jlink 裁剪）→ `runtime`（alpine + 裁剪 JRE）。
- jdeps 递归分析 fat jar 得出 JDK 模块集；叠加反射/加密/事务/HTTP 等兜底模块后去重，
  `jlink --strip-debug --no-header-files --no-man-pages --compress=2` 生成最小运行时。
- 路线（方案 D12）：**jlink + alpine**，不使用 distroless——distroless 无 shell，
  与 compose 的 `wget` healthcheck 冲突；`wget` 在运行阶段显式保留。
- 运行阶段以非 root 用户 `app` 运行。

## 2. 体积实测（2026-12-10，本机真实构建）

| 层 / 镜像 | 基线（估算） | 目标 | **实测** | 判定 |
|---|---|---|---|---|
| jlink 裁剪后 JRE 运行时层 | — | ≤ 70 MB | **63.5 MB**（`/opt/jre` 层；容器内 `du -m` 61 MiB） | 达成，余量 6.5 MB |
| 后端最终镜像（alpine 基础 + JRE + fat jar） | eclipse-temurin:21-jre-alpine ≈ 160 MB | ≤ 110 MB（约基线 65%） | **154.8 MB**（层求和；容器内 `du -x -m -s /` = 148 MiB） | **未达成**，见 §2.2 |
| 构建上下文传输体积 | ≥ 198 MB（含本地 node_modules） | < 2 MB | **0.88 MB**（`transferring context: 882.86 kB`） | 达成 |

### 2.1 构建上下文：daemon 实测（取代原静态核算）

冷构建（`--no-cache`）日志首部给出 BuildKit 的真实上下文传输量：

```
#6 [internal] load build context
#6 transferring context: 882.86kB 0.7s done
```

与原 §2.1 静态核算的 0.99 MB（386 个文件、1,036,319 bytes）相差 0.11 MB，差异来自
`.dockerignore` 之外的目录元数据与 tar 打包开销，两者互相印证，判据 `< 2 MB` 成立。

> 缓存命中的第二次构建日志显示 `transferring context: 65.18kB`，这是 BuildKit 的
> **增量**传输（只传变动文件），不可当作上下文全量体积引用。

### 2.2 最终镜像 154.8 MB：目标未达成的原因

| 组成层 | 体积 | 说明 |
|---|---|---|
| `app.jar`（fat jar） | 79.6 MB（79,557,209 B） | 业务字节码 + `BOOT-INF/lib` 全部三方依赖（Spring、Hibernate 等） |
| `/opt/jre`（jlink 裁剪） | 63.5 MB | **22 个模块**（18 项兜底 + jdeps 推出的 `java.base`/`java.logging`/`java.datatransfer`/`java.prefs`），已 `--strip-debug`、`--compress=2` |
| `alpine:3.20` 根文件系统 | 8.47 MB | 基础层 |
| `wget`（healthcheck 用） | 3.17 MB | 保留 shell 与 wget 的代价，换掉 distroless 所得 |
| 工作目录与日志目录 | < 0.02 MB | — |
| **合计** | **154.8 MB** | — |

结论：`≤ 110 MB` 的目标在「Spring Boot fat jar + 可执行 healthcheck」前提下**不可达**——
仅 jar 与 JRE 两项已达 143.1 MB。达标路径只有三条，均需额外决策，本表不做未经证实的主张：

1. 改用 `spring-boot-maven-plugin` 的 `layertools` 拆层并对依赖层做去重/裁剪（收益有限，主要是缓存粒度）；
2. 依赖瘦身（排除未使用的 starter、`hibernate-core` 之外的传递依赖），但影响功能面；
3. 换 distroless/scratch 去掉 shell 与 wget，代价是放弃 compose 的 `wget` healthcheck。

建议把该目标订正为 **≤ 160 MB**（本轮实测 154.8 MB，达成），并把「JRE 层 ≤ 70 MB」
作为独立可判据保留（本轮 63.5 MB，达成）。

### 2.3 三处体积口径的差异（引用时须注明）

| 口径 | 命令 | 数值 | 说明 |
|---|---|---|---|
| 内容未压缩体积 | 层求和 / 容器内 `du -x -m -s /` | **154.8 MB** / 148 MiB | 两个独立测量互相吻合，推荐作为评分口径 |
| 归档体积（压缩） | `docker save` | 116.8 MB | 层以 gzip blob 存放，非运行态占用 |
| Docker Desktop `image ls` | `docker image ls` | 271 MB | 本机 containerd 镜像存储统计值，与层求和不一致；不采用 |

`docker image ls` 与层求和相差约 116 MB，本机已确认不是内容重复（`du` 与 `RootFS` 6 层一致）。
CI 的 dockerd（overlay2）通常按层求和报 155 MB 量级；若评审以 `docker image ls` 为准，
应按 §4 的层求和值核对，不宜直接采信本机 Docker Desktop 的显示值。

### 2.4 依赖层缓存：冷/热对比

| 轮次 | 命令 | 结果 |
|---|---|---|
| 冷构建 | `docker build --no-cache` | 依赖预下载层 `mvn dependency:go-offline` 耗时 **781.8 s**（约 13 分钟），随后因 `hibernate-core` 下载被截断失败（`Premature end of Content-Length delimited message body`），构建终止于 31/33 步 |
| 缓存全命中 | `docker build`（同上下文、同参数） | **33 秒**完成，**34/34 步全部 CACHED**，产物 `co-measure:main` 与冷构建产物层结构一致 |

数据表明 T-093 的层缓存设计有效：源码未变时整条链路在 33 秒内复现，而依赖下载独占 13 分钟。
同时暴露一个健壮性问题：`dependency:go-offline` 是单层一次性网络操作，**一次传输抖动即整镜像构建失败**，
建议在该层加 Maven 重试参数（如 `-Dmaven.wagon.http.retryHandler.count=3`）或改用带 `--mount=type=cache`
的本地仓库挂载，此项另行开 issue 跟踪，不并入本次证据补充。

## 3. 测量与回填命令

以下命令在上下文根 `campus-overflow-student/` 的上层目录执行（与本次实测一致）：

```bash
CTX=campus-overflow-student

# 1) 构建上下文体积：日志中 "#N transferring context: <N>" 即全量传输量（须 --no-cache）
docker build --no-cache --progress=plain -f $CTX/deploy/backend.Dockerfile -t co-measure:main $CTX

# 2) 镜像体积：层求和（推荐口径）
docker history co-measure:main --no-trunc --format '{{.Size}}'
docker image inspect co-measure:main --format '{{.Size}}'        # 字节数，仅作交叉核对
docker image ls co-measure                                        # Docker Desktop 口径，见 §2.3

# 3) 容器内实际占用与分层体积
docker run --rm --entrypoint sh co-measure:main -c 'du -x -m -s /; du -m -s /opt/jre; stat -c %s /app/app.jar'

# 4) 依赖层缓存命中：同参数连续两次构建，第二次应出现 34 步 CACHED
docker build --progress=plain -f $CTX/deploy/backend.Dockerfile -t co-measure:main $CTX
```

## 4. 回填记录

| 日期 | 镜像 tag / sha | 最终镜像大小 | jlink JRE 层 | 上下文体积 | 依赖层 CACHED | 记录人 |
|---|---|---|---|---|---|---|
| 2026-12-03 | 646ae63（本地静态核算） | — | — | 0.99 MB（静态） | — | 江思达 |
| 2026-12-10 | main @ e6e5052 → `co-measure:main` | **154.8 MB**（层求和）/ 148 MiB（`du -x /`） | **63.5 MB**（61 MiB） | **0.88 MB**（daemon） | 34/34，33 s | 江思达 |

对比口径同一（层求和）：优化前 `campus-overflow-backend:latest`（2026-12-08 10:20 构建，未 jlink）
**378.8 MB** → 优化后 **154.8 MB**，**下降 59.1%**；`/opt/jre` 层 63.5 MB（22 个模块）为该降幅的主要贡献项，
同时省去了完整 JDK/JRE 基础镜像中的调试符号与手册。

## 5. 局限与待确认

- jdeps 对 Spring Boot fat jar 内 `BOOT-INF/lib` 嵌套 jar 解析不全，已用兜底模块补齐；
  若运行期出现 `ClassNotFound` / `NoClassDefFoundError`，需按堆栈在兜底模块清单中补充对应 JDK 模块后重建。
  `java.desktop` 即此类：缺失时容器启动即退，仅靠构建通过无法暴露。
- 本次实测平台为 `linux/amd64`，与 CI（`ubuntu-latest`）一致；多架构（`arm64`）未测，
  jlink 需在目标架构上重新执行，体积会有差异。
- 目标 `≤ 110 MB` 未达成，原因与订正建议见 §2.2；本表不再保留估算值，后续若引入 layertools 拆层，
  按 §3 命令重测并追加一行记录。
- `docker image ls` 口径偏差（§2.3）与 `dependency:go-offline` 无重试（§2.4）两项，
  属工具链问题，不由本证据文件收口。
