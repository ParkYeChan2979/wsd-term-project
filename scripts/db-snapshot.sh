#!/usr/bin/env bash
# 시연·점검용: 지금 DB에 저장된 잔액, 최근 요청 상태, 최근 포인트 장부를 보여 준다. (읽기 전용)
# 서버에서 실행: ./scripts/db-snapshot.sh
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -P pager=off' <<'SQL'
\echo '== 사용자 잔액 =='
SELECT id, nickname, role, point_balance FROM users ORDER BY id;

\echo '== 최근 도움 요청 =='
SELECT id, left(title, 20) AS title, status, reward_points, requester_id, helper_id
  FROM help_requests ORDER BY updated_at DESC LIMIT 5;

\echo '== 최근 포인트 장부 =='
SELECT l.id, u.nickname, l.type, l.amount, l.balance_after, l.request_id,
       to_char((l.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Seoul', 'MM-DD HH24:MI:SS') AS at
  FROM point_ledger l JOIN users u ON u.id = l.user_id
 ORDER BY l.id DESC LIMIT 8;

\echo '== 불변식: 잔액 합 + 묶인 보상 = 발행 보너스 =='
SELECT (SELECT sum(point_balance) FROM users)
     + (SELECT coalesce(sum(reward_points), 0) FROM help_requests
         WHERE status IN ('OPEN','MATCHED','SUBMITTED','DISPUTED')) AS "잔액+묶임",
       (SELECT sum(amount) FROM point_ledger WHERE type = 'SIGNUP_BONUS') AS "발행";
SQL
