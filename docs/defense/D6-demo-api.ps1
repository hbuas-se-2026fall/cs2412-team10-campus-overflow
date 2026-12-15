<#
.SYNOPSIS
  D6 现场演示 · 接口演示脚本（第 5 步越权 403 / 第 6 步管理员下架 204）

.DESCRIPTION
  D6 剧本第 5、6 步需要展示「后端接口层」的权限拦截：
    -Action edit-as-stranger  ：以学生 B（默认 2023002 小红）身份尝试编辑学生 A 的问题
                                 → 预期 HTTP 403，code=QA-1007「只有作者或课程管理者可以操作该问题」
    -Action takedown-answer   ：以管理员（默认 admin01）身份下架一条违规回答
                                 → 预期 HTTP 204，普通用户刷新后不可见
  脚本不写数据库业务数据（越权请求会被后端拒绝；下架动作就是演示本身）。

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File docs\defense\D6-demo-api.ps1 -Action edit-as-stranger -QuestionId 23
  powershell -ExecutionPolicy Bypass -File docs\defense\D6-demo-api.ps1 -Action takedown-answer -AnswerId 6
#>
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('edit-as-stranger', 'takedown-answer')]
    [string]$Action,
    [long]$QuestionId = 0,
    [long]$AnswerId = 0,
    [string]$Base = 'http://localhost',
    [string]$StudentB = '2023002',
    [string]$Admin = 'admin01',
    [string]$Password = 'Campus2026'
)
$ErrorActionPreference = 'Stop'

function Get-Xsrf($sess) {
    ($sess.Cookies.GetCookies($Base) | Where-Object { $_.Name -eq 'XSRF-TOKEN' }).Value
}
function New-DemoSession([string]$username, [string]$pwd) {
    $s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    Invoke-WebRequest -Uri "$Base/api/v1/auth/csrf" -WebSession $s -UseBasicParsing | Out-Null
    $lr = Invoke-WebRequest -Uri "$Base/api/v1/auth/login" -WebSession $s -Method Post -UseBasicParsing `
        -ContentType 'application/json; charset=utf-8' -Headers @{ 'X-XSRF-TOKEN' = (Get-Xsrf $s) } `
        -Body (@{ username = $username; password = $pwd } | ConvertTo-Json)
    $login = [Text.Encoding]::UTF8.GetString($lr.RawContentStream.ToArray()) | ConvertFrom-Json
    Invoke-WebRequest -Uri "$Base/api/v1/auth/csrf" -WebSession $s -UseBasicParsing | Out-Null
    return @{ Session = $s; Xsrf = (Get-Xsrf $s); Me = $login }
}
# 统一的响应读取：成功与失败分支都按 UTF-8 解码服务器返回的 JSON（PowerShell 5.1 默认按 ISO-8859-1，会乱码）
function Send-Api($sess, [string]$method, [string]$path, $body) {
    $params = @{ Uri = "$Base$path"; WebSession = $sess.Session; Method = $method; UseBasicParsing = $true }
    if ($method -ne 'GET') { $params.Headers = @{ 'X-XSRF-TOKEN' = $sess.Xsrf } }
    if ($null -ne $body) {
        $params.Body = ($body | ConvertTo-Json -Depth 5)
        $params.ContentType = 'application/json; charset=utf-8'
    }
    try {
        $r = Invoke-WebRequest @params
        $text = ''
        if ($r.RawContentStream -and $r.RawContentStream.Length -gt 0) {
            $text = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
        }
        return @{ Status = [int]$r.StatusCode; Text = $text }
    } catch {
        $resp = $_.Exception.Response
        if ($null -eq $resp) { throw }
        $ms = New-Object IO.MemoryStream
        $resp.GetResponseStream().CopyTo($ms)
        return @{ Status = [int]$resp.StatusCode; Text = [Text.Encoding]::UTF8.GetString($ms.ToArray()) }
    }
}

if ($Action -eq 'edit-as-stranger') {
    if ($QuestionId -le 0) { Write-Host '缺少 -QuestionId（填第 2 步刚发布的问题编号）' -ForegroundColor Red; exit 2 }
    $b = New-DemoSession $StudentB $Password
    Write-Host "---- 第 5 步 · 越权编辑演示 ----"
    Write-Host "操作者：学生 B（账号 $StudentB，$($b.Me.displayName)）"
    Write-Host "请求：PUT $Base/api/v1/questions/$QuestionId"
    $q = 0
    try { $q = (Invoke-RestMethod -Uri "$Base/api/v1/questions/$QuestionId").id } catch { }
    $res = Send-Api $b 'PUT' "/api/v1/questions/$QuestionId" @{
        courseId = $null
        title = '【越权测试】被篡改后的标题'
        body = '这段内容不应被写入数据库（越权编辑测试正文）。'
        tags = @('java')
    }
    Write-Host "响应：HTTP $($res.Status)"
    if ($res.Text) { Write-Host $res.Text }
    if ($res.Status -eq 403 -and $res.Text -match 'QA-1007') {
        Write-Host '结果：越权编辑被拒绝，提示无权限（预期 403 / QA-1007）——演示成功' -ForegroundColor Green
    } else {
        Write-Host '结果：与预期不符（预期 403 / QA-1007），请检查账号与问题编号' -ForegroundColor Red
        exit 1
    }
    if ($q -gt 0) {
        $raw = Invoke-WebRequest -Uri "$Base/api/v1/questions/$QuestionId" -UseBasicParsing
        $after = [Text.Encoding]::UTF8.GetString($raw.RawContentStream.ToArray()) | ConvertFrom-Json
        Write-Host "校验：问题 #$QuestionId 当前标题 = $($after.title)（未被修改）"
    }
} elseif ($Action -eq 'takedown-answer') {
    if ($AnswerId -le 0) { Write-Host '缺少 -AnswerId（填待下架违规回答的编号）' -ForegroundColor Red; exit 2 }
    $a = New-DemoSession $Admin $Password
    Write-Host "---- 第 6 步 · 管理员下架违规回答演示 ----"
    Write-Host "操作者：管理员（账号 $Admin，$($a.Me.displayName)）"
    Write-Host "请求：DELETE $Base/api/v1/answers/$AnswerId"
    $res = Send-Api $a 'DELETE' "/api/v1/answers/$AnswerId" $null
    Write-Host "响应：HTTP $($res.Status)"
    if ($res.Text) { Write-Host $res.Text }
    if ($res.Status -eq 204) {
        Write-Host '结果：下架成功（预期 204）——请切回浏览器刷新素材问题页面，违规回答应已消失' -ForegroundColor Green
    } else {
        Write-Host '结果：下架未成功（预期 204）。若为 404，回答可能已被删除，请重跑 D6-prepare-data.ps1 重建素材' -ForegroundColor Red
        exit 1
    }
}
