#!/usr/bin/env bash
# JCloud 서버에서 실행하는 배포 스크립트.
# 최신 코드를 받아 이미지를 다시 빌드하고, 헬스체크가 통과할 때까지 기다린다.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "[deploy] .env 파일이 없습니다. cp .env.example .env 후 값을 설정하세요." >&2
  exit 1
fi

echo "[deploy] 최신 코드 받는 중"
# sudo로 실행해도 git은 원래 사용자로 실행한다. root로 받으면 파일 소유자가 root가 되어
# 다음 git pull이 "Permission denied"로 실패한다.
if [ -n "${SUDO_USER:-}" ]; then
  sudo -u "$SUDO_USER" git pull --ff-only
else
  git pull --ff-only
fi

echo "[deploy] 이미지 빌드 및 컨테이너 재시작"
docker compose up -d --build

echo "[deploy] 헬스체크 대기"
PORT=$(grep -E '^APP_PORT=' .env | cut -d= -f2)
PORT=${PORT:-80}
for i in $(seq 1 30); do
  if curl -fsS "http://localhost:${PORT}/api/health" >/dev/null 2>&1; then
    echo "[deploy] 완료: $(curl -s "http://localhost:${PORT}/api/health")"
    exit 0
  fi
  sleep 2
done

echo "[deploy] 헬스체크 실패. 로그를 확인하세요: docker compose logs app" >&2
exit 1
