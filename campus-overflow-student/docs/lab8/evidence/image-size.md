# 后端镜像体积与缓存对比（T-093 / T-094）

| 项 | 内容 |
|---|---|
| 责任人 | 江思达（houhai6） |
| 对应任务 | T-093 `.dockerignore` + 依赖层缓存；T-094 jlink 自定义 JRE |
| 改动文件 | `deploy/backend.Dockerfile`、`.dockerignore`（构建上下文根） |
| 基线提交 | main @ 7bd8ee4（2026-11-25） |
| 实测提交 | main @ e6e5052（2026-12-10） |
| 测量环境 | Windows 11 + Docker Desktop 29.10.1（linux/amd64），与 CI runner 的 Docker 28+ 同口径 |

> 本版把「估算 + 待回填」改为**实测**，并给出三处体积口径的换算关系（§2.3）。
> 体积目标按 **CONTENT SIZE（压缩层总和）** 比较，与 CI 阶段 6 日志、Docker Hub 展示口径一致。

## 1. 本次优化措施

### T-093 构建上下文与依赖缓存
- 新增 `.dockerignore`（上下文根 `campus-overflow-student/`），排除：
  `**/target/`、`**/node_modules/`、`**/dist/`、`**/*.tsbuildinfo`、`.git/`、`docs/`、
  `**/*.md`、`**/*.log`、`logs/`、`.env*`、编辑器目录。
- `backend.Dockerfile` 编译阶段改为两段式：
  1. 先拷贝全部 **28** 个 Maven 描述符（27 个子模块 + `backend/pom.xml` 根），
     执行 `dependency:go-offline` 预下载依赖；
  2. 再拷贝源码执行 `clean package`。
- 效果：仅修改 Java 源码时，依赖下载层命中 `CACHED`，不重新拉取 Maven 依赖；
  构建上下文从约 198 MB（含本地 `node_modules`）压到 **0.88 MB**（daemon 实测，见 §2.4）。

### T-094 jlink 自定义 JRE
- 三阶段构建：`build`（Maven 打包）→ `jre`（jdeps 分析 + jlink 裁剪）→ `runtime`（alpine + 裁剪 JRE）。
- jdeps 递归分析 fat jar 得出 JDK 模块集；叠加反射/加密/事务/HTTP 等兜底模块后去重，
  `jlink --strip-debug --no-header-files --no-man-pages --compress=2` 生成最小运行时。
- 运行时实测 **22 个模块**（18 项兜底 + jdeps 推出的 `java.base` / `java.logging` /
  `java.datatransfer` / `java.prefs`），全量 JDK 为 70+ 模块。
- 路线（方案 D12）：**jlink + alpine**，不使用 distroless——distroless 无 shell，
  与 compose 的 `wget` healthcheck 冲突；`wget` 在运行阶段显式保留。
- 运行阶段以非 root 用户 `app` 运行。

## 2. 体积实测（2026-12-10，main @ e6e5052 真实构建）

| 层 / 镜像 | 目标 | **实测（CONTENT SIZE，压缩）** | 实测（解压后） | 判定 |
|---|---|---|---|---|
| jlink 裁剪后 JRE 运行时层 | ≤ 70 MB | **40.3 MB** | 63.5 MB（容器内 `du -m /opt/jre` = 61 MiB） | 达成 |
| 后端最终镜像 | ≤ 110 MB | **116.7 MB** | 154.8 MB（层求和 / `du -x -m -s /` = 148 MiB） | **未达成，超 6.1%** |
| 构建上下文传输体积 | < 2 MB | **0.88 MB**（`transferring context: 882.86 kB`） | — | 达成 |

> 与 CI 数据一致：main @ `e6e50528` 的阶段 6 日志报 `backend 117 MB CONTENT SIZE / 271 MB DISK USAGE`，
> 与本机 116.7 MB 相差 0.3 MB，属两次构建的 jar 微量差异。

### 2.1 体积构成（同一镜像，两种口径）

| 组成层 | CONTENT SIZE（压缩） | 解压后 | 说明 |
|---|---|---|---|
| `app.jar`（fat jar） | **71.5 MB** | 79.6 MB（79,557,209 B） | 业务字节码 + `BOOT-INF/lib` 全部三方依赖；jar 本身即压缩包，压缩比接近 1 |
| `/opt/jre`（jlink 裁剪） | 40.3 MB | 63.5 MB | 22 个模块，已 `--strip-debug`、`--compress=2` |
| `alpine:3.20` 根文件系统 | 3.6 MB | 8.47 MB | 基础层 |
| `wget`（healthcheck 用） | 1.3 MB | 3.17 MB | 保留 shell 与 wget 的代价，换掉 distroless 所得 |
| 工作目录 / 日志目录 | < 0.01 MB | < 0.02 MB | — |
| **合计** | **116.7 MB** | **154.8 MB** | 目标按左列比较 |

结论：距 110 MB 目标差 **6.7 MB**。jar 一项占 CONTENT SIZE 的 61%，是体积主项。
可收口方向（按收益/风险排序，均需单独验证，本表不做未经证实的主张）：

1. 继续裁剪 JRE 模块（`java.desktop` 是 `java.beans.PropertyEditorSupport` 的硬依赖，去掉需改代码路径，风险高）；
2. 去掉 `wget`（约 1.3 MB 压缩）改用更轻的探测方式，或把 healthcheck 改走 JVM 内部端点，风险中；
3. 依赖瘦身（排除未使用 starter 的传递依赖），收益最大但影响功能面，需回归验证。

