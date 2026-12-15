<#
.SYNOPSIS
  D6 现场演示 · 预备数据脚本（答辩前 15 分钟执行）

.DESCRIPTION
  1) 若问题总数不足 20 条，则以 4 个预置账号（2023001 / 2023002 / 2023003 / T2001）
     通过真实接口补足到 20 条（满足模板 F 检查清单「不少于 20 个问题」）；
  2) 确保存在一条「演示素材」问题，其下有一条违规回答，供第 6 步「管理员下架」现场删除。
  脚本幂等：重复执行不会重复灌数据。需要栈已启动（http://localhost 可达）。

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File docs\defense\D6-prepare-data.ps1
  powershell -ExecutionPolicy Bypass -File docs\defense\D6-prepare-data.ps1 -Base http://localhost
#>
param(
    [string]$Base = 'http://localhost',
    [int]$Target = 20,
    [string]$Password = 'Campus2026'
)
$ErrorActionPreference = 'Stop'

function Get-Xsrf($sess) {
    ($sess.Cookies.GetCookies($Base) | Where-Object { $_.Name -eq 'XSRF-TOKEN' }).Value
}
function New-DemoSession([string]$username, [string]$password) {
    $s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    Invoke-WebRequest -Uri "$Base/api/v1/auth/csrf" -WebSession $s -UseBasicParsing | Out-Null
    $login = Invoke-RestMethod -Uri "$Base/api/v1/auth/login" -WebSession $s -Method Post `
        -ContentType 'application/json; charset=utf-8' -Headers @{ 'X-XSRF-TOKEN' = (Get-Xsrf $s) } `
        -Body (@{ username = $username; password = $password } | ConvertTo-Json)
    Invoke-WebRequest -Uri "$Base/api/v1/auth/csrf" -WebSession $s -UseBasicParsing | Out-Null
    return @{ Session = $s; Xsrf = (Get-Xsrf $s); Me = $login }
}
function Invoke-Demo($sess, [string]$method, [string]$path, $payload) {
    $params = @{ Uri = "$Base$path"; WebSession = $sess.Session; Method = $method; UseBasicParsing = $true }
    if ($method -ne 'GET') { $params.Headers = @{ 'X-XSRF-TOKEN' = $sess.Xsrf } }
    if ($null -ne $payload) {
        $params.Body = ($payload | ConvertTo-Json -Depth 5)
        $params.ContentType = 'application/json; charset=utf-8'
    }
    return Invoke-RestMethod @params
}
# PowerShell 5.1 的 Invoke-RestMethod 对无 charset 的 JSON 响应会按 ISO-8859-1 解码，
# 中文会变乱码导致标题比对失败；这里显式按 UTF-8 读取原始字节再解析。
function Get-Json([string]$path) {
    $r = Invoke-WebRequest -Uri "$Base$path" -UseBasicParsing
    $txt = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
    return ($txt | ConvertFrom-Json)
}

$sessions = @{}
function Get-Session([string]$u) {
    if (-not $sessions.ContainsKey($u)) { $sessions[$u] = New-DemoSession $u $Password }
    return $sessions[$u]
}

# ---------- 0. 健康检查 ----------
try {
    $h = Invoke-RestMethod -Uri "$Base/actuator/health" -TimeoutSec 5
} catch {
    Write-Host "错误：$Base 不可达，请先启动全栈（docker compose up -d）。" -ForegroundColor Red
    exit 1
}
if ($h.status -ne 'UP') { Write-Host "错误：健康检查状态为 $($h.status)" -ForegroundColor Red; exit 1 }

# ---------- 1. 素材问题 + 违规回答（始终确保存在） ----------
$materialTitle = '演示素材：此问题下有一条待下架的违规回答'
$all = (Get-Json '/api/v1/questions?page=1&size=50').items
$mat = $all | Where-Object { $_.title -eq $materialTitle } | Select-Object -First 1
if (-not $mat) {
    $matId = (Invoke-Demo (Get-Session '2023003') 'POST' '/api/v1/questions' @{
        courseId = 1; title = $materialTitle
        body = '这是为现场演示准备的素材问题。问题下面有一条违规广告回答，由管理员在演示第 6 步下架。'
        tags = @('测试')
    }).id
    Write-Host "已创建素材问题 #$matId"
} else {
    $matId = $mat.id
}

$detail = Get-Json "/api/v1/questions/$matId"
$bad = $detail.answers | Where-Object { $_.body -like '*违规广告*' } | Select-Object -First 1
if (-not $bad) {
    $badId = (Invoke-Demo (Get-Session '2023002') 'POST' "/api/v1/questions/$matId/answers" @{
        body = '【违规广告】加我微信代写作业、代考，价格私聊。'
    }).id
    Write-Host "已创建违规回答 #$badId"
} else {
    $badId = $bad.id
}

# ---------- 2. 补足问题到 $Target ----------
$total = [int](Get-Json '/api/v1/questions?page=1&size=1').total
Write-Host "当前问题数：$total（目标 ≥ $Target）"

