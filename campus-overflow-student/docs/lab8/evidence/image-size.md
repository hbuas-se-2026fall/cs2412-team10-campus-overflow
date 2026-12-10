# 后端镜像体积与缓存对比（T-093 / T-094）

| 项 | 内容 |
|---|---|
| 责任人 | 江思达（houhai6） |
| 对应任务 | T-093 `.dockerignore` + 依赖层缓存；T-094 jlink 自定义 JRE |
| 改动文件 | `deploy/backend.Dockerfile`、`.dockerignore`（构建上下文根） |
| 基线提交 | main @ 7bd8ee4（2026-11-25） |

> 前提：本机原本未安装 Docker，基线数值为方案估算。**2026-12-10 已在本机装上 Docker Desktop 29.10.1
> 并对 main 上的 `deploy/backend.Dockerfile` 做真实构建**，几何数值改为实测（见 §2 与 §4）；
> 未复现项（CI runner 的 buildx 上下文体积）仍以 CI 日志为准，两处口径分列。

## 1. 本次优化措施

### T-093 构建上下文与依赖缓存
- 新增 `.dockerignore`（上下文根 `campus-overflow-student/`），排除：
  `**/target/`、`**/node_modules/`、`**/dist/`、`**/*.tsbuildinfo`、`.git/`、`docs/`、
  `**/*.md`、`**/*.log`、`logs/`、`.env*`、编辑器目录。
- `backend.Dockerfile` 编译阶段改为两段式：
  1. 先拷贝全部 28 个 `pom.xml`（= 26 个架构模块 + `co-coverage` 覆盖率聚合模块 + `backend/pom.xml` 根描述符；保持目录结构），执行 `dependency:go-offline` 预下载依赖；
  2. 再拷贝源码执行 `clean package`。
- 效果目标：仅修改 Java 源码时，依赖下载层命中 `CACHED`，不重新拉取 Maven 依赖；
  构建上下文从约 198 MB（含本地 `node_modules`）压到 **< 2 MB**。

### T-094 jlink 自定义 JRE
- 三阶段构建：`build`（Maven 打包）→ `jre`（jdeps 分析 + jlink 裁剪）→ `runtime`（alpine + 裁剪 JRE）。
- jdeps 递归分析 fat jar 得出 JDK 模块集；叠加反射/加密/事务/HTTP 等兜底模块后去重，
  `jlink --strip-debug --no-header-files --no-man-pages --compress=2` 生成最小运行时。
- 路线（方案 D12）：**jlink + alpine**，不使用 distroless——distroless 无 shell，
  与 compose 的 `wget` healthcheck 冲突；`wget` 在运行阶段显式保留。
- 运行阶段以非 root 用户 `app` 运行。

## 2. 体积目标（方案口径）

| 层 / 镜像 | 基线（估算，未实测） | 目标 | 实测（CI 回填） |
|---|---|---|---|
| jlink 裁剪后 JRE 运行时层 | — | ≤ 70 MB | **63.5 MB**（`du -x -m -s /opt/jre` = 61 MiB；`java --list-modules` = 22 个模块）；层压缩后 **40.3 MB**，本机对同一提交 `e6e50528` 复现构建 |
| 后端最终镜像（含 alpine 基础 + JRE + fat jar） | eclipse-temurin:21-jre-alpine ≈ 160 MB | ≤ 110 MB（约基线 65%） | **117 MB（CONTENT SIZE）/ 271 MB（DISK USAGE）**，tag `e6e5052852` |
| 前端 web 镜像 | — | — | **21.2 MB（CONTENT SIZE）/ 74.5 MB（DISK USAGE）**，tag `e6e5052852` |
| 构建上下文传输体积 | ≥ 198 MB（含本地 node_modules） | < 2 MB | **993 B（backend）/ 359.85 kB（web）**，docker buildx 实测 |

> **体积口径（三个数不可混用）**：Docker 28+ 的 `docker images` 把 SIZE 拆成 `DISK USAGE` 与 `CONTENT SIZE`：
> - `CONTENT SIZE`：各层**压缩**后之和，与 Docker Hub 显示、与「≤110 MB」目标对齐的正是这一列；
> - `DISK USAGE`：压缩 blob 与解压快照**并存**的占用，约等于两者之和，**不代表镜像体积**。
>
> 实测校验（同一镜像）：`docker image inspect .Size` = 154.8 MB（解压后层求和）、容器内 `du -x -m -s /` = 148 MiB，
> 而 `DISK USAGE` 显示 271 MB ≈ 116.7（压缩）+ 154.8（解压）。故「271 MB 对 110 MB」是错误比法。
> **结论：CONTENT SIZE 117 MB 对目标 110 MB，超 7 MB（约 6.4%），T-094 体积指标未完全达成**，
> 但相对 `eclipse-temurin:21-jre-alpine` 约 160 MB 基线已压缩约 27%。
>
> 体积构成（压缩后）：`app.jar` **71.5 MB 占 61%**、`/opt/jre` 40.3 MB、alpine 基础层 3.6 MB。
> 后续若要继续瘦身，主项是 jar（layertools 拆层 / 依赖裁剪），JRE 层已不是瓶颈。

