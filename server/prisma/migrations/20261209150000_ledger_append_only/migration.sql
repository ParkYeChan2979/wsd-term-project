-- 포인트 장부는 추가만 할 수 있다. 이미 기록된 줄을 고치거나 지우면 정산 이력을 믿을 수 없게 되므로,
-- 애플리케이션 밖(DB에 직접 접속한 경우 포함)에서도 UPDATE·DELETE를 거절한다.
-- 잘못된 기록은 반대 방향의 새 기록으로 바로잡는다.
-- (TRUNCATE는 행 단위 트리거를 거치지 않으므로 테스트 DB 초기화에는 영향이 없다.)

CREATE FUNCTION "point_ledger_reject_change"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'point_ledger is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "point_ledger_append_only"
  BEFORE UPDATE OR DELETE ON "point_ledger"
  FOR EACH ROW EXECUTE FUNCTION "point_ledger_reject_change"();