若只做 2 与 3 中的小项，预计可落至 108–112 MB，属"接近达标"而非结构性超标。

### 2.3 三处体积口径的换算关系（引用时须注明）

| 口径 | 取值命令 | 数值 | 含义 |
|---|---|---|---|
| **CONTENT SIZE**（推荐） | `docker images` 新版列 / `docker save` 归档 | **116.7 MB** | 压缩层总和，即拉取/传输体积，与 Docker Hub、CI 日志一致 |
| 解压后内容 | 层求和 / 容器内 `du -x -m -s /` | 154.8 MB | 单份解压文件合计 |
| DISK USAGE | `docker images` 新版列 | 271 MB | **压缩 blob + 解压快照两份之和**（116.7 + 154.8 ≈ 271.5），是本机磁盘占用，不是镜像大小 |

学习点：Docker 28 起 `docker images` 把原来的单列 SIZE 拆成 `DISK USAGE` 与 `CONTENT SIZE`，
而 containerd 镜像存储同时保留压缩 blob 与解压快照，故 DISK USAGE ≈ 两者之和。
**引用体积时必须写明口径，"271 MB" 不是镜像体积。**

### 2.4 依赖层缓存：冷/热对比

| 轮次 | 命令 | 结果 |
|---|---|---|
| 冷构建 | `docker build --no-cache` | 依赖预下载层 `mvn dependency:go-offline` 耗时 **781.8 s**（约 13 分钟），随后因 `hibernate-core` 下载被截断失败（`Premature end of Content-Length delimited message body`），终止于 31/33 步 |
| 缓存全命中 | `docker build`（同上下文、同参数） | **33 秒**完成，**34/34 步全部 CACHED**，产物层结构与缓存前一致 |

数据表明 T-093 的层缓存设计有效：源码未变时整条链路 33 秒复现，而依赖下载独占 13 分钟。
同时暴露一个健壮性问题：`dependency:go-offline` 是单层一次性网络操作，**一次传输抖动即整镜像构建失败**，
建议加 Maven 重试参数（`-Dmaven.wagon.http.retryHandler.count=3`）或改用 `--mount=type=cache` 挂载本地仓库，
此项另开 issue 跟踪，不并入本次证据补充。

## 3. 测量与回填命令

在上下文根 `campus-overflow-student/` 的上一层目录执行：

```bash
CTX=campus-overflow-student

# 1) 构建上下文体积：日志 "#N transferring context: <N>" 即全量传输量（须 --no-cache）
docker build --no-cache --progress=plain -f $CTX/deploy/backend.Dockerfile -t co-measure:main $CTX

# 2) 体积：CONTENT SIZE 与 DISK USAGE 一次取全（Docker 28+）
docker images co-measure

# 3) 解压后内容与分层体积（交叉核对）
docker run --rm --entrypoint sh co-measure:main -c 'du -x -m -s /; du -m -s /opt/jre; stat -c %s /app/app.jar'

# 4) 逐层压缩体积（用于 §2.1 构成表）
docker save co-measure:main -o /tmp/img.tar && tar -tvf /tmp/img.tar | awk '{printf "%.1f MB %s\n", $3/1e6, $NF}' | sort -rn

# 5) 依赖层缓存命中：同参数连续两次构建，第二次应出现 34 步 CACHED
docker build --progress=plain -f $CTX/deploy/backend.Dockerfile -t co-measure:main $CTX
```

## 4. 回填记录

| 日期 | 镜像 tag / sha | CONTENT SIZE | DISK USAGE | jlink JRE 层 | 上下文体积 | 依赖层 CACHED | 记录人 |
|---|---|---|---|---|---|---|---|
| 2026-12-03 | 646ae63（本地静态核算） | — | — | — | 0.99 MB（静态） | — | 江思达 |
| 2026-12-10 | main @ `e6e50528`（CI run 48446017463） | 117 MB | 271 MB | 未采集 | 993 B | 命中 | 左焱之（Flagg32） |
| 2026-12-10 | main @ e6e5052 → `co-measure:main`（本机复现） | **116.7 MB** | 271 MB | **40.3 MB / 解压 63.5 MB** | **0.88 MB** | 34/34，33 s | 江思达 |

对比口径同一（解压体积）：优化前 `campus-overflow-backend:latest`（2026-12-08 构建，未 jlink）378.8 MB
→ 优化后 154.8 MB，**下降 59.1%**；压缩口径下，jlink 层由完整 JDK 镜像的基础层降至 40.3 MB，
是主要贡献项。

## 5. 局限与待确认

- jdeps 对 Spring Boot fat jar 内 `BOOT-INF/lib` 嵌套 jar 解析不全，已用兜底模块补齐；
  若运行期出现 `ClassNotFound` / `NoClassDefFoundError`，需按堆栈在兜底模块清单中补充对应 JDK 模块后重建。
  `java.desktop` 即此类：缺失时容器启动即退，仅靠构建通过无法暴露。
- 本次实测平台 `linux/amd64`，与 CI（`ubuntu-latest`）一致；多架构（`arm64`）未测，
  jlink 需在目标架构重跑，体积会有差异。
- 目标 `≤ 110 MB` 未达成（116.7 MB，超 6.1%），收口方向见 §2.1；后续若做依赖瘦身或去 `wget`，
  按 §3 命令重测并追加一行记录，不改历史行。
- `dependency:go-offline` 无重试（§2.4）属工具链问题，另行开 issue，不由本证据文件收口。