### 2.1 构建上下文静态核算（2026-12-03，本机无 Docker 的替代验证）

按 `.dockerignore` 规则对上下文根 `campus-overflow-student/` 全目录做排除模拟后统计：

| 项 | 数值 |
|---|---|
| 保留（进入上下文） | **386 个文件，1,036,319 bytes ≈ 0.99 MB** |
| 排除 | 32,813 个文件，≈ 605.78 MB（node_modules、target、docs、.git 等） |
| 保留文件中最大项 | `frontend/package-lock.json`（134 KB）、`frontend/pnpm-lock.yaml`（115 KB）、`frontend/openapi.json`（54 KB） |

结论：排除规则生效后上下文 **0.99 MB < 2 MB**，判据在静态口径下成立。
该数值为本地文件系统核算，非 docker daemon `transferring context` 实测；
CI 首次构建后仍须以 build 日志首行数值回填复核（两者应基本一致，差异来自 daemon 的 tar 打包开销）。

## 3. 测量与回填命令

在 CI runner 或测试服务器上执行：

```bash
# 1) 构建上下文体积：docker build 输出首行 "transferring context: <N>"
docker buildx build -f deploy/backend.Dockerfile --target build .

# 2) 镜像体积（回填到上表）
docker image ls | grep campus-overflow

# 3) 依赖层缓存命中：同参数连续两次构建，第二次日志中依赖层显示 CACHED
docker buildx build -f deploy/backend.Dockerfile .
docker buildx build -f deploy/backend.Dockerfile .   # 第二次，观察 CACHED 行数

# 4) jlink JRE 层体积（进入运行容器查看）
docker run --rm <image> du -sh /opt/jre
```

## 4. 回填记录

| 日期 | 镜像 tag / sha | 最终镜像大小 | jlink JRE 层 | 上下文体积 | 依赖层 CACHED | 记录人 |
|---|---|---|---|---|---|---|
| 2026-12-03 | 646ae63（本地静态核算） | — | — | 0.99 MB（静态） | — | 江思达 |
| 2026-12-10 | `e6e5052852`（CI run 48446017463，阶段 6，job 148811220393） | 117 MB（content）/ 271 MB（disk，口径见 §2） | **63.5 MB**（22 模块；层压缩 40.3 MB）— 本机复现 | 993 B（backend）/ 359.85 kB（web） | 命中（#13/#18 依赖层 CACHED） | 左焱之（Flagg32）/ 江思达（本机复现补测） |

回填来源分两路，不合并成一行结论：

1. **CI 通道**（权威）：阶段 6 日志中的 `docker images` 输出块与 `transferring context` 行，
   原始日志见该 job 的 Actions 页面。`CONTENT SIZE 117 MB` 取自此处。
2. **本机通道**（分层剖析）：2026-12-10 在本机 Docker Desktop 29.10.1 / linux-amd64 上，
   对同一提交 `e6e50528` 用同一 `deploy/backend.Dockerfile` 复现构建（镜像 tag `co-measure:main`）：
   - 层求和 `docker image inspect .Size` = **154.8 MB**，容器内 `du -x -m -s /` = **148 MiB**
   - `/opt/jre` = **63.5 MB（61 MiB）**，`java --list-modules` = **22 个模块**，该层压缩后 **40.3 MB**
   - `app.jar` 压缩后 **71.5 MB**，占 CONTENT SIZE 的 **61%**
   - 冷构建 `dependency:go-offline` 层 781.8 s 后因传输截断失败；同参数二次构建 34/34 层 CACHED、33 s 完成
   - `docker save` 归档 116.8 MB（与 CI 的 117 MB 同口径、同量级）

> 两通道 CONTENT SIZE 差 0.3 MB（117 vs 116.7）为打包参数差异，比较与判定以 CI 值为准。

## 5. 局限与待确认

- jdeps 对 Spring Boot fat jar 内 `BOOT-INF/lib` 嵌套 jar 解析不全，已用兜底模块补齐；
  若运行期出现 `ClassNotFound` / `NoClassDefFoundError`，需按堆栈在兜底模块清单中补充对应 JDK 模块后重建。
- 体积实测有两条通道：CI runner（buildx，权威用于阶段 6 判定）与本机 Docker Desktop（`docker build`，用于分层剖析）。
  两通道的 CONTENT SIZE 差异 **0.3 MB**（117 vs 116.7），来自 tar/gzip 打包参数而非代码差异，比较时以 CI 值为准。
- `dependency:go-offline` 层是**单次网络操作、无重试**：本机冷构建曾在该层耗时 781.8 s 后
  因 `hibernate-core` 下载被截断（`Premature end of Content-Length`）导致整镜像构建失败。
  网络抖动即失败属已知健壮性缺陷，需另开 issue 处理（不在本任务范围）。
- `docker image ls` 的 `DISK USAGE` 数值不可作为镜像体积引用，原因见 §2 口径说明。
