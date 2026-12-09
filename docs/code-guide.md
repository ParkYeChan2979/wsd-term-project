# 코드 안내

주요 코드가 어디에 있고 어떻게 동작하는지 설명한다. 시연 영상이나 질의응답에서 코드를 설명할 때 이 순서를 따라가면 된다.

## 1. 요청 하나가 지나가는 길

"완료 확인" 버튼을 누르면(`POST /api/requests/7/confirm`) 다음 순서로 처리된다.

| 순서 | 파일 | 하는 일 |
| --- | --- | --- |
| 1 | [web/src/pages/RequestDetailPage.tsx](../web/src/pages/RequestDetailPage.tsx) `run()` | 버튼을 잠그고 API 호출. 끝나면 성공이든 실패든 서버에서 다시 읽어 화면을 최신 상태로 |
| 2 | [web/src/api/client.ts](../web/src/api/client.ts) `api()` | 상대 경로 `/api`로 요청(쿠키 포함). 오류 응답은 `ApiError`로 바꿈 |
| 3 | [server/src/app.ts](../server/src/app.ts) `createApp()` | 보안 헤더 → JSON 파싱 → 쿠키 파싱 → 경로별 라우터 |
| 4 | [server/src/middlewares/auth.ts](../server/src/middlewares/auth.ts) `requireAuth` | **[인증]** 쿠키의 JWT 검증 → DB에서 사용자 다시 조회(비활성·역할 변경 즉시 반영) |
| 5 | [server/src/modules/requests/requests.routes.ts](../server/src/modules/requests/requests.routes.ts) | `parseId`로 경로의 ID 검사 후 서비스 호출 |
| 6 | [server/src/modules/requests/lifecycle.service.ts](../server/src/modules/requests/lifecycle.service.ts) `confirm()` | 트랜잭션 시작 → 행 잠금 → **[권한]** 요청자인가 → **[상태]** SUBMITTED인가 → **[저장]** 상태 변경 + 지급 |
| 7 | [server/src/modules/points/points.service.ts](../server/src/modules/points/points.service.ts) `credit()` | 잔액 증가 + 장부(PAYOUT) 기록. 같은 트랜잭션 |
| 8 | [server/src/middlewares/error-handler.ts](../server/src/middlewares/error-handler.ts) | 도중에 던진 오류를 `{ error: { code, message } }`로 바꿔 응답 |

안내문의 "인증 → 권한 → 상태·조건 → 저장" 순서가 4·6단계에 그대로 있다.

## 2. 핵심 코드 다섯 곳

### ① 행 잠금 — `lockRequest()` ([request.policy.ts](../server/src/modules/requests/request.policy.ts))

```sql
SELECT … FROM help_requests WHERE id = $1 FOR UPDATE
```

- 트랜잭션 안에서 요청 행을 잠근다. 같은 요청을 바꾸려는 다른 트랜잭션은 이 트랜잭션이 끝날 때까지 기다린다.
- 그래서 "상태 확인 → 변경" 사이에 다른 요청이 끼어들 수 없다. 완료 확인을 5번 동시에 보내도 첫 번째만 SUBMITTED를 보고, 나머지는 COMPLETED를 보고 409가 된다.
- 상태를 바꾸는 모든 작업(취소, 선택, 보고, 확인, 분쟁, 판정, 지원)이 이 함수로 시작한다.

### ② 상태 규칙 — `assertStatus()`, `TRANSITIONS` ([request.policy.ts](../server/src/modules/requests/request.policy.ts))

- 상태전이도를 코드로 옮긴 곳. `assertStatus(r.status, ['SUBMITTED'], '완료 확인')`처럼 허용 상태가 아니면 409와 이유("'완료 확인 대기' 상태에서만 완료 확인할 수 있습니다. (현재: 진행 중)")를 던진다.
- 화면의 버튼 표시도 같은 규칙에서 나온다: `allowedActions()` ([requests.service.ts](../server/src/modules/requests/requests.service.ts))가 보는 사람과 상태로 `actions`를 계산한다.

### ③ 포인트 이동 — `debit()` / `credit()` ([points.service.ts](../server/src/modules/points/points.service.ts))

```ts
// 잔액이 충분할 때만 차감. 확인과 차감이 한 SQL 문이라 동시에 와도 음수가 되지 않는다.
tx.user.updateMany({
  where: { id: userId, pointBalance: { gte: amount } },
  data: { pointBalance: { decrement: amount } },
});
```

- 바뀐 행이 0개면 잔액 부족(409). 이어서 장부에 기록하고 그때의 잔액(`balanceAfter`)을 남긴다.
- 항상 호출한 쪽의 트랜잭션(`tx`)을 받아 쓴다. 그래서 상태 변경과 포인트 이동이 함께 성공하거나 함께 취소된다.

### ④ 중복 등록 방지 — `createRequest()` ([requests.service.ts](../server/src/modules/requests/requests.service.ts))

1. 이미 그 키로 만든 요청이 있으면 그대로 돌려준다(200, `replayed: true`).
2. 없으면 트랜잭션에서 **키 저장 → 요청 생성 → HOLD 차감 → 키에 요청 연결**.
3. 같은 키가 동시에 들어오면 `UNIQUE(user_id, key)` 때문에 늦은 쪽의 키 저장이 먼저 쪽이 끝날 때까지 기다렸다 실패(P2002)한다. 늦은 쪽은 먼저 만들어진 요청을 찾아 돌려준다.

### ⑤ 오류를 한 형식으로 — `errorHandler` ([error-handler.ts](../server/src/middlewares/error-handler.ts))

