<#
.SYNOPSIS
  Lab7 T-067 SonarQube 首扫一键执行脚本（Docker 路线，对应 README 5.1 路径 B / C）。

.DESCRIPTION
  在任意已装 Docker 的机器上执行：起 PostgreSQL 17 + SonarQube Community Build 25.x，
  等待服务就绪后执行 mvn sonar:sonar，并提示截图与日志的归档位置。

.PARAMETER RepoPath
  campus-overflow 仓库根目录（其下应存在 backend/pom.xml）。

.PARAMETER Token
  SonarQube 用户令牌。首次使用需先登录 http://localhost:9000（admin/admin 会强制改密），
  在 My Account - Security 生成令牌后传入；不传则脚本停在"起服务"阶段并打印操作指引。

.EXAMPLE
  .\sonar-bootstrap.ps1 -RepoPath D:\work\campus-overflow-student -Token squ_xxxxxxxx
#>
param(
    [Parameter(Mandatory = $true)][string]$RepoPath,
    [string]$Token,
    [int]$WaitSeconds = 300
)

$ErrorActionPreference = "Stop"
$work = Join-Path ([System.IO.Path]::GetTempPath()) "sonar-bootstrap"
New-Item -ItemType Directory -Path $work -Force | Out-Null

# 1. 环境检查
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "未检测到 docker 命令。请先安装 Docker Desktop（路径 B），或改用学院服务器（路径 C）。"
}
docker info *> $null
if ($LASTEXITCODE -ne 0) { throw "Docker 守护进程未运行，请先启动 Docker Desktop 并等待其就绪。" }

$pom = Join-Path $RepoPath "backend\pom.xml"
if (-not (Test-Path $pom)) { throw "未找到 $pom，请用 -RepoPath 指向仓库根目录（含 backend/pom.xml 的那层）。" }

# 2. 生成 compose 并启动
$compose = Join-Path $work "docker-compose.sonar.yml"
@"
services:
  db:
    image: postgres:17
    environment:
      POSTGRES_USER: sonar
      POSTGRES_PASSWORD: sonar
      POSTGRES_DB: sonar
    volumes: [ "sonar_db:/var/lib/postgresql/data" ]
    healthcheck:
      test: [ "CMD-SHELL", "pg_isready -U sonar -d sonar" ]
      interval: 5s
      retries: 20
  sonarqube:
    image: sonarqube:25-community
    depends_on:
      db:
        condition: service_healthy
    environment:
      SONAR_JDBC_URL: jdbc:postgresql://db:5432/sonar
      SONAR_JDBC_USERNAME: sonar
      SONAR_JDBC_PASSWORD: sonar
    ports: [ "9000:9000" ]
    volumes: [ "sonar_data:/opt/sonarqube/data", "sonar_extensions:/opt/sonarqube/extensions" ]
volumes:
  sonar_db:
  sonar_data:
  sonar_extensions:
"@ | Out-File $compose -Encoding utf8

docker compose -f $compose up -d
if ($LASTEXITCODE -ne 0) { throw "docker compose up 失败，请检查镜像拉取网络。" }

# 3. 等待服务就绪
$deadline = (Get-Date).AddSeconds($WaitSeconds)
do {
    Start-Sleep -Seconds 5
    try {
        $r = Invoke-WebRequest -Uri "http://localhost:9000/api/system/status" -UseBasicParsing -TimeoutSec 5
        $status = ($r.Content | ConvertFrom-Json).status
    } catch { $status = "STARTING" }
    Write-Host ("[{0}] SonarQube 状态: {1}" -f (Get-Date -Format "HH:mm:ss"), $status)
} while ($status -ne "UP" -and (Get-Date) -lt $deadline)

if ($status -ne "UP") {
    throw "等待超时，SonarQube 未就绪。执行 docker compose -f `"$compose`" logs sonarqube 查看原因。"
}

if (-not $Token) {
    Write-Host ""
    Write-Host "SonarQube 已就绪：http://localhost:9000 （admin / admin，首次登录须改密）" -ForegroundColor Yellow
    Write-Host "请生成令牌后在 My Account - Security 复制，然后重跑：" -ForegroundColor Yellow
    Write-Host "  .\sonar-bootstrap.ps1 -RepoPath `"$RepoPath`" -Token <你的令牌>" -ForegroundColor Yellow
    exit 0
}

# 4. 执行首扫，两份证据直接落到证据目录
$evidence = Join-Path $RepoPath "docs\lab7\evidence"
New-Item -ItemType Directory -Path $evidence -Force | Out-Null
$scanLog = Join-Path $evidence "sonar-scan.log"

Push-Location (Join-Path $RepoPath "backend")
try {
    $env:SONAR_TOKEN = $Token
    # 覆盖率报告由 CI 的 jacoco 产出，若本地未执行过测试，先跑一次 mvn -B test 亦可
    & mvn -B -q sonar:sonar `
        "-Dsonar.host.url=http://localhost:9000" `
        "-Dsonar.projectKey=hbuas-se-2026fall_cs2412-team10-campus-overflow" `
        "-Dsonar.projectName=campus-overflow" `
        "-Dsonar.coverage.jacoco.xmlReportPaths=target/site/jacoco/jacoco.xml" `
        2>&1 | Tee-Object -FilePath $scanLog
    if ($LASTEXITCODE -ne 0) { throw "mvn sonar:sonar 失败，详见 $scanLog" }
} finally {
    Pop-Location
}

Write-Host ""
Write-Host "首扫完成，需人工补齐截图证据：" -ForegroundColor Green
Write-Host "  1) 打开 http://localhost:9000/dashboard?id=hbuas-se-2026fall_cs2412-team10-campus-overflow"
Write-Host "  2) 截图保存为 $evidence\sonar-dashboard.png（需含 Coverage / Bugs / Vulnerabilities / Quality Gate 四项）"
Write-Host "  3) 扫描日志已落盘：$scanLog"
Write-Host "  4) 收尾：docker compose -f `"$compose`" down"
