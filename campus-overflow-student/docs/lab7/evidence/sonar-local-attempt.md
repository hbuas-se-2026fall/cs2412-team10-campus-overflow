# SonarQube 本机便携部署实测记录（2026-12-09）

对应 `README.md` 5.1 节路径 A 的执行结论：**本机不可行，已排除**。本文留痕，供评审核验"为何首扫未在本机完成"。

## 1. 已完成的准备

| 项目 | 结果 |
| --- | --- |
| PostgreSQL 17.5 Windows x64 便携包 | 已下载完成 321.8 MB，SHA256 `795196df1b2855fd0c7fb52629c6cc16…` |
| SonarQube Community Build 25.12.0.117093 | 已下载完成 897.5 MB，SHA256 `09215f6f6a56db484946e4355c9801fa…`，zip 结构校验通过（824 条目，含 `conf/sonar.properties` 与 `bin/*/StartSonar.bat`） |
| 端口 | 9000 / 5432 / 3307 / 6379 均空闲 |
| 磁盘 | C 151.8 GB / D 49.9 GB / E 43.0 GB 空闲 |
| JDK | 21.0.10 可用（SonarQube 25.x 要求 21+） |

介质已就绪，换到有 Docker 的机器或学院服务器可直接复用，无需重新下载。

## 2. 失败现象

`initdb` 在 bootstrap 阶段即退出，三个不同目录复现同一错误：

```
FATAL:  could not remove old lock file "postmaster.pid": Permission denied
HINT:   The file seems accidentally left over, but it could not be removed.
        Please delete the file and try again.
```

| 尝试 | 数据目录 | 启动方式 | 结果 |
| --- | --- | --- | --- |
| 1 | `%TEMP%\sonar\pgdata` | Python 子进程直接调用 | rc=1，同上错误 |
| 2 | `D:\marvis-sonar\pgdata` | Python 子进程直接调用 | rc=1，同上错误 |
| 3 | `%LOCALAPPDATA%\marvis-pg\pgdata` | PowerShell 直接调用 | rc=1，同上错误 |

失败后 `pgdata` 内 `PG_VERSION` 存在但 `global/pg_control` 缺失，数据目录未初始化完成；`pg_ctl start` 随即报"其他服务器进程可能在运行"，`psql` 连接 127.0.0.1:5432 返回 Connection refused（端口无监听、无 postgres 进程）。

## 3. 排查结论

- 目录 ACL 正常：`Authenticated Users` 具备 `(M)` 修改权限，同级目录内自建文件可正常创建、改名；
- 残留 `postmaster.pid` 已做改名隔离，重新初始化仍复现，说明不是"上一次残留"导致；
- 更换盘符、更换启动通道（Python 子进程 / PowerShell / WMI 脱离父进程）均无效。

因此判定为**本机运行环境对 PostgreSQL 进程创建与清理进程锁文件的安全拦截**，不是配置错误，也不是介质损坏。PostgreSQL 起不来，SonarQube 25.x（已不支持内置数据库与 MySQL）就没有可用后端，本机首扫无法进行。

## 4. 结论与下一步

路径 A 关闭，剩余路径：

- **B**：装 Docker Desktop（需管理员 + WSL2 + 重启），`docker compose -f deploy/sonar/docker-compose.sonar.yml up -d`；
- **C**：学院服务器或队友已装 Docker 的机器执行 `scripts/lab7/sonar-bootstrap.ps1`，扫完回传 `sonar-dashboard.png` 与 `sonar-scan.log`。

两条路径的产出物一致，回传后 5.1 节即销项。
