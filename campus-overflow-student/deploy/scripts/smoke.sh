#!/usr/bin/env bash
# =============================================================================
# smoke.sh —— 冒烟断言（Lab 8 / T-086）
#
# 四条断言，少一条就会漏掉一类故障：
#   1. GET  /actuator/health               期望 200 + "status":"UP"
#      后端进程是否活着、依赖（MySQL / Redis）是否连通
#   2. GET  /                              期望 200
#      前端 nginx 是否起来、静态资源是否发得出去
#   3. POST /api/v1/auth/login（空 JSON，带 CSRF token）  期望 400
#      参数校验链路是否生效：
#        返回 400 → 正常（@NotBlank 拦住空用户名密码）
#        返回 403 → token 没取到或没带上，请求根本没到参数校验层
#        返回 500 → 参数校验异常没被处理成业务错误
#        返回 502 → 后端根本没起（nginx 拿不到 upstream）
#        返回 200 → 空的用户名密码也能登录，这是安全事故
#      （本项目 CSRF 为双提交 Cookie，故必须先取 token 再发空体；
#        早期版本直接断言「空体 → 400」，实际恒得 403，见下方断言 3 注释）
#   4. POST /api/v1/auth/login（同样的空 JSON，但不带 CSRF）  期望 403
#      反向验证双提交防护确实生效、没被顺手关掉。若返回 400，说明 CsrfFilter
#      形同虚设，任何跨站页面都能直接打写接口。
#
# 退出码：0 全绿；非 0 有断言失败（调用方据此触发回滚）
#
# 环境变量：
#   SMOKE_BASE_URL      默认 http://127.0.0.1（测试机本机，绕过公网变量）
#   SMOKE_HEALTH_PATH   默认 /actuator/health
#                       演练时可指向不存在的路径，用于复现「红灯 → 自动回滚」
# =============================================================================
set -uo pipefail

BASE_URL="${SMOKE_BASE_URL:-http://127.0.0.1}"
HEALTH_PATH="${SMOKE_HEALTH_PATH:-/actuator/health}"
FAILED=0

log() { printf '[%s] %s\n' "$(date '+%H:%M:%S')" "$*"; }

# 断言 1：health
check_health() {
  log "断言 1/4：GET ${BASE_URL}${HEALTH_PATH} 期望 200 且 status=UP"
  local body code
  body="$(curl -sS -m 10 -w '\n%{http_code}' "${BASE_URL}${HEALTH_PATH}" 2>/dev/null)"
  code="$(printf '%s' "${body}" | tail -n1)"
  body="$(printf '%s' "${body}" | sed '$d')"
  log "  实际：HTTP ${code}　body=${body}"
  if [ "${code}" != "200" ]; then
    log "  失败：期望 200，实际 ${code}（502 通常表示后端未启动）"
    return 1
  fi
  # 用正则放宽冒号两侧空白：{"status":"UP"} 与 {"status": "UP"} 都应通过，
  # 否则一次上游 JSON 格式化调整就会把好版本判成红灯
  if ! printf '%s' "${body}" | grep -Eq '"status"[[:space:]]*:[[:space:]]*"UP"'; then
    log "  失败：health 不是 UP，实际内容如上"
    return 1
  fi
  log "  通过"
  return 0
}

# 断言 2：首页
check_index() {
  log "断言 2/4：GET ${BASE_URL}/ 期望 200"
  local code
  code="$(curl -sS -m 10 -o /dev/null -w '%{http_code}' "${BASE_URL}/" 2>/dev/null)"
  log "  实际：HTTP ${code}"
  if [ "${code}" != "200" ]; then
    log "  失败：首页未返回 200（检查 web 容器与 nginx.conf）"
    return 1
  fi
  log "  通过"
  return 0
}

# 断言 3：空体登录
check_login_validation() {
  log "断言 3/4：POST ${BASE_URL}/api/v1/auth/login 空体 期望 400"
  local code jar xsrf
  jar="$(mktemp)"
  # 项目开了 CSRF 双提交（XSRF-TOKEN Cookie → X-XSRF-TOKEN 头）：
  # 不带 token 的 POST 一律被安全链拦成 403，测不到参数校验，故先取 token 再发空体。
  curl -sS -m 10 -c "${jar}" -o /dev/null "${BASE_URL}/api/v1/questions" 2>/dev/null
  xsrf="$(awk '$6=="XSRF-TOKEN"{print $7}' "${jar}" 2>/dev/null | tail -n1 || true)"
  if [ -z "${xsrf}" ]; then
    log "  失败：未能取到 XSRF-TOKEN Cookie，无法验证参数校验链"
    rm -f "${jar}"
    return 1
  fi
  code="$(curl -sS -m 10 -b "${jar}" -o /dev/null -w '%{http_code}' \
    -X POST "${BASE_URL}/api/v1/auth/login" \
    -H 'Content-Type: application/json' \
    -H "X-XSRF-TOKEN: ${xsrf}" \
    -d '{}' 2>/dev/null)"
  rm -f "${jar}"
  log "  实际：HTTP ${code}"
  case "${code}" in
    400)
      log "  通过"
      return 0
      ;;
    502|503|504)
      log "  失败：${code} —— 后端未启动或不可达，nginx 拿不到 upstream"
      return 1
      ;;
    500)
      log "  失败：500 —— 参数校验异常未被处理成 400，检查全局异常处理器"
      return 1
      ;;
    200)
      log "  失败：空用户名密码竟然登录成功，属安全缺陷"
      return 1
      ;;
    403)
      log "  失败：403 —— CSRF token 未生效，未测到参数校验链"
      return 1
      ;;
    *)
      log "  失败：期望 400，实际 ${code}"
      return 1
      ;;
  esac
}

# 断言 4：不带 CSRF 的写请求必须被拦住（反向验证防护没被关掉）
check_csrf_enforced() {
  log "断言 4/4：POST ${BASE_URL}/api/v1/auth/login 不带 CSRF 期望 403"
  local code
  code="$(curl -sS -m 10 -o /dev/null -w '%{http_code}' \
    -X POST "${BASE_URL}/api/v1/auth/login" \
    -H 'Content-Type: application/json' \
    -d '{}' 2>/dev/null)"
  log "  实际：HTTP ${code}"
  case "${code}" in
    403)
      log "  通过（CSRF 双提交防护生效）"
      return 0
      ;;
    400)
      log "  失败：400 —— CsrfFilter 被关掉了，无 token 的写请求直接进了参数校验"
      return 1
      ;;
    200)
      log "  失败：200 —— 未带 CSRF 的登录竟然成功，属安全缺陷"
      return 1
      ;;
    *)
      log "  失败：期望 403，实际 ${code}"
      return 1
      ;;
  esac
}

log "冒烟开始：BASE_URL=${BASE_URL} HEALTH_PATH=${HEALTH_PATH}"

check_health            || FAILED=1
check_index             || FAILED=1
check_login_validation  || FAILED=1
check_csrf_enforced     || FAILED=1

echo
if [ "${FAILED}" -ne 0 ]; then
  log "冒烟结果：失败（至少一条断言未通过）"
  exit 1
fi
log "冒烟结果：四条断言全部通过"
exit 0
