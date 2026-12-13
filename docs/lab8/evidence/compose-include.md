# 根入口 `docker-compose.yml` 解析验证（P1-7）

## 目的

证明根入口只有一条编排，且 `include:` 能被真实解析——不是「写两行就算完成」的声明。
对应缺口 P1-7：根 `docker-compose.yml` 与 `deploy/` 两套定义冲突（库名、账号、端口都不同）。

## 改动

```yaml
# campus-overflow-student/docker-compose.yml
include:
  - deploy/docker-compose.yml
```

根入口不再自带 `mysql` / `redis` 定义，库名、账号、端口全部由 `deploy/docker-compose.yml` 单点决定。
`include` 需要 Docker Compose ≥ 2.20。

## 验证环境

| 项 | 值 |
| --- | --- |
| 执行机 | 开发机（Windows + Docker Desktop） |
| Compose 版本 | `v5.7.0` |
| 工作目录 | `campus-overflow-student/` |
| 执行时间 | 2026-12-13 |

## 命令与输出

```console
$ docker compose config --quiet
$ echo $?
0
```

`--quiet` 无输出且退出 0 = 合并后的配置合法。

```console
$ docker compose config --services
mysql
redis
backend
web

$ docker compose config --profiles
observability
```

四项核心服务与 `observability` profile 全部能从根入口解析出来，说明 `include` 已生效；
若 `include` 未被识别，`--services` 会输出空或报 `additional property include is not allowed`。

## 与 `--profile observability`、`.env.example` 的关系

- `--profile observability`：`prometheus` / `alertmanager` / `grafana` 三个服务在 `deploy/docker-compose.yml`
  里带 `profiles: ["observability"]`，默认不启动；`docker compose --profile observability up -d` 从根入口执行等价于
  原来在 `deploy/` 下执行，无需再写 `-f deploy/docker-compose.yml`。
- `.env.example`：`deploy/.env.example` 是变量契约，`deploy/docker-compose.yml` 通过 `env_file` / `${VAR:-默认}`
  读取 `deploy/.env`。根入口 include 之后仍然只认 `deploy/.env`，变量只有一个来源，不再出现「根目录一份 .env、
  deploy 目录一份 .env」的双份漂移。
