# JCloud 배포 가이드

## 배포 환경

| 항목 | 값 |
|---|---|
| 클라우드 | JCloud (https://jcloud.jedutools.io, OpenStack 기반) |
| 인스턴스 | Ubuntu 24.04, 4 vCPU, 3.8 GB RAM |
| 내부 IP | 10.0.2.226 |
| 서비스 주소 | **http://s.jedutools.io:22226** (외부 22226 → 인스턴스 80 → 컨테이너 3000) |
| SSH | `ssh -i <키파일> -p 12226 ubuntu@s.jedutools.io` (외부 12226 → 인스턴스 7777) |

### JCloud 외부 포트 규칙
인스턴스 IP가 `10.0.A.BCD`일 때 외부 포트는 `서비스번호 × 10000 + A × 1000 + BCD`이다.

| 서비스 번호 | 인스턴스 포트 | 이 프로젝트의 외부 포트 |
|---|---|---|
| 1 | 7777 (SSH) | 12226 |
| 2 | 80 (HTTP) | **22226** |
| 3 | 443 | 32226 |
| 4 | 3000 | 42226 |
| 5 | 8080 | 52226 |

## 구성

```
브라우저 ──▶ s.jedutools.io:22226 ──▶ 인스턴스:80 ──▶ app 컨테이너:3000 ──▶ db 컨테이너:5432
                                                     (Express API + 화면)     (PostgreSQL 16)
```

- `docker-compose.yml`이 `db`(PostgreSQL)와 `app`(API 서버)을 함께 실행한다.
- DB 데이터는 `db-data` 볼륨에 저장되어 컨테이너를 다시 만들어도 유지된다.
- `app`은 시작할 때마다 `prisma migrate deploy`로 새 마이그레이션을 적용한다.

## 최초 설치 (서버에서 1회)

```bash
# 1. Docker 설치 (공식 apt 저장소)
sudo apt-get update && sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
  https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt-get update && sudo apt-get install -y docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker ubuntu   # 다시 로그인하면 sudo 없이 docker 사용 가능

# 2. Docker MTU를 인스턴스 네트워크(1450)에 맞춘다 (아래 '문제 해결' 참고)
echo '{"mtu": 1450, "default-network-opts": {"bridge": {"com.docker.network.driver.mtu": "1450"}}}' \
  | sudo tee /etc/docker/daemon.json
sudo systemctl restart docker

# 3. 코드 받기와 환경변수 설정 (비밀값은 서버에서 무작위 생성)
git clone https://github.com/ParkYeChan2979/wsd-term-project.git
cd wsd-term-project
cp .env.example .env
sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 16)/" .env
sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env
chmod 600 .env

# 4. 실행
./scripts/deploy.sh
```

## 업데이트 배포

```bash
ssh -i <키파일> -p 12226 ubuntu@s.jedutools.io
cd wsd-term-project && ./scripts/deploy.sh
```

`deploy.sh`는 sudo 없이 실행한다(ubuntu 사용자가 docker 그룹에 있음). sudo로 실행하면 git이 받은 파일의 소유자가
root가 되어 다음 `git pull`이 실패하므로, 스크립트는 sudo로 실행되어도 git만은 원래 사용자로 실행한다.

## 시연 데이터 만들기·되돌리기

시드는 빈 DB에서만 동작한다(사용자가 있으면 건너뜀). 시연·화면 확인으로 데이터가 바뀐 뒤 처음 상태로 되돌릴 때:

```bash
docker compose down -v            # DB 볼륨까지 삭제 (시연 데이터만 있을 때만!)
./scripts/deploy.sh               # 다시 띄우면 마이그레이션이 적용된 빈 DB
docker compose exec -T -e SEED_PASSWORD='영문+숫자 8자 이상' app node dist/scripts/seed.js
```

시드 비밀번호는 저장소에 두지 않는다. 서버의 저장소 밖 파일(권한 600)에 보관하고 `"$(cat 파일)"`로 넘긴다.

## 상태 확인

```bash
docker compose ps                 # 컨테이너 상태 (healthy 여부)
docker compose logs app --tail 50 # 서버 로그
curl http://s.jedutools.io:22226/api/health   # 외부에서 확인
./scripts/db-snapshot.sh          # 잔액, 최근 요청·장부, 포인트 불변식 (읽기 전용)
```

## 문제 해결: 컨테이너 안에서 다운로드가 멈춤

- **증상**: `docker compose up --build` 중 `apt-get update`가 끝나지 않거나 exit code 100으로 실패한다.
- **원인**: 인스턴스 네트워크(ens3)의 MTU는 1450인데 Docker 브리지는 기본값 1500을 쓴다.
  1450보다 큰 패킷이 중간에서 버려져 HTTPS 다운로드가 멈춘다. OpenStack(VXLAN) 환경에서 흔한 문제다.
- **확인**: `ip -o link show` → `ens3 mtu 1450`, `docker0 mtu 1500`
- **해결**: `/etc/docker/daemon.json`에 MTU 1450을 설정하고 Docker를 재시작한다 (최초 설치 2단계).
