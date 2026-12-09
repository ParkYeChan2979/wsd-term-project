<div class="cover">

<div class="cover-course">2026학년도 2학기 · 웹서비스설계 · Term Project 최종 보고서</div>

# 캠퍼스 품앗이

<div class="cover-sub">포인트를 맡겨 두고 주고받는 교내 도움 교환 서비스</div>

| 항목 | 내용 |
| --- | --- |
| 작성자 | 박예찬 (학번 202219903, 개인) |
| 저장소 | https://github.com/ParkYeChan2979/wsd-term-project |
| 배포 주소 | http://s.jedutools.io:22226 |
| 기술 | TypeScript · Express 5 · Prisma 6 · PostgreSQL 16 · React 19 · Docker Compose |
| 검증 | 서버 자동 테스트 <!-- TEST_COUNT -->개 전부 통과 · 배포 서버 브라우저 확인 15단계 통과 |

</div>

<div class="toc">

**목차**

1. 서비스 소개와 범위
2. 설계 — ERD, 상태전이도, 행동별 주체·조건, API
3. 구현과 설계 결정 — 선택한 방법과 이유, 재사용 범위, 해결한 문제
4. 검증 결과 — 테스트 시나리오·결과, 화면 확인, 알려진 제한사항
5. 기여와 자료 활용 — 구현·검증 내용, AI·외부 자료 활용
- 부록 A. 자동 테스트 전체 기록 (준비 상태·수행 동작·예상 결과·실제 결과)

</div>

## 1. 서비스 소개와 범위

### 1.1 한 문장 정의

> **학생이 포인트를 걸고 도움을 요청하면 다른 학생이 지원해 도와주고, 요청자가 완료를 확인하면 맡겨 둔 포인트가 도우미에게 지급되며, 분쟁은 관리자가 판정하는 서비스.**

### 1.2 해결하려는 문제

- 노트 공유, 짐 옮기기, 코드 리뷰처럼 **작은 도움은 대가를 정하기 애매해서** 부탁하기 어렵다.
- 대가를 말로 약속하면 "도와줬는데 안 준다", "받기만 하고 안 도와준다" 같은 **신뢰 문제**가 생긴다.
- 그래서 요청을 올리는 순간 보상 포인트를 **시스템이 맡아 두고(에스크로)**, 요청자가 완료를 확인할 때만 도우미에게 넘긴다. 모집 중에 취소하면 돌려주고, 진행 중에 다투면 관리자가 판정한다.

이 구조 때문에 서비스의 핵심은 기능 수가 아니라 **포인트가 절대 새거나 두 번 움직이지 않는 것**이다. 이 점이 트랜잭션, 중복 요청 처리, 권한 검사를 자연스럽게 요구한다.

### 1.3 사용자

| 역할 | 할 수 있는 일 |
| --- | --- |
| 학생 (STUDENT) | 도움 요청 등록·조회·수정·취소, 다른 사람 요청에 지원·철회, 도우미 선택, 완료 보고·확인, 분쟁 제기, 내 활동·포인트 내역 조회 |
| 관리자 (ADMIN) | 분쟁 목록 조회, 판정(도우미 지급 / 요청자 환불) |

가입한 학생은 가입 보너스 1,000P를 받는다. 실제 결제는 범위 밖이므로 포인트의 유일한 발행 경로가 가입 보너스다.

### 1.4 핵심 사용 흐름

<div class="flow">요청 등록<br><small>포인트 맡김</small></div> → <div class="flow">지원</div> → <div class="flow">도우미 선택</div> → <div class="flow">완료 보고</div> → <div class="flow">완료 확인<br><small>포인트 지급</small></div>

- 모집 중 취소 → 맡긴 포인트 환불
- 진행 중 분쟁 → 관리자가 지급 또는 환불로 판정

### 1.5 구현 범위

| 구분 | 구현한 기능 |
| --- | --- |
| 회원 | 회원가입(비밀번호 bcrypt 해시, 가입 보너스), 로그인·로그아웃(JWT를 httpOnly 쿠키로), 내 정보 |
| 도움 요청 | 등록(포인트 맡김, 중복 등록 방지 키), 목록(상태·분류·검색·페이지), 상세, 수정(지원자 없을 때), 취소(환불) |
| 지원 | 지원, 철회, 도우미 선택(나머지 지원자 자동 거절) |
| 진행 | 완료 보고(도우미), 완료 확인(요청자, 지급), 분쟁 제기(요청자·도우미) |
| 관리자 | 분쟁 목록(처리 대기/판정 완료), 판정 |
| 내 활동 | 내 요청, 내 지원, 포인트 장부(사용 가능/묶인 포인트) |
| 운영 | JCloud 배포(Docker Compose), 헬스체크, 예시 데이터 시드, 배포 스크립트 |

**구현하지 않은 기능과 이유**

| 기능 | 이유 |
| --- | --- |
| 실제 결제·포인트 충전 | 과제 범위 밖(안내문: 외부 결제는 필수 아님). 가입 보너스로 대체 |
| 채팅·실시간 알림 | 핵심 흐름(맡김→지급)과 무관. 상태와 안내 문구로 다음 할 일을 보여 준다 |
| 이메일 인증·비밀번호 찾기 | 메일 발송 인프라가 필요. 학교 계정 연동 시 추가할 부분 |
| 평점·후기 | 확장 기능. 완료된 요청 데이터가 있어 나중에 붙이기 쉽다 |
| 회원 비활성화 화면 | 비활성 계정을 막는 서버 검사와 데이터 필드는 구현함. 실행하는 관리자 화면은 범위 밖 |

### 1.6 삭제하지 않는 데이터

