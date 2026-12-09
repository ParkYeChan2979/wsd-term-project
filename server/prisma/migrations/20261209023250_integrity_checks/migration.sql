-- Prisma 스키마로 표현할 수 없는 무결성 규칙을 DB에 직접 건다.
-- 애플리케이션 코드에 버그가 있어도 아래 규칙을 어기는 데이터는 저장되지 않는다.

-- 잔액은 음수가 될 수 없다 (포인트 초과 사용 방지)
ALTER TABLE "users"
  ADD CONSTRAINT "users_point_balance_non_negative" CHECK ("point_balance" >= 0);

-- 보상 포인트는 10 ~ 1000 사이
ALTER TABLE "help_requests"
  ADD CONSTRAINT "help_requests_reward_points_range" CHECK ("reward_points" BETWEEN 10 AND 1000);

-- 장부 금액은 0이 될 수 없다
ALTER TABLE "point_ledger"
  ADD CONSTRAINT "point_ledger_amount_non_zero" CHECK ("amount" <> 0);