| 들어오는 오류 | 응답 |
| --- | --- |
| `AppError` (서비스가 던진 403·409 등) | 그대로 |
| zod 검증 실패 | 400 + 항목별 `details` |
| Prisma P2002 (UNIQUE 위반) | 409 DUPLICATE |
| 그 밖의 오류 | 500, 내부 정보는 숨기고 서버 로그에만 남김 |

## 3. DB가 지키는 규칙

[server/prisma/migrations/](../server/prisma/migrations/)

- `integrity_checks`: 잔액 ≥ 0, 보상 10~1000, 장부 금액 ≠ 0 (CHECK)
- `ledger_append_only`: 장부 UPDATE·DELETE를 거절하는 트리거
- `init`: UNIQUE 제약(이메일, 지원 중복, 장부 이중 지급, 분쟁 1건, 등록 키)

코드에 버그가 있어도 DB가 마지막으로 막는다. [db-constraints.test.ts](../server/tests/db-constraints.test.ts)가 DB에 직접 잘못된 값을 넣어 확인한다.

## 4. 테스트 구조

| 파일 | 역할 |
| --- | --- |
| [tests/global-setup.ts](../server/tests/global-setup.ts) | 시작 시 테스트 DB에 마이그레이션 적용. DB 이름에 "test"가 없으면 중단 |
| [tests/setup.ts](../server/tests/setup.ts) | 테스트마다 테이블을 비우고, 끝날 때 **포인트 불변식** 검사 |
| [tests/helpers/invariant.ts](../server/tests/helpers/invariant.ts) | 잔액 합 + 묶인 보상 = 발행 포인트, 사용자별 잔액 = 장부 합 |
| [tests/transaction-rollback.test.ts](../server/tests/transaction-rollback.test.ts) | `vi.mock`으로 장부 기록 함수가 특정 순간 오류를 던지게 해, 데이터가 작업 전으로 남는지 확인 |
| 나머지 `*.test.ts` | 기능별 정상·권한·입력·상태·중복 시나리오. 동시 요청은 `Promise.all`로 |

## 5. 예상 질문과 답

**Q. 버튼을 막았는데 서버에서 또 검사하는 이유는?**
버튼은 화면에서만 숨겨진다. 주소창이나 curl로 API를 직접 부르면 그대로 들어온다. 그래서 모든 검사는 서버에 있고, 버튼 표시는 서버가 계산한 `actions`를 따를 뿐이다. 학생이 판정 API를 직접 부르는 테스트가 403을 확인한다.

**Q. 완료 확인을 동시에 두 번 누르면 두 번 지급되지 않나?**
두 요청 모두 `lockRequest`에서 같은 행을 잠그려 하므로 하나는 기다린다. 먼저 끝난 쪽이 상태를 COMPLETED로 바꾸면, 기다리던 쪽은 바뀐 상태를 보고 409가 된다. 혹시 코드가 잘못돼도 장부의 `UNIQUE(request_id, type)` 때문에 PAYOUT은 두 번 기록될 수 없다. 5번 동시 전송 테스트가 있다.

**Q. 지급 도중 서버 오류가 나면?**
상태 변경과 지급이 한 트랜잭션이라 함께 되돌려진다. 요청은 SUBMITTED로 남고 다시 시도하면 정상 처리된다. 장애 주입 테스트로 확인했다.

**Q. 왜 낙관적 잠금(버전 번호)이 아니라 `FOR UPDATE`인가?**
한 요청에 몰리는 동시 작업은 드물고 짧다. 낙관적 잠금은 충돌 시 재시도 로직이 필요하지만, 비관적 잠금은 잠깐 기다리기만 하면 되어 코드가 단순하고 결과가 확실하다.

**Q. 중복 등록 방지 키를 등록에만 쓰는 이유는?**
등록은 매번 새 행을 만들기 때문에 "같은 요청인지"를 구분할 방법이 키뿐이다. 취소·확인 같은 작업은 상태가 한 번만 바뀔 수 있어서, 두 번째 요청은 상태 검사에서 자연히 409가 된다.

**Q. 요청을 삭제하지 않고 취소하는 이유는?**
포인트 장부의 HOLD·REFUND 기록이 요청을 가리킨다. 요청을 지우면 그 포인트가 왜 움직였는지 설명할 수 없다. 같은 이유로 장부는 추가만 허용한다(DB 트리거).

**Q. 토큰을 localStorage가 아니라 httpOnly 쿠키에 두는 이유는?**
httpOnly 쿠키는 화면의 자바스크립트가 읽을 수 없어, XSS가 생겨도 토큰을 빼가기 어렵다. `sameSite=lax`로 다른 사이트에서 보낸 POST에는 쿠키가 붙지 않는다.

**Q. 로그인을 계속 틀리면?**
같은 IP·이메일로 15분 안에 5번 틀리면 남은 시간 동안 429로 막는다([login-throttle.ts](../server/src/lib/login-throttle.ts)). 없는 이메일과 틀린 비밀번호는 같은 메시지·같은 처리 시간으로 응답해 가입 여부를 숨긴다.

**Q. 배포된 화면이 localhost API를 부르지 않는다는 것은 어떻게 보장하나?**
서버가 빌드된 화면 파일을 같은 주소에서 제공하고, 화면은 상대 경로 `/api`만 쓴다. 어디에 배포하든 화면을 받아 온 그 서버의 API를 부른다.

**Q. 불변식 검사는 무엇을 잡아내나?**
테스트마다 "모든 잔액 + 진행 중 요청에 묶인 보상 = 발행한 가입 보너스"와 "사용자 잔액 = 그 사용자 장부 합"을 확인한다. 어떤 테스트에서든 포인트가 새거나 장부와 잔액이 어긋나면 그 테스트가 실패한다.