안내문의 "규칙상 삭제할 수 없는 데이터는 취소·비활성화로 처리"에 해당한다. 이 서비스에서는 **포인트 장부가 요청을 참조**하기 때문에, 요청을 지우면 "이 포인트가 어디서 왔는지"를 설명할 수 없게 된다.

| 데이터 | 처리 방법 | 이유 |
| --- | --- | --- |
| 도움 요청 | 삭제 대신 **취소(CANCELLED)** | 장부의 HOLD·REFUND 기록이 요청을 가리킨다 |
| 지원서 | 삭제 대신 **철회(WITHDRAWN)** | 철회 후 재지원을 막는 근거이자 이력 |
| 회원 | 삭제 대신 **비활성화(isActive=false)** | 요청·지원·장부가 남아야 정산이 맞는다. 비활성 계정은 기존 토큰으로도 접근 불가 |
| 포인트 장부 | **추가만** 하고 수정·삭제하지 않음 | 감사 기록. 되돌릴 때는 반대 방향 기록(REFUND)을 추가 |

## 2. 설계

### 2.1 전체 구성

```mermaid
flowchart LR
  B["브라우저<br/>React 화면"] -- "/api 요청<br/>(같은 주소, 쿠키)" --> S["Express 서버<br/>인증 → 권한 → 상태·조건 → 저장"]
  S -- "Prisma<br/>트랜잭션·행 잠금" --> D[("PostgreSQL<br/>CHECK·UNIQUE 제약")]
  S -- "빌드된 화면 파일" --> B
  subgraph JCloud ["JCloud (Docker Compose)"]
    S
    D
  end
```

서버 하나가 API와 빌드된 화면을 함께 제공한다. 화면은 상대 경로 `/api`만 호출하므로, 배포된 화면은 항상 배포된 API를 부른다(localhost를 부르는 실수가 구조적으로 불가능).

### 2.2 ERD

```mermaid
erDiagram
    User ||--o{ HelpRequest : "요청자"
    User ||--o{ HelpRequest : "도우미"
    User ||--o{ Application : "지원"
    User ||--o{ PointLedger : "포인트 기록"
    User ||--o{ Dispute : "분쟁 제기·판정"
    User ||--o{ IdempotencyKey : "등록 키"
    HelpRequest ||--o{ Application : "지원서"
    HelpRequest ||--o{ PointLedger : "관련 기록"
    HelpRequest ||--o| Dispute : "분쟁 최대 1건"

    User {
        int id PK
        string email UK
        string passwordHash
        string nickname
        enum role "STUDENT, ADMIN"
        int pointBalance "CHECK >= 0"
        boolean isActive
    }
    HelpRequest {
        int id PK
        int requesterId FK
        int helperId FK "선택 후 설정"
        string title
        string description
        enum category
        int rewardPoints "CHECK 10~1000"
        datetime dueAt
        enum status
    }
    Application {
        int id PK
        int requestId FK
        int applicantId FK
        string message
        enum status
    }
    PointLedger {
        int id PK
        int userId FK
        int requestId FK
        enum type "SIGNUP_BONUS, HOLD, PAYOUT, REFUND"
        int amount "부호 있음, CHECK != 0"
        int balanceAfter
    }
    Dispute {
        int id PK
        int requestId FK
        int openedById FK
        string reason
        enum status "OPEN, RESOLVED"
        enum resolution "PAY_HELPER, REFUND_REQUESTER"
        int resolvedById FK
    }
    IdempotencyKey {
        int id PK
        int userId FK
        string key
        int requestId FK
    }
```

**규칙을 지키는 DB 제약** (코드 검사를 빠져나간 버그를 막는 마지막 방어선)

| 제약 | 막는 상황 |
| --- | --- |
| `users.email` UNIQUE | 같은 이메일 중복 가입(동시 가입 포함) |
| `users.point_balance >= 0` CHECK | 잔액이 음수가 되는 버그 |
| `help_requests.reward_points BETWEEN 10 AND 1000` CHECK | 범위 밖 보상 |
| `applications (request_id, applicant_id)` UNIQUE | 같은 요청에 두 번 지원 |
| `point_ledger (request_id, type)` UNIQUE | 한 요청에 지급·환불이 두 번 기록(이중 지급) |
| `point_ledger.amount <> 0` CHECK | 의미 없는 0원 기록 |
| `disputes.request_id` UNIQUE | 한 요청에 분쟁 두 건 |
| `idempotency_keys (user_id, key)` UNIQUE | 같은 등록 요청이 두 번 처리 |
| `point_ledger` 트리거(UPDATE·DELETE 거절) | 기록된 장부를 고치거나 지움(DB 직접 접속 포함) |

**포인트 불변식** — 모든 자동 테스트가 끝날 때마다 아래 두 식을 검사한다.

1. 모든 사용자 잔액의 합 + 진행 중 요청(OPEN·MATCHED·SUBMITTED·DISPUTED)의 보상 합 = 발행한 가입 보너스의 합
2. 사용자마다: 잔액 = 그 사용자 장부 금액의 합

### 2.3 핵심 상태전이도 — 도움 요청

```mermaid
stateDiagram-v2
    [*] --> OPEN: 등록 (학생) / HOLD
    OPEN --> MATCHED: 도우미 선택 (요청자)
    OPEN --> CANCELLED: 취소 (요청자) / REFUND
    MATCHED --> SUBMITTED: 완료 보고 (도우미)
    SUBMITTED --> COMPLETED: 완료 확인 (요청자) / PAYOUT
    MATCHED --> DISPUTED: 분쟁 제기 (요청자·도우미)
    SUBMITTED --> DISPUTED: 분쟁 제기 (요청자·도우미)
    DISPUTED --> RESOLVED: 판정 (관리자) / PAYOUT 또는 REFUND
    COMPLETED --> [*]
    CANCELLED --> [*]
    RESOLVED --> [*]
```

