#!/usr/bin/env bash
# =============================================================================
# rollback.sh —— 手工/自动回滚（Lab 8 / T-086）
#
# 用途有两处：
#   1. CI 阶段 9 冒烟失败时被自动调用（回退上一好版本）
#   2. 课内人工回滚演练与线上事故处置
#
# 回滚目标来源优先级：
#   参数 $1  >  deploy/.last-good-tag  >  报错退出（没有历史版本不允许瞎猜）
#
# 用法：
#   bash deploy/scripts/rollback.sh              # 回退到 .last-good-tag
#   bash deploy/scripts/rollback.sh <tag>        # 回退到指定 tag
# =============================================================================
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="${DEPLOY_DIR}/docker-compose.prod.yml"
LAST_GOOD_FILE="${DEPLOY_DIR}/.last-good-tag"
BASE_URL="${SMOKE_BASE_URL:-http://127.0.0.1}"

log() { printf '[%s] %s\n' "$(date '+%H:%M:%S')" "$*"; }

TARGET="${1:-}"
if [ -z "${TARGET}" ] && [ -f "${LAST_GOOD_FILE}" ]; then
  TARGET="$(cat "${LAST_GOOD_FILE}")"
fi
[ -n "${TARGET}" ] || { log "找不到可回退的 tag：既未传参，也没有 ${LAST_GOOD_FILE}"; exit 1; }

log "回滚目标 tag=${TARGET}"
export IMAGE_TAG="${TARGET}"

compose() { docker compose -f "${COMPOSE_FILE}" --env-file "${DEPLOY_DIR}/.env" "$@"; }

log "拉取回滚镜像"
compose pull backend web || log "警告：拉取失败，尝试使用本地已有镜像"

log "只重建应用层（--no-deps，不动 mysql / redis）"
compose up -d --no-deps backend web

log "等待 readiness..."
for i in $(seq 1 18); do
  if curl -fsS -m 3 "${BASE_URL}/actuator/health/readiness" 2>/dev/null | grep -Eq '"status"[[:space:]]*:[[:space:]]*"UP"'; then
    log "readiness = UP（第 ${i} 次探测）"
    break
  fi
  sleep 5
done

log "复跑冒烟"
if bash "${DEPLOY_DIR}/scripts/smoke.sh"; then
  log "回滚成功：当前运行版本 ${TARGET}"
  exit 0
fi

log "回滚后冒烟仍失败，需人工介入"
compose ps || true
compose logs --tail=100 backend || true
exit 1
