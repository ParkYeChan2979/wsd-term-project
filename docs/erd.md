# ERD

```mermaid
erDiagram
    User ||--o{ HelpRequest : "요청 (requester)"
    User ||--o{ HelpRequest : "도움 (helper)"
    User ||--o{ Application : "지원"
    User ||--o{ PointLedger : "포인트 기록"
    User ||--o{ Dispute : "분쟁 제기"
    User ||--o{ IdempotencyKey : "멱등성 키"
    HelpRequest ||--o{ Application : "지원서"
    HelpRequest ||--o{ PointLedger : "관련 기록"
    HelpRequest ||--o| Dispute : "분쟁 (최대 1건)"

    User {
        int id PK
        string email UK
        string passwordHash
        string nickname
        enum role "STUDENT | ADMIN"
        int pointBalance "CHECK >= 0"
        boolean isActive
        datetime createdAt
        datetime updatedAt
    }
    HelpRequest {
        int id PK
        int requesterId FK
        int helperId FK "nullable, 선택 후 설정"
        string title
        string description
        enum category "STUDY | ERRAND | TECH | ETC"
        int rewardPoints "10 ~ 1000"
        datetime dueAt
        enum status "OPEN | MATCHED | SUBMITTED | COMPLETED | CANCELLED | DISPUTED | RESOLVED"
        datetime createdAt
        datetime updatedAt
    }
    Application {
        int id PK
        int requestId FK
        int applicantId FK
        string message
        enum status "APPLIED | SELECTED | REJECTED | WITHDRAWN"
        datetime createdAt
        datetime updatedAt
    }
    PointLedger {
        int id PK
        int userId FK
        int requestId FK "nullable"
        enum type "SIGNUP_BONUS | HOLD | PAYOUT | REFUND"
        int amount "부호 있음: 지급 +, 차감 -"
        int balanceAfter
        datetime createdAt
    }
    Dispute {
        int id PK
        int requestId FK,UK
        int openedById FK
        string reason
        enum status "OPEN | RESOLVED"
        enum resolution "PAY_HELPER | REFUND_REQUESTER, nullable"
        string resolutionNote "nullable"
        int resolvedById FK "nullable"
        datetime createdAt
        datetime resolvedAt
    }
    IdempotencyKey {
        int id PK
        int userId FK
        string key
        int requestId FK "nullable"
        datetime createdAt
    }
```

## 제약조건

| 테이블 | 제약 | 막는 상황 |
|---|---|---|
| User | `UNIQUE(email)` | 같은 이메일로 중복 가입 |
| User | `CHECK (point_balance >= 0)` | 잔액이 음수가 되는 버그 |
| Application | `UNIQUE(request_id, applicant_id)` | 같은 요청에 두 번 지원 |
| PointLedger | `UNIQUE(request_id, type)` | 같은 요청에 지급·환불이 두 번 기록 |
| Dispute | `UNIQUE(request_id)` | 한 요청에 분쟁 두 건 |
| IdempotencyKey | `UNIQUE(user_id, key)` | 같은 등록 요청이 두 번 처리 |
| HelpRequest | `CHECK (reward_points BETWEEN 10 AND 1000)` | 범위를 벗어난 보상 |
| PointLedger | `CHECK (amount <> 0)` | 의미 없는 0원 기록 |
| PointLedger | 트리거 `point_ledger_append_only` (UPDATE·DELETE 거절) | 기록된 장부를 고치거나 지워 정산 이력을 바꾸는 것 (DB에 직접 접속해도 거절) |