- 화면 표시: OPEN 모집 중, MATCHED 진행 중, SUBMITTED 완료 확인 대기, COMPLETED 완료, CANCELLED 취소됨, DISPUTED 분쟁 중, RESOLVED 분쟁 종료.
- **종료 상태(COMPLETED·CANCELLED·RESOLVED)에서는 어떤 변경도 거절**한다.
- **매칭 이후에는 요청자가 일방적으로 취소할 수 없다.** 도우미가 이미 시간을 쓴 상태이므로, 문제가 있으면 분쟁 절차로만 해결한다.

**지원서 상태**: `APPLIED → SELECTED`(선택됨), `APPLIED → REJECTED`(다른 지원자 선택 또는 요청 취소), `APPLIED → WITHDRAWN`(지원자 철회). 철회한 요청에는 다시 지원할 수 없다.

### 2.4 행동 · 실행 주체 · 허용 조건

서버는 모든 작업을 **인증 → 권한 → 상태·조건 → 저장** 순서로 검사한다. 버튼을 숨기는 것은 보조이고, 아래 검사는 API를 직접 호출해도 똑같이 적용된다.

| 행동 | 실행 주체 | 허용 조건 | 한 트랜잭션에서 바뀌는 데이터 |
| --- | --- | --- | --- |
| 요청 등록 | 학생 | 보상 10~1,000P 정수, 잔액 ≥ 보상, 마감이 미래(30일 이내) | 잔액 차감, 요청 생성, 장부 HOLD, 등록 키 |
| 요청 수정 | 요청자 | OPEN, 대기 중 지원자 0명, 보상은 수정 불가 | 요청 |
| 지원 | 학생(요청자 제외) | OPEN, 마감 전, 같은 요청 첫 지원(철회 후 재지원 불가) | 지원서 |
| 지원 철회 | 지원자 | 지원서가 APPLIED | 지원서 |
| 도우미 선택 | 요청자 | 요청 OPEN, 그 요청의 APPLIED 지원서 | 요청 MATCHED·도우미 지정, 선택 SELECTED, 나머지 REJECTED |
| 완료 보고 | 선택된 도우미 | MATCHED | 요청 SUBMITTED |
| 완료 확인 | 요청자 | SUBMITTED | 요청 COMPLETED, 도우미 잔액 증가, 장부 PAYOUT |
| 요청 취소 | 요청자 | OPEN | 요청 CANCELLED, 대기 지원 REJECTED, 잔액 환불, 장부 REFUND |
| 분쟁 제기 | 요청자·도우미 | MATCHED 또는 SUBMITTED, 요청당 1건 | 요청 DISPUTED, 분쟁 생성 |
| 분쟁 판정 | 관리자 | DISPUTED | 요청 RESOLVED, 분쟁 종료, 지급 또는 환불, 장부 |

### 2.5 주요 API

모든 오류는 `{ "error": { "code", "message", "details?" } }` 한 가지 형식으로 응답한다. 화면은 `message`를 그대로 보여 주고, 입력 오류는 `details`로 항목별 이유를 표시한다.

| 메서드·경로 | 권한 | 역할 |
| --- | --- | --- |
| `POST /api/auth/signup` · `login` · `logout`, `GET /api/auth/me` | - / 로그인 | 가입(+보너스), 로그인(쿠키 발급), 로그아웃, 내 정보 |
| `GET /api/requests` | 로그인 | 목록: `status`, `category`, `q`, `page`, `size` |
| `POST /api/requests` | 학생 | 등록. `Idempotency-Key` 헤더로 중복 등록 방지(처음 201, 재전송 200) |
| `GET /api/requests/:id` | 로그인 | 상세. 보는 사람에 따라 지원서 공개 범위와 **할 수 있는 행동(actions)**을 서버가 계산 |
| `PATCH /api/requests/:id` | 요청자 | 제목·내용·분류·마감 수정 |
| `POST /api/requests/:id/cancel` · `select` · `submit` · `confirm` · `dispute` | 상태별 주체 | 취소·도우미 선택·완료 보고·완료 확인·분쟁 제기 |
| `POST /api/requests/:id/applications`, `POST /api/applications/:id/withdraw` | 학생 / 지원자 | 지원, 철회 |
| `GET /api/me/requests` · `applications` · `ledger` | 로그인 | 내 활동, 포인트 장부 |
| `GET /api/admin/disputes`, `POST /api/admin/disputes/:id/resolve` | 관리자 | 분쟁 목록, 판정 |
| `GET /api/health` | - | 서버·DB 상태 |

| 상태 코드 | 코드 | 예 |
| --- | --- | --- |
| 400 | VALIDATION_ERROR | 필수값 누락, 보상 범위 밖, 보상 수정 시도, 깨진 JSON, 숫자가 아니거나 범위를 넘는 ID |
| 401 | UNAUTHENTICATED | 쿠키 없음, 위조·만료 토큰, 비활성 계정 |
| 403 | FORBIDDEN | 남의 요청 취소, 학생의 분쟁 판정, 본인 요청 지원 |
| 404 | NOT_FOUND | 없는 요청·지원서·분쟁 |
| 409 | INVALID_STATE · DUPLICATE · INSUFFICIENT_POINTS | 상태가 맞지 않는 작업, 중복 지원·가입, 잔액 부족 |
| 413 | PAYLOAD_TOO_LARGE | JSON 본문 100KB 초과 |
| 429 | TOO_MANY_REQUESTS | 로그인 5번 연속 실패(15분), `Retry-After`로 남은 시간 안내 |

전체 명세: 저장소 `docs/api.md`.

## 3. 구현과 설계 결정

### 3.1 포인트가 움직이는 작업은 "잠그고 → 확인하고 → 한 번에 저장"

