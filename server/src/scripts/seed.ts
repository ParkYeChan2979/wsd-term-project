/**
 * 시연용 예시 데이터를 만든다.
 *
 * - 테스트 계정 비밀번호는 저장소에 두지 않고 SEED_PASSWORD 환경변수로 받는다.
 * - 데이터를 DB에 직접 넣지 않고 서비스 함수를 거쳐 만들기 때문에
 *   업무 규칙과 포인트 장부(잔액 = 장부 합계)가 실제 사용과 똑같이 지켜진다.
 * - 이미 사용자가 있으면 아무것도 하지 않는다 (기존 데이터를 지우거나 덮어쓰지 않음).
 *
 * 실행: SEED_PASSWORD=... npm run db:seed        (개발)
 *       docker compose exec -e SEED_PASSWORD=... app node dist/scripts/seed.js   (배포)
 */
import { prisma } from '../lib/prisma.js';
import { hashPassword } from '../lib/password.js';
import type { AuthUser } from '../types/express.js';
import { signup } from '../modules/auth/auth.service.js';
import { cancelRequest, createRequest } from '../modules/requests/requests.service.js';
import { apply, selectHelper } from '../modules/applications/applications.service.js';
import { confirm, openDispute, submit } from '../modules/requests/lifecycle.service.js';

const DAY = 24 * 60 * 60 * 1000;
const inDays = (d: number) => new Date(Date.now() + d * DAY);

async function main() {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error(
      'SEED_PASSWORD 환경변수에 영문과 숫자를 포함한 8자 이상의 비밀번호를 설정하세요.',
    );
  }

  if ((await prisma.user.count()) > 0) {
    console.log('[seed] 이미 사용자가 있어 예시 데이터를 만들지 않습니다.');
    return;
  }

  // 관리자는 가입 API로 만들 수 없으므로 직접 만든다 (가입 보너스 없음).
  const admin = await prisma.user.create({
    data: {
      email: 'admin@pumasi.dev',
      nickname: '관리자',
      role: 'ADMIN',
      passwordHash: await hashPassword(password),
    },
  });

  const student = async (email: string, nickname: string): Promise<AuthUser> => {
    const u = await signup({ email, password, nickname });
    return { id: u.id, role: u.role, nickname: u.nickname };
  };
  const alice = await student('alice@pumasi.dev', '앨리스');
  const bob = await student('bob@pumasi.dev', '밥');
  const carol = await student('carol@pumasi.dev', '캐롤');

  const create = async (
    who: AuthUser,
    data: {
      title: string;
      description: string;
      category: 'STUDY' | 'ERRAND' | 'TECH' | 'ETC';
      rewardPoints: number;
      days: number;
    },
  ) => {
    const { request } = await createRequest(who.id, {
      title: data.title,
      description: data.description,
      category: data.category,
      rewardPoints: data.rewardPoints,
      dueAt: inDays(data.days),
    });
    return request.id;
  };

  // 1) 모집 중 + 지원자 2명 → 앨리스가 도우미를 고르는 장면을 시연
  const r1 = await create(alice, {
    title: '자료구조 과제 코드 리뷰 부탁드려요',
    description:
      '연결 리스트 삭제 함수에서 메모리 누수가 나는 것 같아요. 30분 정도 같이 봐 주실 분 찾습니다.',
    category: 'TECH',
    rewardPoints: 150,
    days: 29, // 채점 기간에도 지원할 수 있도록 마감을 최대(30일)에 가깝게 둔다
  });
  await apply(r1, bob, {
    message: 'C로 자료구조 조교를 했었어요. 디스코드로 화면 공유하며 봐 드릴게요.',
  });
  await apply(r1, carol, { message: '오늘 저녁 7시 이후에 가능합니다!' });

  // 2) 모집 중 + 지원자 없음 → 수정 가능 상태
  await create(alice, {
    title: 'React 상태 관리 질문',
    description: 'useState와 useReducer 중 무엇을 써야 할지 설명해 주실 분을 찾아요.',
    category: 'TECH',
    rewardPoints: 120,
    days: 29,
  });

  // 3) 진행 중 (밥이 도우미)
  const r3 = await create(alice, {
    title: '도서관 책 반납 대신 해 주실 분',
    description:
      '중앙도서관에 책 2권 반납해야 하는데 수업이 계속 겹쳐서요. 학생회관에서 전달할게요.',
    category: 'ERRAND',
    rewardPoints: 50,
    days: 10,
  });
  const a3 = await apply(r3, bob, { message: '마침 도서관 가는 길이에요.' });
  await selectHelper(r3, alice, a3.id);

  // 4) 완료 확인 대기 (앨리스가 도우미, 캐롤이 확인할 차례)
  const r4 = await create(carol, {
    title: '선형대수 필기 공유해 주세요',
    description: '지난주 고유값 단원 필기를 못 했어요. 사진으로 공유해 주시면 됩니다.',
    category: 'STUDY',
    rewardPoints: 100,
    days: 12,
  });
  const a4 = await apply(r4, alice, { message: '깔끔하게 정리한 필기 있어요.' });
  await selectHelper(r4, carol, a4.id);
  await submit(r4, alice);

  // 5) 완료 (캐롤이 도우미로 300P를 받음)
  const r5 = await create(bob, {
    title: '이사 짐 옮기기 도와주세요',
    description: '기숙사 3층에서 1층까지 박스 5개 옮길 분 구합니다. 20분이면 끝나요.',
    category: 'ERRAND',
    rewardPoints: 300,
    days: 7,
  });
  const a5 = await apply(r5, carol, { message: '힘 좋습니다!' });
  await selectHelper(r5, bob, a5.id);
  await submit(r5, carol);
  await confirm(r5, bob);

  // 6) 분쟁 중 → 관리자가 판정하는 장면을 시연
  const r6 = await create(bob, {
    title: '동아리 포스터 디자인 피드백',
    description: '홍보 포스터 시안 2개 중 어떤 게 나은지, 개선점을 알려 주세요.',
    category: 'ETC',
    rewardPoints: 80,
    days: 14,
  });
  const a6 = await apply(r6, alice, { message: '시각디자인 복수전공 중이에요.' });
  await selectHelper(r6, bob, a6.id);
  await submit(r6, alice);
  await openDispute(r6, bob, '피드백을 받기로 했는데 한 줄짜리 답변만 받았습니다.');

  // 7) 취소됨 (포인트 환불)
  const r7 = await create(carol, {
    title: '알고리즘 스터디 장소 예약',
    description: '토요일 오후 스터디룸 예약해 주실 분.',
    category: 'ETC',
    rewardPoints: 40,
    days: 12,
  });
  await cancelRequest(r7, carol);

  console.log('[seed] 예시 데이터를 만들었습니다.');
  console.log(`  관리자: ${admin.email}`);
  console.log('  학생: alice@pumasi.dev, bob@pumasi.dev, carol@pumasi.dev');
  console.log('  비밀번호: SEED_PASSWORD로 설정한 값');
}

main()
  .catch((err) => {
    console.error('[seed] 실패:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
