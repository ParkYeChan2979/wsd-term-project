# 캠퍼스 품앗이

[![CI](https://github.com/ParkYeChan2979/wsd-term-project/actions/workflows/ci.yml/badge.svg)](https://github.com/ParkYeChan2979/wsd-term-project/actions/workflows/ci.yml)

학생이 포인트를 걸고 도움을 요청하면 다른 학생이 지원하고, 요청자가 도우미를 골라 일이 끝나면 포인트가 넘어가는 **교내 도움 교환 서비스**입니다.
요청을 올릴 때 포인트를 맡겨 두고(에스크로), 완료를 확인하면 도우미에게 지급하고, 취소하면 돌려줍니다.
분쟁이 생기면 관리자가 지급 또는 환불로 결정합니다.

- 배포 주소: **http://s.jedutools.io:22226**
- 헬스체크: http://s.jedutools.io:22226/api/health
- 보고서: [docs/report.pdf](docs/report.pdf)
- 테스트 계정의 비밀번호는 저장소에 두지 않고 LMS 제출물에만 적었습니다.

| 계정             | 역할 | 시연 데이터                           |
| ---------------- | ---- | ------------------------------------- |
| admin@pumasi.dev | 관리자 | 분쟁 처리                             |
| alice@pumasi.dev | 학생 | 모집 중 요청(지원자 2명), 진행 중 요청 |
| bob@pumasi.dev   | 학생 | 분쟁 중 요청, 완료 요청               |
| carol@pumasi.dev | 학생 | 완료 확인 대기 요청, 취소된 요청      |

### 기능 확인 순서 (배포 주소에서)

1. **alice**로 로그인 → 상단에 잔액 680P가 보입니다. 목록에서 "자료구조 과제 코드 리뷰"를 엽니다.
2. 지원자 2명 중 **밥을 도우미로 선택** → 상태가 '진행 중'으로 바뀌고, 캐롤의 지원은 자동으로 거절됩니다.
3. **요청하기**에서 새 요청을 등록(예: 보상 70P) → 잔액이 610P로 줄어듭니다. 내 활동 › 포인트 내역에 '요청 등록 (보상 묶어둠)' -70P가 기록됩니다.
   - 빈 제목이나 1000P 초과 보상으로 등록하면 이유가 표시되고 저장되지 않습니다.
4. 로그아웃 후 **carol**로 로그인 → "선형대수 필기" 요청(확인 대기)에서 **완료 확인** → 앨리스에게 100P가 지급됩니다.
5. **bob**으로 로그인 → 3에서 만든 요청에 지원합니다. 주소창에 `/admin/disputes`를 입력하면 권한 없음이 표시됩니다.
6. **admin**으로 로그인 → 상단 '분쟁 관리'에서 "포스터 피드백" 분쟁을 지급 또는 환불로 처리합니다.

관리자 화면은 관리자 계정으로 로그인하면 상단 메뉴에 '분쟁 관리'로 나타납니다(`/admin/disputes`).

## 주요 기능

| 영역        | 내용                                                                                    |
| ----------- | --------------------------------------------------------------------------------------- |
| 회원        | 가입(비밀번호 bcrypt 해시, 가입 보너스 1000P), 로그인/로그아웃(JWT, httpOnly 쿠키)      |
| 도움 요청   | 등록(포인트 맡기기), 목록(상태·분류·검색·페이지), 상세, 수정(지원자 없을 때), 취소(환불) |
| 지원        | 지원, 철회, 도우미 선택(나머지 지원자는 자동 거절)                                      |
| 진행        | 완료 보고(도우미) → 완료 확인(요청자, 지급), 분쟁 신청(양쪽 당사자)                     |
| 관리자      | 분쟁 목록, 도우미 지급/요청자 환불로 처리                                               |
| 내 활동     | 내 요청, 내 지원, 포인트 내역(장부)                                                     |

삭제 대신 **취소·철회·비활성화**로 남깁니다. 포인트 장부와 맞아야 하므로 기록을 지우지 않습니다. (이유: [docs/design.md](docs/design.md))

### 정합성을 지키는 방법

- **트랜잭션**: 포인트가 움직이는 작업(등록·취소·완료·분쟁 처리)은 상태 변경과 장부 기록을 한 트랜잭션에서 처리합니다. 중간에 실패하면 모두 되돌립니다.
- **동시 요청**: 요청 행을 `SELECT … FOR UPDATE`로 잠근 뒤 권한과 상태를 확인합니다. 잔액 차감은 `잔액 >= 금액` 조건부 UPDATE로 처리합니다.
- **중복 요청**: 요청 등록은 `Idempotency-Key` 헤더로 같은 요청을 한 번만 처리합니다. 지원·장부·이메일은 DB UNIQUE 제약으로 막습니다.
- **권한**: 모든 작업에서 서버가 로그인 → 역할·소유자 → 상태 순서로 확인합니다. 화면의 버튼은 서버가 계산한 `actions`로만 보입니다.
- **불변식**: `모든 잔액 + 맡겨 둔 포인트 = 지급한 가입 보너스 합`. 테스트가 끝날 때마다 검사합니다. 장부는 DB 트리거로 추가만 허용합니다.
- **로그인 보호**: 같은 IP·이메일로 15분 안에 5번 틀리면 남은 시간 동안 429로 막습니다.

## 기술 스택

| 구분     | 사용 기술                                                        |
| -------- | ---------------------------------------------------------------- |
| 서버     | Node.js 22, TypeScript, Express 5, Prisma 6, zod 4, bcryptjs, JWT |
| DB       | PostgreSQL 16                                                    |
| 화면     | React 19, React Router 7, Vite                                   |
| 테스트   | Vitest, supertest (실제 PostgreSQL 테스트 DB 사용)               |
| 배포     | Docker Compose (JCloud Ubuntu 24.04)                             |

## 폴더 구조

```
.
├── server/                 API 서버
│   ├── prisma/             스키마와 마이그레이션(CHECK 제약 포함)
│   ├── src/
│   │   ├── modules/        auth, requests, applications, points, me, admin
│   │   ├── middlewares/    인증·권한, 입력 검증, 오류 응답
│   │   └── scripts/seed.ts 시연용 예시 데이터
│   └── tests/              자동 테스트
├── web/                    React 화면 (빌드 결과를 서버가 함께 제공)
├── docs/                   설계(ERD·상태도·API), 배포 가이드, 보고서
├── scripts/deploy.sh       서버 업데이트 배포
├── Dockerfile              화면 빌드 → 서버 빌드 → 실행 이미지
└── docker-compose.yml      PostgreSQL + 앱
```

## 실행 방법 1: Docker Compose (권장)

Docker만 있으면 됩니다. DB와 앱이 함께 뜨고, 앱이 시작할 때 마이그레이션을 적용합니다.

```bash
git clone https://github.com/ParkYeChan2979/wsd-term-project.git
cd wsd-term-project
cp .env.example .env
# .env를 열어 POSTGRES_PASSWORD, JWT_SECRET을 바꿉니다. 예: openssl rand -hex 32
docker compose up -d --build
curl http://localhost/api/health      # {"status":"ok","db":"ok",...}
```

브라우저에서 `http://localhost`(APP_PORT를 바꿨다면 그 포트)로 접속합니다.

예시 데이터 넣기(빈 DB에서 한 번):

```bash
docker compose exec -e SEED_PASSWORD='영문과숫자8자이상' app node dist/scripts/seed.js
```

JCloud 배포 절차와 문제 해결은 [docs/deploy.md](docs/deploy.md)에 있습니다.

## 실행 방법 2: 로컬 개발

필요한 것: Node.js 22.9 이상 (`--env-file-if-exists` 사용), PostgreSQL 16

```bash
# 1. DB 만들기
createdb pumasi_dev
createdb pumasi_test        # 테스트용

# 2. 서버
cd server
npm install
cp .env.example .env        # DATABASE_URL, JWT_SECRET, SEED_PASSWORD 수정
npm run db:deploy           # 마이그레이션 적용(테이블 생성)
npm run db:seed             # 예시 계정·요청 생성
npm run dev                 # http://localhost:3000

# 3. 화면 (다른 터미널)
cd web
npm install
npm run dev                 # http://localhost:5173 (/api는 3000으로 프록시)
```

빌드한 화면을 서버 하나로 띄우려면 `web`에서 `npm run build` 후 `server`에서 `npm run build && npm start`를 실행합니다. 서버가 `web/dist`를 함께 제공합니다.

## 환경변수

`.env` 파일은 저장소에 올리지 않습니다. 항목 설명은 각 `.env.example`에도 적혀 있습니다.

**server/.env** (로컬 개발)

| 이름             | 설명                                                    | 예시                                              |
| ---------------- | ------------------------------------------------------- | ------------------------------------------------- |
| `NODE_ENV`       | development, test, production                           | `development`                                     |
| `PORT`           | API 서버 포트                                           | `3000`                                            |
| `DATABASE_URL`   | PostgreSQL 접속 주소                                    | `postgresql://USER:PASSWORD@localhost:5432/pumasi_dev` |
| `JWT_SECRET`     | 로그인 토큰 서명 키(16자 이상 임의 문자열)              | `openssl rand -hex 32` 결과                       |
| `JWT_EXPIRES_IN` | 로그인 유지 시간                                        | `2h`                                              |
| `COOKIE_SECURE`  | HTTPS로 제공할 때만 `true`                              | `false`                                           |
| `SIGNUP_BONUS`   | 가입 시 지급 포인트                                     | `1000`                                            |
| `SEED_PASSWORD`  | `db:seed`가 만드는 계정의 비밀번호(영문+숫자 8자 이상)  | 직접 정함                                         |

**server/.env.test**: 위와 같은 항목입니다. `DATABASE_URL`의 DB 이름에 `test`가 들어가야 합니다. 들어가지 않으면 개발 DB를 지우지 않도록 테스트가 시작되지 않습니다.

**.env** (Docker Compose, 저장소 최상위)

| 이름                                               | 설명                                         |
| -------------------------------------------------- | -------------------------------------------- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | DB 계정과 이름. 앱의 DATABASE_URL을 이 값으로 만듭니다 |
| `JWT_SECRET`, `JWT_EXPIRES_IN`, `COOKIE_SECURE`, `SIGNUP_BONUS` | 위 표와 같음                   |
| `APP_PORT`                                         | 호스트에서 열 포트(기본 80)                  |

## DB 초기화와 시드

| 작업                 | 명령 (server 폴더)          | 설명                                                         |
| -------------------- | --------------------------- | ------------------------------------------------------------ |
| 테이블 만들기        | `npm run db:deploy`         | `prisma/migrations`를 순서대로 적용                          |
| 예시 데이터          | `npm run db:seed`           | 관리자 1명, 학생 3명, 상태별 요청 7건. 사용자가 이미 있으면 건너뜀 |
| 처음부터 다시        | `npm run db:reset`          | DB를 비우고 마이그레이션을 다시 적용(개발용). 이후 `db:seed`  |
| 스키마 변경 시       | `npm run db:migrate`        | 새 마이그레이션 생성(개발용)                                 |

시드 후 잔액: alice 680P, bob 620P, carol 1200P. 맡겨 둔 포인트(진행 중 요청 보상)를 더하면 3000P입니다.

## 테스트

### 서버 자동 테스트

```bash
cd server
cp .env.test.example .env.test   # DATABASE_URL을 pumasi_test로
npm test
```

- 테스트 DB에 마이그레이션을 적용하고, 테스트마다 테이블을 비운 뒤 시작합니다.
- 10개 파일, 87개 테스트: 인증(로그인 시도 제한 포함), 요청 CRUD, 지원, 진행 단계, 관리자, 내 활동, 트랜잭션 롤백(장애 주입), DB 제약(장부 트리거 포함), 잘못된 HTTP 입력(큰 본문, 범위 밖 ID), 헬스체크.
- GitHub Actions가 푸시마다 PostgreSQL을 띄워 같은 테스트와 타입·린트·포맷 검사를 실행합니다([.github/workflows/ci.yml](.github/workflows/ci.yml)).
- 각 테스트가 끝나면 포인트 불변식을 자동으로 검사합니다.
- 시나리오별 전제·행동·기대 결과·실제 결과는 보고서의 검증 장에 정리했습니다.

### 화면 단위 테스트

```bash
cd web && npm test
```

API 호출 도우미(상대 경로 `/api`, 오류 → 이유 표시, 로그인 만료 감지)와 표시·키 생성 함수를 검사합니다. HTTP 배포에서 `crypto.randomUUID`가 없어
등록 화면이 멈췄던 문제의 회귀 테스트가 포함되어 있습니다.

### 화면 확인 (브라우저 자동화)

실제 Chrome으로 로그인부터 지급·분쟁 판정까지 15단계를 따라가며 결과를 확인합니다. 시드 직후의 데이터가 필요합니다.
Chrome이 설치되어 있어야 합니다.

```bash
cd e2e
npm install
SEED_PASSWORD='시드 비밀번호' npm run walkthrough -- http://localhost:3000
# 배포 서버: ... -- http://s.jedutools.io:22226
```

각 단계가 ✓/✗로 출력되고, 화면은 `e2e/shots/`에 저장됩니다. 실행하면 데이터가 바뀌므로, 다시 돌리려면 DB를 다시 시드합니다.

### 정적 검사

```bash
cd server && npm run typecheck && npm run lint
cd web && npm run typecheck && npm run lint
```

## 문서

| 문서                           | 내용                                             |
| ------------------------------ | ------------------------------------------------ |
| [docs/design.md](docs/design.md) | 서비스 정의, 상태 전이도, 작업별 권한·조건, 정합성 설계 |
| [docs/erd.md](docs/erd.md)       | ERD와 제약 조건                                  |
| [docs/api.md](docs/api.md)       | API 목록, 요청·응답 형식, 오류 코드              |
| [docs/deploy.md](docs/deploy.md) | JCloud 배포 절차, 포트 규칙, 문제 해결           |
| [docs/code-guide.md](docs/code-guide.md) | 주요 코드 위치와 동작, 예상 질문과 답 |
| [docs/demo-script.md](docs/demo-script.md) | 시연 영상 순서와 설명 |
| [docs/report.pdf](docs/report.pdf) | 최종 보고서                                    |