완료 확인(지급)을 예로 들면, 서버 코드는 안내문의 검사 순서를 그대로 따른다.

```ts
// server/src/modules/requests/lifecycle.service.ts
export async function confirm(requestId: number, viewer: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const r = await lockRequest(tx, requestId);          // SELECT … FOR UPDATE: 이 요청 행을 잠금
    if (r.requesterId !== viewer.id) throw forbidden('요청자만 완료를 확인할 수 있습니다.');  // 권한
    assertStatus(r.status, ['SUBMITTED'], '완료 확인');   // 상태 (아니면 409)

    await tx.helpRequest.update({ where: { id: requestId }, data: { status: 'COMPLETED' } });
    const helperBalance = await credit(tx, {             // 잔액 증가 + 장부 PAYOUT 기록
      userId: r.helperId!, amount: r.rewardPoints, type: 'PAYOUT', requestId,
    });
    return { id: requestId, status: 'COMPLETED', paid: r.rewardPoints, helperBalance };
  });
}
```

| 결정 | 이유 |
| --- | --- |
| **행 잠금(`FOR UPDATE`) 후 상태 확인** | 같은 요청에 "완료 확인"이 5번 동시에 와도, 두 번째부터는 첫 번째가 끝날 때까지 기다렸다가 바뀐 상태(COMPLETED)를 보고 409로 거절된다. 상태 확인과 변경 사이에 다른 요청이 끼어들 틈이 없다. |
| **상태 변경 + 잔액 + 장부를 한 트랜잭션** | 중간에 실패하면 모두 되돌린다. "상태는 완료인데 돈은 안 간" 데이터가 남지 않는다. 장애 주입 테스트로 확인했다(4.2). |
| **잔액 차감은 조건부 UPDATE** | `UPDATE … SET balance = balance - n WHERE id = ? AND balance >= n`. 잔액 확인과 차감이 한 문장이라, 동시에 등록해도 잔액이 음수가 되지 않는다. DB CHECK가 한 번 더 막는다. |
| **장부 `UNIQUE(request_id, type)`** | 코드에 버그가 있어도 같은 요청에 PAYOUT이 두 번 기록될 수 없다. |
| **장부는 추가만(DB 트리거)** | 기록된 장부 줄에 대한 UPDATE·DELETE를 트리거가 거절한다. 앱에 그런 코드가 없다는 약속을 DB가 강제하므로, DB에 직접 접속해도 정산 이력을 고칠 수 없다. |
| 낙관적 잠금 대신 비관적 잠금 | 요청 하나에 몰리는 동시 작업은 드물고 짧다. 버전 충돌 재시도 로직 없이 정확성을 보장하는 쪽이 단순하다. |

### 3.2 중복 등록 방지: `Idempotency-Key`

등록 버튼을 두 번 누르거나 응답이 늦어 다시 보내면 요청과 포인트 차감이 두 번 일어날 수 있다. 화면은 작성 화면 하나마다 UUID 키를 만들어 재전송에도 같은 키를 보낸다. 서버는 트랜잭션 맨 앞에서 `(사용자, 키)`를 UNIQUE로 저장하므로, 같은 키의 두 번째 요청은 저장 단계에서 충돌하고 **처음 만든 요청을 그대로 돌려준다**(200, `replayed: true`). 다른 작업(취소·확인 등)은 상태 전이 자체가 한 번만 가능하므로 3.1의 상태 검사로 중복이 막힌다.

### 3.3 인증과 권한

- 비밀번호는 bcrypt(cost 10)로 해시해 저장한다. 없는 이메일로 로그인해도 같은 시간이 걸리도록 가짜 해시와 비교해, 응답 시간으로 가입 여부를 알 수 없게 했다. 메시지도 둘 다 같다.
- 로그인하면 JWT를 **httpOnly 쿠키**로 준다. 화면 스크립트가 토큰을 읽을 수 없어 XSS로 토큰이 새는 것을 줄인다. `sameSite=lax`로 다른 사이트에서의 요청 위조를 줄인다.
- **로그인 시도 제한**: 같은 (IP, 이메일)로 15분 안에 5번 틀리면 남은 시간 동안 비밀번호를 확인하지 않고 429로 거절하고, `Retry-After`로 기다릴 시간을 알려 준다. 성공하면 기록을 지운다. 서버 한 대라 메모리에 보관한다(여러 대로 늘리면 공유 저장소 필요).
- 매 요청마다 토큰의 사용자를 DB에서 다시 읽어 **역할과 활성 여부를 최신 값으로** 확인한다. 비활성화하거나 권한을 바꾸면 기존 토큰도 바로 막힌다.
- 상세 API는 보는 사람 기준으로 `actions`(수정·취소·지원·선택·보고·확인·분쟁 가능 여부)를 계산해 준다. 화면은 이 값으로만 버튼을 보여 주므로, 화면과 서버의 규칙이 어긋나지 않는다. 그래도 각 API는 같은 검사를 다시 한다.

### 3.4 입력 검증과 오류 안내

- 모든 요청 본문·쿼리는 zod 스키마로 검사한다. 정의하지 않은 필드(예: 수정 시 `rewardPoints`)도 400으로 거절한다.
- 오류는 한 곳(error handler)에서 공통 형식으로 바꾼다. DB 제약 위반(Prisma P2002)은 409 DUPLICATE로, 예상하지 못한 오류는 내부 정보를 숨긴 500으로 응답한다.
- 화면은 서버의 항목별 이유를 입력칸 아래에 표시한다(4.3 화면 ④).

### 3.5 배포 구조