$stories = @(
    @{ u = '2023001'; t = 'JVM 的 G1 收集器如何选择要回收的 Region？'; b = 'G1 把堆划分成等大的 Region，回收时优先挑收益高的。想知道具体按什么代价模型打分，暂停时间预测是怎么算的？'; tags = @('jvm', '算法') }
    @{ u = '2023001'; t = 'TCP 三次握手为什么不能简化成两次？'; b = '两次握手看起来也能确认双向连通，为什么协议设计上非要第三次？如果客户端历史连接请求延迟到达会怎样？'; tags = @('计算机网络') }
    @{ u = '2023002'; t = 'Docker 容器为什么不需要各自运行一整套操作系统？'; b = '虚拟机镜像动辄几个 GB，容器几十 MB 就够。是不是它们共用宿主机内核？那隔离性靠什么保证？'; tags = @('docker', '操作系统') }
    @{ u = '2023002'; t = 'Git 合并冲突时 ours 和 theirs 到底指哪一边？'; b = '合并和 rebase 时看到的 ours/theirs 好像正好相反，总是记混。有没有一句能记住的判断方法？'; tags = @('git') }
    @{ u = '2023003'; t = '二叉搜索树删除有两个孩子的节点，为什么要换成后继？'; b = '为什么不能直接用左孩子或者右孩子补上？换成中序后继或者前驱分别有什么好处？'; tags = @('数据结构', '算法') }
    @{ u = '2023003'; t = 'MySQL 聚簇索引和二级索引的回表是怎么发生的？'; b = '查二级索引拿到主键值之后再去聚簇索引树里找整行，这一步是不是就是回表？什么时候可以避免？'; tags = @('mysql', '数据库') }
    @{ u = 'T2001'; t = '可重复读隔离级别下幻读是怎么出现的，间隙锁如何避免？'; b = '快照读和当前读的行为不一样，幻读到底在什么场景下出现？间隙锁锁的是记录还是范围？'; tags = @('数据库', '事务', 'mysql') }
    @{ u = '2023001'; t = 'Python 的 GIL 对多线程 CPU 密集任务有什么影响？'; b = '是不是所有线程在同一时刻只有一个能执行字节码？那为什么 IO 密集任务还能靠多线程加速？'; tags = @('python', '操作系统') }
    @{ u = '2023002'; t = '单元测试为什么要尽量与实现细节解耦？'; b = '测私有方法、断言内部调用次数好像很脆弱，重构一下测试就红了。怎么写才能只验证行为？'; tags = @('测试', 'java') }
    @{ u = '2023003'; t = 'Redis 缓存穿透、击穿和雪崩分别该怎么应对？'; b = '三个概念总是混淆：一个查不存在的数据，一个热点 key 过期，一个大量 key 同时过期，各自的方案是什么？'; tags = @('redis', '数据库') }
    @{ u = '2023001'; t = 'HTTP 与 HTTPS 的 TLS 握手都交换了哪些信息？'; b = '对称加密的快，非对称加密用来协商。握手时证书验证、密钥交换分别发生在哪一步？'; tags = @('计算机网络') }
    @{ u = '2023002'; t = '数组和链表在缓存友好性上的差别为什么这么大？'; b = '顺序遍历数组比遍历链表快好几倍，CPU 缓存到底起了多大作用？为什么链表节点内存不连续？'; tags = @('数据结构') }
    @{ u = '2023003'; t = '红黑树的黑色高度为什么能保证最长路径不超过两倍？'; b = '性质说不能有连续两个红节点，那么最长的路径和最短的路径能差到什么程度？这个上界怎么推出来的？'; tags = @('数据结构', '红黑树') }
    @{ u = 'T2001'; t = '课程项目的接口契约测试应该覆盖到什么粒度？'; b = '现在后端每个接口都有契约测试。字段级、状态码级、错误码级都要断言吗？做到什么程度算够？'; tags = @('测试', 'java') }
    @{ u = '2023001'; t = 'JVM 堆的新生代为什么分成 Eden 和两个 Survivor？'; b = '为什么要两个 Survivor 区？如果只有一个会怎样？对象在它们之间是怎么复制的？'; tags = @('jvm', 'java') }
    @{ u = '2023002'; t = '线程池的 corePoolSize 满了之后新任务会去哪里？'; b = '是先排队还是先扩到最大线程数？队列满了之后拒绝策略默认是什么行为？'; tags = @('java', '操作系统') }
    @{ u = '2023003'; t = 'B+ 树和 B 树的区别，为什么数据库索引偏爱 B+ 树？'; b = 'B+ 树非叶子节点不存数据、叶子节点有链表。这两点各带来什么好处？'; tags = @('数据库', '数据结构') }
    @{ u = '2023001'; t = 'HTTP 状态码 301 和 302 的区别，浏览器会缓存哪一个？'; b = '永久重定向和临时重定向在缓存行为上有什么不同？对搜索引擎收录有什么影响？'; tags = @('计算机网络') }
    @{ u = '2023002'; t = 'Spring Boot 的自动配置是怎样按条件生效的？'; b = '@ConditionalOnClass、@ConditionalOnMissingBean 这些注解在启动时是怎么被解析的？'; tags = @('java', 'spring-boot') }
)

if ($total -lt $Target) {
    $need = $Target - $total
    $posted = 0
    foreach ($q in $stories) {
        if ($posted -ge $need) { break }
        $sid = (Invoke-Demo (Get-Session $q.u) 'POST' '/api/v1/questions' @{
            courseId = 1; title = $q.t; body = $q.b; tags = $q.tags
        }).id
        $posted++
        Write-Host "+ #$sid [$($q.u)] $($q.t)"
    }
}

# ---------- 3. 输出结果 ----------
$finalTotal = [int](Get-Json '/api/v1/questions?page=1&size=1').total
Write-Host ''
Write-Host "==== 准备完成 ===="
Write-Host "问题总数：$finalTotal（要求 ≥ 20）"
Write-Host "演示素材：问题 #$matId（标题：$materialTitle）"
Write-Host "待下架违规回答 id：$badId （演示第 6 步用 DELETE /api/v1/answers/$badId）"
Write-Host '把上面两个 id 抄到演示机记事本上。'
