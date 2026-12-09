# 后端镜像体积与缓存对比（T-093 / T-094）

| 项 | 内容 |
|---|---|
| 责任人 | 江思达（houhai6） |
| 对应任务 | T-093 `.dockerignore` + 依赖层缓存；T-094 jlink 自定义 JRE |
| 改动文件 | `deploy/backend.Dockerfile`、`.dockerignore`（构建上下文根） |
| 基线提交 | main @ 7bd8ee4（2026-11-25） |

> 前提：本机未安装 Docker（`docker --version` 不可用），镜像从未在本地构建过。
> 下表中的**实测体积需在 CI images job 首次构建成功后，用 `docker image ls` 回填**；
> 基线数值为方案按官方镜像公开数据的估算，不作为评分实测值（见方案表 2 与风险表）。

## 1. 本次优化措施

### T-093 构建上下文与依赖缓存
- 新增 `.dockerignore`（上下文根 `campus-overflow-student/`），排除：
  `**/target/`、`**/node_modules/`、`**/dist/`、`**/*.tsbuildinfo`、`.git/`、`docs/`、
  `**/*.md`、`**/*.log`、`logs/`、`.env*`、编辑器目录。
- `backend.Dockerfile` 编译阶段改为两段式：
  1. 先拷贝全部 27 个 `pom.xml`（保持目录结构），执行 `dependency:go-offline` 预下载依赖；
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
| jlink 裁剪后 JRE 运行时层 | — | ≤ 70 MB | _待回填_ |
| 后端最终镜像（含 alpine 基础 + JRE + fat jar） | eclipse-temurin:21-jre-alpine ≈ 160 MB | ≤ 110 MB（约基线 65%） | _待回填_ |
| 构建上下文传输体积 | ≥ 198 MB（含本地 node_modules） | < 2 MB | **0.99 MB**（本地静态核算，见 §2.1；daemon 实测待 CI 回填） |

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

> **CI 已自动化**：`.github/workflows/ci.yml` 的 `images` job 在 `docker build` 之后新增
> 「测量并输出镜像体积（证据回填用）」步骤，会打印两个镜像的 `docker image ls` 尺寸、
> `docker image inspect` 精确字节数（附 MiB 换算）以及后端镜像 `/opt/jre` 的体积，
> 并写入该次 Run 的 Job Summary。main 分支每次 push 触发后，直接取该步骤输出填入下表即可，
> 无需本地安装 Docker。

## 4. 回填记录

| 日期 | 镜像 tag / sha | 最终镜像大小 | jlink JRE 层 | 上下文体积 | 依赖层 CACHED | 记录人 |
|---|---|---|---|---|---|---|
| 2026-12-03 | 646ae63（本地静态核算） | — | — | 0.99 MB（静态） | — | 江思达 |
| _待 CI 首次构建_ | — | — | — | — | — | — |

## 5. 局限与待确认

- jdeps 对 Spring Boot fat jar 内 `BOOT-INF/lib` 嵌套 jar 解析不全，已用兜底模块补齐；
  若运行期出现 `ClassNotFound` / `NoClassDefFoundError`，需按堆栈在兜底模块清单中补充对应 JDK 模块后重建。
- 体积实测依赖 CI 构建通道（本机无 Docker）；首次 CI 构建后须回填本表，不得沿用估算值。