- Docker 다단계 빌드: ① 화면 빌드 → ② 서버 빌드 → ③ 실행 이미지(빌드 도구 제외, `node` 사용자로 실행).
- Compose로 PostgreSQL과 앱을 함께 띄우고, 앱은 시작할 때 `prisma migrate deploy`로 스키마를 맞춘다. DB 헬스체크가 통과해야 앱이 시작한다.
- JCloud 인스턴스 내부 80 포트가 외부 `s.jedutools.io:22226`으로 연결된다. 비밀값(.env)은 서버에서 무작위로 만들고 저장소에는 올리지 않는다.

### 3.6 재사용 범위

수업 실습과 과제 1·2의 코드는 **가져오지 않았다.** 주제와 데이터 모델이 달라 저장소 전체를 새로 작성했다. 외부 코드는 아래 오픈소스 라이브러리를 의존성으로 사용한 것뿐이며, 복사해 붙인 코드는 없다.

| 용도 | 라이브러리 |
| --- | --- |
| 서버 | express 5, @prisma/client·prisma 6, zod 4, bcryptjs, jsonwebtoken, cookie-parser, helmet |
| 화면 | react 19, react-router 7, vite |
| 테스트·도구 | vitest, supertest, playwright-core(화면 확인), typescript, eslint, oxlint, prettier |

### 3.7 개발 중 해결한 문제

<div class="problems">

| 문제 | 원인 | 해결 | 확인 |
| --- | --- | --- | --- |
| 배포 서버에서 **요청 작성 화면이 빈 화면** | `crypto.randomUUID()`는 HTTPS·localhost에서만 존재. 배포 주소는 HTTP라 함수가 없어 화면이 멈춤 | 모든 환경에 있는 `crypto.getRandomValues`로 UUID v4를 만드는 대체 경로 추가 | 배포 주소에서 브라우저 확인 5단계(등록) 통과, 화면 단위 회귀 테스트 추가. 로컬(localhost)에서는 재현되지 않아 외부 확인의 필요성을 보여 준 사례 |
| 로그아웃 후 **다음 사용자가 이전 사용자의 페이지로 이동** | 로그아웃으로 사용자 정보가 먼저 비워지면, 보호된 페이지가 "원래 주소"를 기억한 채 로그인 화면으로 보냄 | 로그인 화면으로 먼저 이동한 뒤 로그아웃 | 브라우저 확인에서 사용자 전환 3회 정상 |
| HTTP에서 화면 파일이 로드되지 않을 위험, 콘솔 오류 | 보안 헤더(helmet)의 `upgrade-insecure-requests`, COOP 등은 HTTPS 전제 | HTTP 배포에 맞게 해당 헤더만 끔. 나머지 보안 헤더는 유지 | 배포 주소에서 콘솔 오류 0건 |
| 서버에서 **Docker 빌드가 패키지 다운로드 중 멈춤** | 인스턴스 네트워크 MTU 1450, Docker 기본 1500 → 큰 패킷 손실 | `/etc/docker/daemon.json`에 MTU 1450 지정 | 빌드 성공. `docs/deploy.md`에 기록 |
| 두 번째 배포에서 `git pull` 권한 오류 | 배포 스크립트를 sudo로 실행해 받은 파일의 소유자가 root가 됨 | 소유자 복구, 스크립트가 sudo 실행 시에도 원래 사용자로 git을 실행하도록 수정 | 이후 배포 정상 |
| 상태 오류 문구가 "취소은(는) …"으로 어색함 | 행동 이름 뒤에 조사를 기계적으로 붙임 | "'모집 중' 상태에서만 취소할 수 있습니다. (현재: 취소됨)"으로 문장 구조 변경 | 전체 테스트 통과, 4.3 화면 ⑤ |
| 테스트 DB 초기화 방식 | `prisma migrate reset`은 Prisma가 AI 도구의 실행을 막는 파괴적 명령 | 테스트 시작 시 `migrate deploy`, 테스트마다 TRUNCATE로 비우는 방식으로 변경(더 빠르고 개발 DB를 건드리지 않음) | 테스트 DB 이름에 "test"가 없으면 시작하지 않는 안전장치 추가 |
| 최종 점검에서 **잘못된 HTTP 입력에 500 응답** | 100KB 초과 본문(413이어야 함)과 DB 정수 범위를 넘는 ID(예: `/requests/99999999999`)가 처리되지 않은 오류로 이어짐. `1e3` 같은 ID도 1000으로 해석됨 | 본문 크기 초과는 413, ID는 숫자만·정수 범위 안만 허용해 조회 전에 400. 스키마에 적지 않은 검증 메시지도 한국어로 | 경계값 자동 테스트 4개 추가 |
| 최종 점검에서 **화면 버그 3건** | ① 마감 시각을 비우고 등록하면 날짜 변환 오류로 "저장 중..."에서 멈춤 ② 수정 화면과 작성 화면이 같은 컴포넌트라 이동해도 입력값이 남음 ③ 로그인 만료(2시간) 뒤에도 로그인 상태로 보이고 오류만 표시 | ① 입력 확인 후 안내 ② 주소마다 화면을 새로 그림 ③ 401이면 로그아웃 처리 후 로그인 화면에서 만료 안내, 다시 로그인하면 보던 화면으로 | 배포 주소 브라우저 확인, ③은 화면 단위 테스트 추가 |
| 설계 문서와 구현 불일치 | 초기 설계는 "조건부 UPDATE"로 동시성을 막는다고 적었으나 구현은 행 잠금 | 보고서 작성 중 발견해 설계 문서를 구현에 맞게 수정 | `docs/design.md` |

</div>

## 4. 검증 결과

### 4.1 검증 방법

