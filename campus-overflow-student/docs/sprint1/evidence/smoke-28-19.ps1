# 主链路 28 条 + 角色链路 19 条冒烟（江思达 / 2026-12-10）
# 依赖：后端 8080 + 全新库 campus_overflow_smoke（Flyway + DemoDataSeeder 已建数据）
$ErrorActionPreference = 'Continue'
$base = 'http://127.0.0.1:8080/api'
$rows = [System.Collections.Generic.List[object]]::new()

function New-Client([string]$user, [string]$pass) {
    $s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    Invoke-RestMethod "$base/v1/auth/csrf" -WebSession $s | Out-Null
    $tok = $s.Cookies.GetCookies([uri]$base)['XSRF-TOKEN'].Value
    if ($user) {
        Invoke-RestMethod "$base/v1/auth/login" -Method Post -WebSession $s -Headers @{'X-XSRF-TOKEN' = $tok} `
            -ContentType 'application/json' -Body (@{username = $user; password = $pass} | ConvertTo-Json) | Out-Null
    }
    [pscustomobject]@{ Session = $s; Token = $tok }
}

function Invoke-Case([string]$id, [string]$name, [string]$method, [string]$path, $client, $body, [int]$expect, [switch]$noCsrf) {
    # PowerShell 会把上一次 -Headers 持久化进 WebSession，故每次先清空，避免“缺 CSRF 头”用例被历史头污染
    if ($client) { $client.Session.Headers.Clear() }
    $p = @{ Uri = "$base$path"; Method = $method; WebSession = $client.Session; SkipHttpErrorCheck = $true; TimeoutSec = 20 }
    if ($client -and -not $noCsrf) { $p.Headers = @{'X-XSRF-TOKEN' = $client.Token} }
    if ($null -ne $body) { $p.ContentType = 'application/json'; $p.Body = ($body | ConvertTo-Json -Depth 6 -Compress) }
    try { $r = Invoke-WebRequest @p } catch { $r = $_.Exception.Response }
    $code = [int]$r.StatusCode
    $text = ''
    try { $text = ($r.Content -join '') } catch { }
    $rows.Add([pscustomobject]@{
            Id = $id; Name = $name; Method = $method; Path = $path; Expect = $expect; Actual = $code
            Ok = ($code -eq $expect); Body = ($text -replace '\s+', ' ').Substring(0, [Math]::Min(120, ($text -replace '\s+', ' ').Length))
        })
    if ($code -ne $expect) { Write-Host "  !! $id 期望 $expect 实际 $code  $name" -ForegroundColor Yellow }
    return $r
}

$anon = New-Client $null $null
$ming = New-Client '2023001' 'Campus2026'
$hong = New-Client '2023002' 'Campus2026'
$gang = New-Client '2023003' 'Campus2026'
$teacher = New-Client 'T2001' 'Campus2026'
$ta = New-Client 'TA3001' 'Campus2026'
$admin = New-Client 'admin01' 'Campus2026'

$stamp = Get-Date -Format 'HHmmss'
$newUser = "smk$stamp"
$newStaff = "S$stamp"

Write-Host '=== 主链路 28 条 ==='
Invoke-Case 'M01' '获取 CSRF Token' 'GET' '/v1/auth/csrf' $anon $null 200 | Out-Null
Invoke-Case 'M02' '新用户注册' 'POST' '/v1/auth/register' $anon @{ username = $newUser; displayName = '冒烟新同学'; email = "$newUser@campus.edu.cn"; password = 'Campus2026'; college = '计算机工程学院'; className = '计科2303' } 201 | Out-Null
$fresh = New-Client $null $null
Invoke-Case 'M03' '新用户登录' 'POST' '/v1/auth/login' $fresh @{ username = $newUser; password = 'Campus2026' } 200 | Out-Null
Invoke-Case 'M04' '查询当前登录用户' 'GET' '/v1/auth/me' $fresh $null 200 | Out-Null
Invoke-Case 'M05' '问题列表分页' 'GET' '/v1/questions?page=1&size=10' $ming $null 200 | Out-Null
$r = Invoke-Case 'M06' '发帖' 'POST' '/v1/questions' $ming @{ courseId = 1; title = "冒烟验证帖 $stamp：Spring 事务传播为什么要用 REQUIRES_NEW"; body = '用于最终回归冒烟的真实发帖，验证写入、检索、通知全链路。'; tags = @('java', '事务') } 201
$qid = ($r.Content | ConvertFrom-Json).id
Invoke-Case 'M07' '问题详情' 'GET' "/v1/questions/$qid" $ming $null 200 | Out-Null
Invoke-Case 'M08' '按课程过滤问题列表' 'GET' '/v1/questions?courseId=1&page=1&size=5' $ming $null 200 | Out-Null
$r = Invoke-Case 'M09' '提交回答' 'POST' "/v1/questions/$qid/answers" $hong @{ body = 'REQUIRES_NEW 会挂起外层事务并新开一个物理事务，两者不共享回滚边界。' } 201
$aid = ($r.Content | ConvertFrom-Json).id
Invoke-Case 'M10' '编辑自己的回答' 'PUT' "/v1/answers/$aid" $hong @{ body = 'REQUIRES_NEW 会挂起外层事务并新开物理事务；外层回滚不影响内层已提交结果。' } 204 | Out-Null
Invoke-Case 'M11' '给回答投票' 'PUT' '/v1/votes' $ming @{ targetType = 'ANSWER'; targetId = $aid; value = 1 } 200 | Out-Null
Invoke-Case 'M12' '给回答写评论' 'POST' '/v1/comments' $ming @{ targetType = 'ANSWER'; targetId = $aid; body = '这个解释比文档清楚。' } 201 | Out-Null
Invoke-Case 'M13' '全文检索' 'GET' '/v1/search/questions?q=%E7%BA%A2%E9%BB%91%E6%A0%91' $ming $null 200 | Out-Null
Invoke-Case 'M14' '相关问题推荐' 'GET' '/v1/questions/1/related' $ming $null 200 | Out-Null
Invoke-Case 'M15' '热门标签' 'GET' '/v1/tags/popular' $ming $null 200 | Out-Null
Invoke-Case 'M16' '积分排行榜' 'GET' '/v1/leaderboard' $ming $null 200 | Out-Null
Invoke-Case 'M17' '用户声望' 'GET' '/v1/users/4/reputation' $ming $null 200 | Out-Null
Invoke-Case 'M18' '用户声望流水' 'GET' '/v1/users/4/reputation/ledger' $ming $null 200 | Out-Null
Invoke-Case 'M19' '通知列表' 'GET' '/v1/notifications' $hong $null 200 | Out-Null
Invoke-Case 'M20' '未读通知计数' 'GET' '/v1/notifications/unread-count' $hong $null 200 | Out-Null
Invoke-Case 'M21' '采纳回答' 'PUT' "/v1/questions/$qid/accepted-answer" $teacher @{ answerId = $aid } 204 | Out-Null
$r = Invoke-Case 'M22' '采纳后通知再查询' 'GET' '/v1/notifications' $hong $null 200
$nid = ($r.Content | ConvertFrom-Json).items | Select-Object -First 1 -ExpandProperty id
Invoke-Case 'M23' '单条通知标记已读' 'POST' "/v1/notifications/$nid/read" $hong $null 204 | Out-Null
Invoke-Case 'M24' '全部标记已读' 'POST' '/v1/notifications/read-all' $hong $null 200 | Out-Null
Invoke-Case 'M25' '课程列表' 'GET' '/v1/courses' $ming $null 200 | Out-Null
Invoke-Case 'M26' '我参与的课程' 'GET' '/v1/courses/mine' $ming $null 200 | Out-Null
Invoke-Case 'M27' '加入课程' 'POST' '/v1/courses/1/join' $fresh $null 204 | Out-Null
Invoke-Case 'M28' '登出' 'POST' '/v1/auth/logout' $fresh $null 204 | Out-Null

Write-Host '=== 角色链路 19 条 ==='
Invoke-Case 'R01' '匿名可读问题列表' 'GET' '/v1/questions?page=1&size=5' $anon $null 200 | Out-Null
Invoke-Case 'R02' '匿名可读热门标签' 'GET' '/v1/tags/popular' $anon $null 200 | Out-Null
Invoke-Case 'R03' '匿名可读排行榜' 'GET' '/v1/leaderboard' $anon $null 200 | Out-Null
Invoke-Case 'R04' '匿名可读用户声望' 'GET' '/v1/users/4/reputation' $anon $null 200 | Out-Null
Invoke-Case 'R05' '匿名可读课程列表' 'GET' '/v1/courses' $anon $null 200 | Out-Null
Invoke-Case 'R06' '匿名可读课程成员' 'GET' '/v1/courses/1/members' $anon $null 200 | Out-Null
Invoke-Case 'R07' '匿名发帖被拒' 'POST' '/v1/questions' $anon @{ courseId = 1; title = '匿名不该发出来的帖子标题'; body = '匿名发帖应被 401 拦下。'; tags = @('java') } 401 | Out-Null
Invoke-Case 'R08' '匿名投票被拒' 'PUT' '/v1/votes' $anon @{ targetType = 'ANSWER'; targetId = $aid; value = 1 } 401 | Out-Null
Invoke-Case 'R09' '匿名评论被拒' 'POST' '/v1/comments' $anon @{ targetType = 'ANSWER'; targetId = $aid; body = '匿名评论应被拦。' } 401 | Out-Null
Invoke-Case 'R10' '匿名读通知被拒' 'GET' '/v1/notifications' $anon $null 401 | Out-Null
Invoke-Case 'R11' '学生读管理台被拒' 'GET' '/v1/admin/users' $ming $null 403 | Out-Null
Invoke-Case 'R12' '学生建员工被拒' 'POST' '/v1/admin/users' $ming @{ username = "X$stamp"; displayName = '越权员工'; email = "x$stamp@campus.edu.cn"; password = 'Campus2026'; role = 'TA' } 403 | Out-Null
Invoke-Case 'R13' '教师读管理台被拒' 'GET' '/v1/admin/users' $teacher $null 403 | Out-Null
Invoke-Case 'R14' '助教读管理台被拒' 'GET' '/v1/admin/users' $ta $null 403 | Out-Null
Invoke-Case 'R15' '学生改课程成员角色被拒' 'PUT' '/v1/courses/1/members/5' $ming @{ role = 'TA' } 403 | Out-Null
Invoke-Case 'R16' '管理员读管理台' 'GET' '/v1/admin/users' $admin $null 200 | Out-Null
$r = Invoke-Case 'R17' '管理员建员工' 'POST' '/v1/admin/users' $admin @{ username = $newStaff; displayName = '冒烟助教'; email = "$newStaff@campus.edu.cn"; password = 'Campus2026'; role = 'TA'; college = '计算机工程学院' } 201
$staffId = ($r.Content | ConvertFrom-Json).id
Invoke-Case 'R18' '管理员改角色' 'PUT' "/v1/admin/users/$staffId/role" $admin @{ role = 'TEACHER' } 204 | Out-Null
Invoke-Case 'R19' '缺 CSRF 头的写请求被拒' 'POST' '/v1/questions' $ming @{ courseId = 1; title = '缺 CSRF 头不该写进去的标题'; body = '缺 CSRF 头应 403。'; tags = @('java') } 403 -noCsrf | Out-Null

Write-Host '=== 附加负向 2 条 ==='
Invoke-Case 'N01' '重复学号注册冲突' 'POST' '/v1/auth/register' $anon @{ username = '2023001'; displayName = '重复学号'; email = 'dup@campus.edu.cn'; password = 'Campus2026' } 409 | Out-Null
Invoke-Case 'N02' '错误密码登录失败' 'POST' '/v1/auth/login' $anon @{ username = '2023001'; password = 'WrongPass2026' } 401 | Out-Null

$main = $rows | Where-Object { $_.Id -like 'M*' }
$role = $rows | Where-Object { $_.Id -like 'R*' }
$extra = $rows | Where-Object { $_.Id -like 'N*' }
$out = 'docs/sprint1/evidence/smoke-28-19-result.json'
$rows | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 $out
"主链路: $(($main | Where-Object Ok).Count)/$($main.Count)   角色链路: $(($role | Where-Object Ok).Count)/$($role.Count)   附加负向: $(($extra | Where-Object Ok).Count)/$($extra.Count)"
"结果: $((Resolve-Path $out).Path)"
