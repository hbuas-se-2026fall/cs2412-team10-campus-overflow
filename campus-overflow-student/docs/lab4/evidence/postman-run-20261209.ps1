# Lab 4 · Postman 运行证据复现脚本（2026-12-09）
# 用途：在无 Postman GUI 的环境下，用命令行复刻集合中的三步请求，得到等价的运行证据。
# 前置：后端已启动（http://localhost:8080），MySQL / Redis 可用。
# 运行：pwsh -File postman-run-20261209.ps1
# 注意：CSRF 请求头必须使用 XSRF-TOKEN Cookie 的原始值（响应体中的 token 是 BREACH 掩码值）。

$ErrorActionPreference = 'Continue'
$base = 'http://localhost:8080'

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

# 1) 获取 CSRF Token（同时写入 XSRF-TOKEN Cookie）
$csrf = Invoke-RestMethod "$base/api/v1/auth/csrf" -WebSession $session -TimeoutSec 15
$cookie = $session.Cookies.GetCookies($base) | Where-Object { $_.Name -eq 'XSRF-TOKEN' }
$xsrf = $cookie.Value
Write-Host "[1] GET /api/v1/auth/csrf -> cookie XSRF-TOKEN=" $xsrf.Substring(0, 8) "..."

# 2) 注册测试账号（空库无种子账号时才需要；已存在会返回 409）
$regBody = @{
  username    = '2023001'
  displayName = '江思达'
  email       = '2023001@hbuas.edu.cn'
  password    = 'Campus2026'
  college     = '计算机学院'
  className   = '计科2401'
} | ConvertTo-Json
$reg = Invoke-WebRequest "$base/api/v1/auth/register" -Method Post -WebSession $session `
  -Headers @{ 'X-XSRF-TOKEN' = $xsrf } -ContentType 'application/json; charset=utf-8' `
  -Body ([System.Text.Encoding]::UTF8.GetBytes($regBody)) -SkipHttpErrorCheck
Write-Host "[2] POST /api/v1/auth/register ->" ([int]$reg.StatusCode) ([System.Text.Encoding]::UTF8.GetString($reg.RawContentStream.ToArray()))

# 3) 登录（会话写入 HttpOnly Cookie）
$loginBody = @{ username = '2023001'; password = 'Campus2026' } | ConvertTo-Json
$login = Invoke-WebRequest "$base/api/v1/auth/login" -Method Post -WebSession $session `
  -Headers @{ 'X-XSRF-TOKEN' = $xsrf } -ContentType 'application/json; charset=utf-8' `
  -Body ([System.Text.Encoding]::UTF8.GetBytes($loginBody)) -SkipHttpErrorCheck
Write-Host "[3] POST /api/v1/auth/login ->" ([int]$login.StatusCode) ([System.Text.Encoding]::UTF8.GetString($login.RawContentStream.ToArray()))

# 4) 发布问题（成功用例，期望 201 + questionId）
$qBody = @{
  courseId = 1
  title    = '红黑树插入后为什么必须旋转？'
  body     = '仅靠变色为什么无法恢复平衡？希望有一个直观的解释，最好能给出一个反例。'
  tags     = @('数据结构', '红黑树')
} | ConvertTo-Json -Depth 5
$q = Invoke-WebRequest "$base/api/v1/questions" -Method Post -WebSession $session `
  -Headers @{ 'X-XSRF-TOKEN' = $xsrf } -ContentType 'application/json; charset=utf-8' `
  -Body ([System.Text.Encoding]::UTF8.GetBytes($qBody)) -SkipHttpErrorCheck
Write-Host "[4] POST /api/v1/questions ->" ([int]$q.StatusCode) ([System.Text.Encoding]::UTF8.GetString($q.RawContentStream.ToArray()))

# 5) 列表检索（期望 total>=1 且包含刚发布的问题）
$list = Invoke-WebRequest "$base/api/v1/questions?page=1&size=20" -WebSession $session -SkipHttpErrorCheck
Write-Host "[5] GET /api/v1/questions ->" ([int]$list.StatusCode) ([System.Text.Encoding]::UTF8.GetString($list.RawContentStream.ToArray()))