| 방법 | 대상 | 내용 |
| --- | --- | --- |
| 서버 자동 테스트 | 업무 규칙·권한·중복·일관성 | Vitest + supertest. 실제 PostgreSQL 테스트 DB 사용(행 잠금·CHECK 제약은 흉내 낼 수 없으므로). 테스트마다 빈 DB에서 시작하고, 끝날 때 **포인트 불변식**을 자동 검사 |
| 장애 주입 테스트 | 처리 도중 오류 | 포인트 기록 함수를 감싸 특정 장부 유형을 기록하는 순간 오류를 던지게 한 뒤, 데이터가 작업 전 상태로 남는지 확인 |
| 동시 요청 테스트 | 중복 요청 | 같은 요청을 `Promise.all`로 동시에 2~5번 보내 한 번만 처리되는지 확인 |
| 브라우저 화면 확인 | 실제 화면·배포 | `e2e/walkthrough.mjs`: 실제 Chrome으로 **배포 주소**에 접속해 15단계 흐름을 따라가며 결과를 확인 |
| 화면 단위 테스트 | 화면의 API 호출·표시 함수 | Vitest 11개. 상대 경로 `/api` 호출, 오류 응답 → 이유 표시, 로그인 만료 감지, HTTP 환경의 등록 키 생성(3.7 첫 번째 문제의 회귀 테스트) |
| 정적 검사 | 코드 | TypeScript 타입 검사, ESLint·oxlint, Prettier |
| CI | 저장소 | GitHub Actions가 푸시마다 PostgreSQL을 띄워 서버 테스트, 화면 단위 테스트, 정적 검사, 화면 빌드를 실행 |

### 4.2 자동 테스트 결과 요약

실행 명령: `cd server && npm test` — 실행 시각 <!-- TEST_TIME -->

<!-- TEST_SUMMARY -->

안내문의 검증 상황별로 대표 시나리오를 정리하면 다음과 같다. 전체 <!-- TEST_COUNT -->개의 기록은 **부록 A**에 있다.

| 검증 상황 | 준비 상태 | 수행 동작 | 예상 결과 | 실제 결과 |
| --- | --- | --- | --- | --- |
| 정상 처리 | 200P 요청이 완료 확인 대기, 도우미 잔액 1000 | 요청자가 완료 확인 | 200, COMPLETED, 도우미 1200, PAYOUT +200 기록, 다시 조회해도 '완료' | 통과 |
| 인증·권한 위반 | 앨리스의 모집 중 요청 | 밥이 취소 API 직접 호출 | 403, 상태 OPEN·앨리스 잔액 그대로 | 통과 |
| 인증·권한 위반 | 분쟁 1건 | 학생(도우미)이 자기에게 지급하는 판정 API 호출 | 403, 분쟁 OPEN·잔액 그대로 | 통과 |
| 입력 오류 | 학생 잔액 1000 | 제목 누락·보상 5/1001/10.5·지난 마감 등 7가지로 등록 | 모두 400 + 이유, 요청 0건, 잔액 1000 | 통과 |
| 상태 오류 | 이미 취소된 요청 | 다시 취소 | 409 "'모집 중' 상태에서만…", 환불 추가 없음 | 통과 |
| 상태 오류 | 매칭된 요청 | 새 지원, 요청자 취소 | 둘 다 409, MATCHED 유지 | 통과 |
| 중복 요청 | 같은 Idempotency-Key | 등록 5건 동시 전송 | 요청 1건, HOLD 1건, 잔액 900 | 통과 |
| 중복 요청 | 완료 확인 대기 요청 | 완료 확인 5건 동시 전송 | 200 1건·409 4건, PAYOUT 1건 | 통과 |
| 중복 요청 | 분쟁 1건, 관리자 2명 | 지급·환불 판정 동시 전송 | 1건만 처리, 두 잔액 합 보존 | 통과 |
| 처리 도중 오류 | 완료 확인 대기, PAYOUT 기록 시 오류 주입 | 완료 확인 → 오류 해제 후 재시도 | 500, 상태 SUBMITTED 유지·지급 0건 → 재시도 시 정상 지급 | 통과 |
| 처리 도중 오류 | 지원자 있는 요청, REFUND 기록 시 오류 주입 | 취소 | 500, 요청 OPEN·지원서 APPLIED·잔액 그대로 | 통과 |
| DB 최후 방어 | 요청 1건과 PAYOUT 1건 | DB에 직접 PAYOUT 한 번 더 저장 | UNIQUE 위반으로 거절 | 통과 |
| DB 최후 방어 | 장부 1건 | DB에 직접 장부 UPDATE·DELETE | 트리거가 거절, 장부 그대로 | 통과 |
| 반복 요청(공격) | 회원 1명 | 틀린 비밀번호 5번 후 올바른 비밀번호 | 6번째는 429·쿠키 없음, 15분 뒤 정상 로그인 | 통과 |

### 4.3 화면 확인 (배포 주소에서)

아래 화면은 모두 **배포 주소 http://s.jedutools.io:22226** 에서 `e2e/walkthrough.mjs`가 실제 Chrome으로 진행하며 찍은 것이다. 15개 확인 항목이 모두 통과했다.

<div class="shots">

<figure><img src="img/02-list.png"><figcaption><b>① 목록</b> — 앨리스로 로그인. 상단에 잔액 680P(시드 후 값)와 모집 중 요청이 보인다. 상태·분류 필터와 검색은 주소에 남아 새로고침해도 유지된다.</figcaption></figure>

<figure><img src="img/03-detail-owner.png"><figcaption><b>② 요청자의 상세</b> — 요청자에게만 지원자 2명의 메시지와 '도우미로 선택' 버튼이 보인다. 오른쪽 '할 수 있는 작업'은 서버가 계산한 actions로 그린다(지금은 취소만 가능).</figcaption></figure>

<figure><img src="img/04-selected.png"><figcaption><b>③ 도우미 선택 후</b> — 상태가 '진행 중'으로 바뀌고, 밥은 '선택됨', 캐롤은 '선택되지 않음'이 된다. 같은 트랜잭션에서 요청과 두 지원서가 함께 바뀐 결과다. 취소 버튼은 사라지고 분쟁 제기만 남는다(매칭 후 일방 취소 불가).</figcaption></figure>

