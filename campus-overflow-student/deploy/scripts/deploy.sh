#!/usr/bin/env bash
# =============================================================================
# deploy.sh —— CampusOverflow 测试机部署脚本（Lab 8 / T-085）
#
# 六步时序，每一步失败都停在原地并保留现场：
#   1. pull   拉取本次 tag 的两个镜像
#   2. up     只重建 backend / web（--no-deps，避免连带重启 mysql / redis）
#   3. wait   轮询 readiness 探针，最多 90s
#   4. smoke  调用 smoke.sh 跑三条断言
#   5. ok     写入 evidence/deploy-<sha>.txt，并记录该 tag 为「上一个好版本」
#   6. fail   回退到上一个好版本，再跑一次冒烟；仍失败则人工介入
#
# 设计约束（来自 T-085 / T-086）：
#   * 禁止「重试三次」：失败就停，把现场留给事后诊断，不靠重试掩盖问题
#   * 禁止并发部署：由 CI 侧的 concurrency 组串行化，本脚本只处理单次执行
#   * 只动应用层：数据库与缓存的容器不得因一次发布被重建，否则内置数据丢失
#
# 用法（在测试机 /opt/campus-overflow 下执行；脚本源码在仓库 campus-overflow-student/deploy/scripts/）：
#   bash deploy/scripts/deploy.sh <git-sha>
#   IMAGE_TAG=<sha> bash deploy/scripts/deploy.sh
#   EVIDENCE_DIR=/自定义/证据目录 bash deploy/scripts/deploy.sh <git-sha>   # 目录默认 <项目根>/docs/lab8/evidence
# =============================================================================
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="$(cd "${DEPLOY_DIR}/.." && pwd)"
COMPOSE_FILE="${DEPLOY_DIR}/docker-compose.prod.yml"
LOG_DIR="${DEPLOY_DIR}/logs"
EVIDENCE_DIR="${EVIDENCE_DIR:-${APP_DIR}/docs/lab8/evidence}"
LAST_GOOD_FILE="${DEPLOY_DIR}/.last-good-tag"

TAG="${1:-${IMAGE_TAG:-}}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-90}"
HEALTH_INTERVAL="${HEALTH_INTERVAL:-5}"
BASE_URL="${SMOKE_BASE_URL:-http://127.0.0.1}"

mkdir -p "${LOG_DIR}" "${EVIDENCE_DIR}"
LOG_FILE="${LOG_DIR}/deploy-$(date +%Y%m%d-%H%M%S).log"
exec > >(tee -a "${LOG_FILE}") 2>&1

log()  { printf '[%s] %s\n' "$(date '+%H:%M:%S')" "$*"; }
step() { printf '\n=== %s ===\n' "$*"; }

die() {
  log "失败：$*"
  log "现场已保留（容器未删除、日志未清理），日志文件：${LOG_FILE}"
  exit 1
}

[ -n "${TAG}" ] || die "缺少镜像 tag，用法：deploy.sh <git-sha>"
[ -f "${COMPOSE_FILE}" ] || die "找不到编排文件 ${COMPOSE_FILE}"

PREV_TAG=""
if [ -f "${LAST_GOOD_FILE}" ]; then
  PREV_TAG="$(cat "${LAST_GOOD_FILE}")"
fi

# 统一导出给 docker compose 插值
export IMAGE_TAG="${TAG}"

compose() {
  docker compose -f "${COMPOSE_FILE}" --env-file "${DEPLOY_DIR}/.env" "$@"
}

log "开始部署 tag=${TAG}（上一个好版本=${PREV_TAG:-无}）"

# ---------------------------------------------------------------------------
# 步骤 1：pull
# ---------------------------------------------------------------------------
step "步骤 1/6 pull：拉取 tag=${TAG} 镜像"
compose pull backend web || die "拉取镜像失败：仓库不可达或 tag 不存在（检查 GHCR 权限与 tag 是否已推送）"

# ---------------------------------------------------------------------------
# 步骤 2：up（只重建应用层）
# ---------------------------------------------------------------------------
step "步骤 2/6 up：重建 backend / web"
# --no-deps 是关键：不加它 docker compose 会把 backend 的依赖（mysql、redis）
# 一并重建，一次发布就清空内置数据。数据库升级属于独立变更，不随应用发布走。
compose up -d --no-deps backend web || die "启动容器失败（检查宿主机磁盘、端口占用、compose 配置）"
compose ps

