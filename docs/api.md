# API 명세

- 기본 경로: `/api`
- 인증: 로그인하면 `token` httpOnly 쿠키(JWT)가 발급된다.
- 요청·응답 형식: JSON
- 에러 응답 형식 (모든 API 공통):

```json
{ "error": { "code": "INVALID_STATE", "message": "'모집 중' 상태에서만 취소할 수 있습니다. (현재: 취소됨)" } }
```

## 상태 코드

| 코드 | 의미 | 예 |
|---|---|---|
| 400 | 입력값 오류 (`VALIDATION_ERROR`) | 필수값 누락, 보상 범위 초과, 숫자가 아니거나 범위를 넘는 경로 ID |
| 401 | 로그인 필요 (`UNAUTHENTICATED`) | 쿠키 없음, 토큰 만료 |
| 403 | 권한 없음 (`FORBIDDEN`) | 남의 요청 취소, 학생이 분쟁 판정 |
| 404 | 대상 없음 (`NOT_FOUND`) | 없는 요청 ID |
| 409 | 상태·중복 충돌 (`INVALID_STATE`, `DUPLICATE`, `INSUFFICIENT_POINTS`) | 취소된 요청 승인, 중복 지원, 잔액 부족 |
| 413 | 본문이 너무 큼 (`PAYLOAD_TOO_LARGE`) | JSON 본문 100KB 초과 |
| 429 | 시도 횟수 초과 (`TOO_MANY_REQUESTS`) | 같은 IP·이메일로 15분 안에 로그인 5번 실패. `Retry-After` 헤더와 `details.retryAfterSeconds`로 남은 시간 안내 |

## 인증

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| POST | `/api/auth/signup` | 없음 | 회원가입 + 가입 보너스 지급 (한 트랜잭션) |
| POST | `/api/auth/login` | 없음 | 로그인, 쿠키 발급. 실패가 반복되면 429 |
| POST | `/api/auth/logout` | 없음 | 쿠키 삭제 |
| GET | `/api/auth/me` | 로그인 | 내 정보와 잔액 |

## 도움 요청

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| GET | `/api/requests` | 로그인 | 목록 (`status`, `category`, `q`, `page`, `size`) |
| POST | `/api/requests` | 학생 | 등록. 헤더 `Idempotency-Key` 지원 |
| GET | `/api/requests/:id` | 로그인 | 상세 (요청자에게는 지원자 목록 포함) |
| PATCH | `/api/requests/:id` | 요청자 | 수정 (OPEN, 지원자 0명) |
| POST | `/api/requests/:id/cancel` | 요청자 | 취소 + 환불 |
| POST | `/api/requests/:id/select` | 요청자 | 도우미 선택 `{ applicationId }` |
| POST | `/api/requests/:id/submit` | 선택된 도우미 | 완료 보고 |
| POST | `/api/requests/:id/confirm` | 요청자 | 완료 확인 + 지급 |
| POST | `/api/requests/:id/dispute` | 요청자·도우미 | 분쟁 제기 `{ reason }` |

## 지원

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| POST | `/api/requests/:id/applications` | 학생 (요청자 제외) | 지원 `{ message }` |
| POST | `/api/applications/:id/withdraw` | 지원자 | 철회 |

## 내 활동

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| GET | `/api/me/requests` | 로그인 | 내가 올린 요청 |
| GET | `/api/me/applications` | 로그인 | 내 지원 내역 |
| GET | `/api/me/ledger` | 로그인 | 내 포인트 장부 |

## 관리자

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| GET | `/api/admin/disputes` | 관리자 | 분쟁 목록 (`status`) |
| POST | `/api/admin/disputes/:id/resolve` | 관리자 | 판정 `{ resolution, note }` |

## 기타

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET | `/api/health` | 서버·DB 상태 확인 |