<figure><img src="img/06-form-errors.png"><figcaption><b>④ 입력 오류</b> — 제목 1자, 내용 없음, 보상 5000P로 등록하면 서버가 거절하고 항목별 이유가 입력칸 아래에 표시된다. 잔액(610P)은 그대로다.</figcaption></figure>

<figure><img src="img/12-stale-error.png"><figcaption><b>⑤ 오래된 화면에서의 작업</b> — 다른 탭에서 이미 취소한 요청을 이 화면에서 다시 취소했다. 서버가 409로 거절해 이유를 보여 주고, 화면이 최신 상태(취소됨)로 다시 그려진다. 잔액은 610+120=730P로 환불이 한 번만 일어났다.</figcaption></figure>

<figure><img src="img/08-confirm-after.png"><figcaption><b>⑥ 완료 확인(지급)</b> — 캐롤이 '선형대수 필기' 요청의 완료를 확인. 진행 단계 4개가 모두 채워지고 "100P가 지급되었어요"가 표시된다. 종료된 요청이라 더 이상 버튼이 없다.</figcaption></figure>

<figure><img src="img/10-ledger.png"><figcaption><b>⑦ 포인트 장부</b> — 밥의 내 활동 › 포인트 내역. 가입 보너스 +1000, 요청 등록 -300·-80이 시간순으로 기록되고, 각 줄의 잔액이 이어진다. 묶인 80P는 분쟁 중인 요청의 보상이다. 잔액 620 + 묶인 80 + 캐롤에게 지급된 300 = 가입 보너스 1000으로 맞아떨어진다.</figcaption></figure>

<figure><img src="img/13-forbidden.png"><figcaption><b>⑧ 권한 없음</b> — 학생(밥)이 주소창에 관리자 화면 주소를 직접 입력하면 접근이 막힌다. 화면이 막지 않더라도 관리자 API 자체가 403을 돌려준다(자동 테스트로 확인).</figcaption></figure>

<figure><img src="img/11-admin-disputes.png"><figcaption><b>⑨ 관리자 분쟁 관리</b> — 처리 대기 분쟁의 당사자·사유를 보고 판정 사유(5자 이상)를 적어 지급 또는 환불을 선택한다.</figcaption></figure>

<figure><img src="img/14-resolved.png"><figcaption><b>⑩ 판정 완료</b> — '요청자에게 환불'로 판정한 결과가 판정 완료 탭에 사유·판정자와 함께 남는다. 요청은 '분쟁 종료'가 되고 80P가 밥에게 환불된다.</figcaption></figure>

</div>

<div class="keep">

브라우저 확인 실행 결과(배포 주소, 요약):

```text
<!-- WALKTHROUGH_LOG -->
```

</div>

### 4.4 해당하지 않는 항목, 실패한 테스트, 알려진 제한사항

**해당하지 않는 항목**: 안내문의 검증 상황(정상, 인증·권한, 입력·상태 오류, 중복 요청, 처리 도중 오류)은 모두 이 서비스에 해당하며 각각 자동 테스트가 있다.

**실패한 테스트**: 제출 시점 기준 실패한 자동 테스트는 없다. 개발 중 실패했다가 고친 사례는 3.7에 정리했다.

**알려진 제한사항**

| 제한 | 발생 조건과 영향 | 대응 방향 |
| --- | --- | --- |
| 로그인 제한이 서버 메모리에 있음 | 서버를 재시작하면 실패 기록이 사라지고, 서버를 여러 대로 늘리면 각자 따로 센다 | Redis 같은 공유 저장소로 이동 |
| HTTPS 미적용 | JCloud가 HTTP 포트만 제공. 같은 네트워크에서 쿠키가 노출될 수 있다 | 인증서 적용 시 `COOKIE_SECURE=true`로 바로 전환 가능하게 설정을 분리해 둠 |
| 마감이 지나도 요청이 자동으로 닫히지 않음 | 마감 후에는 새 지원만 막히고, 상태는 '모집 중'으로 남는다. 요청자는 기존 지원자 중 선택하거나 취소할 수 있다 | 정해진 시각에 상태를 바꾸는 배치 작업 |
| 진행 중 요청에 기한 강제 없음 | 도우미가 완료 보고를 하지 않으면 분쟁을 제기해야만 해결된다 | 진행 기한과 자동 분쟁 전환 |
| 회원 비활성화 화면 없음 | 비활성 처리 시 접근 차단은 동작하지만 비활성화는 DB에서 해야 한다 | 관리자 회원 관리 화면 |
| 등록 키가 만료되지 않음 | 키가 계속 쌓인다(사용자·키 쌍이라 기능 문제는 없음) | 일정 기간 후 정리 |
| 화면 컴포넌트 렌더링 테스트 없음 | 화면은 함수·API 호출 단위 테스트와 브라우저 확인(15단계)으로 검증. 컴포넌트를 따로 렌더링하는 테스트는 없다 | Testing Library로 핵심 화면 테스트 추가 |

## 5. 기여와 자료 활용

### 5.1 개인별 구현·검증 내용

개인 프로젝트이므로 모든 결과물의 책임은 작성자에게 있다. 작업은 AI 코딩 도구(5.2)와 함께 진행했으며, 역할은 다음과 같이 나뉘었다.