# ---------------------------------------------------------------------------
# 步骤 3：wait（轮询 readiness）
# ---------------------------------------------------------------------------
step "步骤 3/6 wait：等待 readiness（最多 ${HEALTH_TIMEOUT}s，每 ${HEALTH_INTERVAL}s 一次）"
elapsed=0
ready=0
while [ "${elapsed}" -lt "${HEALTH_TIMEOUT}" ]; do
  # readiness 探针反映「可以接流量」，比 liveness 更严格；用它判定避免流量打到
  # 已启动但依赖未就绪的实例上
  if curl -fsS --max-time 3 "${BASE_URL}/actuator/health/readiness" 2>/dev/null \
      | grep -Eq '"status"[[:space:]]*:[[:space:]]*"UP"'; then
    ready=1
    break
  fi
  sleep "${HEALTH_INTERVAL}"
  elapsed=$((elapsed + HEALTH_INTERVAL))
  log "  已等待 ${elapsed}s / ${HEALTH_TIMEOUT}s"
done

if [ "${ready}" -ne 1 ]; then
  log "readiness 超时，现场如下："
  compose ps || true
  compose logs --tail=80 backend || true
  # 直接进入失败分支，不再重试
  READY_FAIL=1
else
  READY_FAIL=0
  log "readiness = UP（耗时 ${elapsed}s）"
fi

# ---------------------------------------------------------------------------
# 步骤 4：smoke（三条断言）
# ---------------------------------------------------------------------------
SMOKE_FAIL=0
if [ "${READY_FAIL}" -eq 0 ]; then
  step "步骤 4/6 smoke：三条断言"
  if ! bash "${DEPLOY_DIR}/scripts/smoke.sh"; then
    SMOKE_FAIL=1
  fi
else
  SMOKE_FAIL=1
fi

# ---------------------------------------------------------------------------
# 步骤 5：ok —— 写证据 + 记为上一个好版本
# ---------------------------------------------------------------------------
if [ "${READY_FAIL}" -eq 0 ] && [ "${SMOKE_FAIL}" -eq 0 ]; then
  step "步骤 5/6 ok：部署成功"
  echo "${TAG}" > "${LAST_GOOD_FILE}"
  EVIDENCE_FILE="${EVIDENCE_DIR}/deploy-${TAG}.txt"
  {
    echo "部署时间：$(date '+%Y-%m-%d %H:%M:%S %Z')"
    echo "分支提交：${TAG}"
    echo "镜像：backend / web，tag = ${TAG}"
    echo "宿主机：$(hostname)"
    echo "readiness：UP（${elapsed}s）"
    echo "冒烟：三条断言全部通过"
    echo ""
    echo "--- docker compose ps ---"
    compose ps 2>&1 || true
    echo ""
    echo "--- 镜像 ---"
    docker images | grep -E "backend|web" | grep "${TAG:0:7}" 2>/dev/null || docker images | head -5 || true
    echo ""
    echo "--- health ---"
    curl -s "${BASE_URL}/actuator/health" || true
    echo ""
  } > "${EVIDENCE_FILE}"
  log "证据已写入 ${EVIDENCE_FILE}"
  log "部署完成：tag=${TAG}"
  exit 0
fi

# ---------------------------------------------------------------------------
# 步骤 6：fail —— 回退到上一个好版本
# ---------------------------------------------------------------------------
step "步骤 6/6 fail：部署失败，回退到上一个好版本"
log "失败原因：$( [ "${READY_FAIL}" -ne 0 ] && echo 'readiness 未在超时内就绪' || echo '冒烟断言未通过' )"

if [ -z "${PREV_TAG}" ]; then
  die "没有可回退的历史 tag（这是本机首次部署），需人工介入"
fi

log "回退目标：${PREV_TAG}"
export IMAGE_TAG="${PREV_TAG}"
compose pull backend web || log "警告：回退镜像拉取失败，尝试使用本地已有镜像"
compose up -d --no-deps backend web || die "回退启动失败，需人工介入"

log "等待回退实例就绪..."
sleep 10
elapsed=0
while [ "${elapsed}" -lt "${HEALTH_TIMEOUT}" ]; do
  if curl -fsS --max-time 3 "${BASE_URL}/actuator/health/readiness" 2>/dev/null \
      | grep -Eq '"status"[[:space:]]*:[[:space:]]*"UP"'; then
    break
  fi
  sleep "${HEALTH_INTERVAL}"
  elapsed=$((elapsed + HEALTH_INTERVAL))
done

if bash "${DEPLOY_DIR}/scripts/smoke.sh"; then
  log "回退成功：已恢复至 ${PREV_TAG}，本次 ${TAG} 视为不合格版本"
  log "请检查 CI 中阶段 9 的日志定位失败原因，修复后重新发布"
  exit 1
fi

log "回退后冒烟仍失败——不再自动重试，需人工介入"
log "现场："
compose ps || true
compose logs --tail=100 backend || true
exit 1