| 구분 | 작성자 | AI 도구 |
| --- | --- | --- |
| 기획 | 과제 목표(감점 없는 완성, 작은 단위 커밋), 주제 조건(안내문 예시와 겹치지 않고 트랜잭션·중복·권한이 드러나는 주제) 설정, 제안된 후보 중 주제 선택 | 주제 후보와 장단점 제안, 서비스 정의·범위 초안 |
| 설계 | 설계 문서 검토 | ERD·상태전이도·행동별 조건·API 명세 초안 |
| 구현 | 진행 방향 결정과 결과 확인 | 서버·화면·테스트 코드 작성, 리팩터링 |
| 배포 | JCloud 인스턴스 생성, 키 페어 발급·보관, 접속 정보 제공 | 포트 규칙 확인, Docker 설치·설정, 배포 스크립트, 문제 해결(MTU 등) |
| 검증 | 결과 확인 | 자동 테스트 <!-- TEST_COUNT -->개, 장애 주입·동시 요청 테스트, 배포 주소 브라우저 확인, CI |
| 문서 | 검토 | README, 설계 문서, 보고서 초안 |

### 5.2 AI 활용

- **사용 도구**: Claude Code (Anthropic, 모델 Claude Opus). 터미널에서 저장소 파일을 읽고 쓰며 명령을 실행하는 코딩 에이전트.
- **활용 범위**: 위 표의 설계·구현·테스트·배포·문서 작업 전반.
- **검증 방식**: AI가 작성한 코드를 그대로 믿지 않고, ① 타입 검사·린트, ② 실제 DB를 쓰는 자동 테스트(불변식 자동 검사 포함), ③ 배포 주소에서의 실제 브라우저 확인으로 동작을 확인했다. 아래는 이 검증으로 **AI가 처음 만든 결과물의 오류를 찾아 고친 사례**다.

| AI가 처음 만든 것 | 발견 방법 | 수정 내용 | 수정 후 확인 |
| --- | --- | --- | --- |
| 중복 등록 방지 키 생성에 `crypto.randomUUID()` 사용 | 배포 주소 브라우저 확인에서 등록 화면이 비어 보임 | HTTP에서도 동작하는 생성 함수로 교체 | 배포 주소 확인 15/15 통과 |
| 로그아웃: 사용자 정보를 먼저 지우고 이동 | 브라우저 확인에서 사용자 전환 시 이전 사용자 페이지로 이동 | 이동 후 로그아웃으로 순서 변경 | 브라우저 확인 사용자 전환 정상 |
| 보안 헤더 기본값(HTTPS 전제) | 배포 주소 콘솔 오류 | HTTP 배포에 맞지 않는 헤더만 끔 | 콘솔 오류 0건 |
| zod 3 방식의 `.strict(메시지)` 사용 | 타입 검사 실패(zod 4에서 변경된 API) | zod 4의 `z.strictObject(…, { error })`로 교체 | 타입 검사·입력 오류 테스트 통과 |
| 테스트 초기화에 `prisma migrate reset` 사용 | Prisma가 AI 도구의 파괴적 명령 실행을 차단 | 우회하지 않고 TRUNCATE 방식으로 설계 변경, 테스트 DB 이름 검사 추가 | 전체 테스트 통과 |
| 설계 문서의 동시성 설명(조건부 UPDATE) | 보고서 작성 중 코드와 대조 | 실제 구현(행 잠금)에 맞게 문서 수정 | 동시 요청 테스트 8개 통과 |
| 상태 오류 문구의 조사 처리("취소은(는)") | 브라우저 확인 화면 캡처 검토 | 문장 구조 변경 | 테스트·화면 확인 |
| 배포 명령을 sudo로 실행 | 다음 배포에서 git 권한 오류 | 소유자 복구, 스크립트 보완 | 이후 배포 정상 |
| 경계값 처리 누락(큰 본문·범위 밖 ID가 500), 화면 상태 재사용·로그인 만료 처리 누락 | 제출 전 최종 점검에서 경계값을 직접 보내 보고, 화면 이동 순서를 바꿔 가며 확인 | 3.7의 마지막 두 항목 | 자동 테스트 87개·화면 단위 테스트 11개 통과, 배포 주소 확인 |

### 5.3 외부 자료

| 자료 | 활용한 부분 |
| --- | --- |
| PostgreSQL 16 문서 — `SELECT … FOR UPDATE`(Explicit Locking), CHECK·UNIQUE 제약 | 행 잠금, DB 제약 설계 |
| Prisma 문서 — Interactive transactions, Raw queries, Migrate | 트랜잭션·잠금 쿼리, 마이그레이션 |
| Express 5, zod 4, helmet, bcryptjs, jsonwebtoken 공식 문서 | 서버 구성, 입력 검증, 보안 헤더, 인증 |
| IETF draft "The Idempotency-Key HTTP Header Field" (draft-ietf-httpapi-idempotency-key-header) | 중복 등록 방지 헤더 설계 |
| React 19, React Router 7, Vite 문서 | 화면 구성, 라우팅, 개발 프록시 |
| Vitest, supertest, Playwright 문서 | 자동 테스트, 장애 주입(`vi.mock`), 브라우저 확인 |
| Docker·Docker Compose 문서 — multi-stage build, healthcheck, daemon MTU 설정 | 배포 이미지, MTU 문제 해결 |
| JCloud 포털(jcloud.jedutools.io) | 인스턴스 생성, 외부 포트 규칙 확인 |
| MDN — `Crypto.randomUUID()`의 보안 컨텍스트 조건, `Crypto.getRandomValues()` | HTTP 환경 문제 원인 확인과 대체 구현 |

<div class="appendix">

## 부록 A. 자동 테스트 전체 기록

모든 테스트는 빈 테스트 DB에서 시작하고, 끝날 때 포인트 불변식(잔액 합 + 묶인 포인트 = 발행 포인트, 사용자별 잔액 = 장부 합)을 자동으로 검사한다. **실제 결과** 열은 보고서를 만들 때 `npm test`를 실행한 결과(Vitest JSON 보고서)에서 채웠다.

<!-- TEST_TABLE -->

</div>
