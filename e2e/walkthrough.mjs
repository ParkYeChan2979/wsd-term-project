/**
 * 화면 확인 자동화: 실제 브라우저(Chrome)로 배포된 서비스의 핵심 흐름을 따라가며 결과를 확인한다.
 * 시드 직후의 데이터(npm run db:seed)를 전제로 한다. 실행하면 데이터가 바뀌므로, 다시 돌리려면 DB를 다시 시드한다.
 *
 *   SEED_PASSWORD=... node walkthrough.mjs http://s.jedutools.io:22226 [스크린샷 폴더]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const SHOTS = process.argv[3] ?? 'shots';
const PW = process.env.SEED_PASSWORD;
if (!PW) {
  console.error('SEED_PASSWORD 환경변수가 필요합니다.');
  process.exit(1);
}
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'ko-KR' });
const page = await ctx.newPage();
page.on('dialog', (d) => d.accept()); // "취소할까요?" 같은 확인 창은 승인
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

let step = 0;
function check(label, actual, expected) {
  step += 1;
  const ok = typeof expected === 'function' ? expected(actual) : actual === expected;
  console.log(`${ok ? '✓' : '✗'} ${String(step).padStart(2)}. ${label}: ${JSON.stringify(actual)}`);
  if (!ok) {
    console.error(`   기대값: ${typeof expected === 'function' ? '(조건)' : JSON.stringify(expected)}`);
    process.exitCode = 1;
  }
}
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const text = async (sel) => (await page.textContent(sel))?.trim();

async function login(email) {
  await page.goto(`${BASE}/login`);
  await page.fill('#email', email);
  await page.fill('#password', PW);
  await page.click('button:has-text("로그인")');
  await page.waitForURL(`${BASE}/`);
}
async function logout() {
  await page.click('button:has-text("로그아웃")');
  await page.waitForURL(`${BASE}/login`);
}

try {
  // 1. 로그인하지 않으면 로그인 화면으로 보낸다.
  await page.goto(`${BASE}/`);
  await page.waitForURL(/\/login/);
  check('비로그인 접근 → 로그인 화면', new URL(page.url()).pathname, '/login');
  await shot('01-login');

  // 2. 틀린 비밀번호는 거절된다.
  await page.fill('#email', 'alice@pumasi.dev');
  await page.fill('#password', 'wrongpass1');
  await page.click('button:has-text("로그인")');
  await page.waitForSelector('.alert-error');
  check('틀린 비밀번호', await text('.alert-error'), '이메일 또는 비밀번호가 올바르지 않습니다.');

  // 2-1. 같은 이메일로 계속 틀리면 잠시 막히고 이유가 표시된다. (가입되지 않은 이메일을 써서 시드 계정에 영향 없음)
  await page.fill('#email', `throttle-${Date.now()}@pumasi.dev`);
  for (let i = 0; i < 6; i += 1) {
    await page.click('button:has-text("로그인")');
    await page.waitForResponse((r) => r.url().endsWith('/api/auth/login'));
  }
  await page.waitForSelector('.alert-error:has-text("너무 많습니다")');
  check('로그인 6번째 시도', await text('.alert-error'), (v) => v.startsWith('로그인 시도가 너무 많습니다'));

  // 3. 앨리스 로그인 → 목록과 잔액
  await login('alice@pumasi.dev');
  await page.waitForSelector('.request-item');
  check('앨리스 잔액', await text('.balance-chip'), '680P');
  await shot('02-list');

  // 4. 지원자 2명 중 밥을 도우미로 선택
  await page.click('text=자료구조 과제 코드 리뷰');
  await page.waitForSelector('text=지원자 2명');
  await shot('03-detail-owner');
  await page.click('.application:has-text("밥") button:has-text("도우미로 선택")');
  await page.waitForSelector('.alert-success');
  check('도우미 선택', await text('.alert-success'), '밥님을 도우미로 선택했어요.');
  await page.waitForSelector('.badge:has-text("진행 중")');
  await shot('04-selected');

  // 5. 새 요청 등록 → 보상만큼 잔액이 묶인다.
  await page.click('nav >> text=요청하기');
  await page.fill('#title', '화면 확인용 요청');
  await page.fill('#description', '브라우저 자동화로 만든 요청');
  await page.fill('#rewardPoints', '70');
  await shot('05-form');
  await page.click('button:has-text("등록하기")');
  await page.waitForURL(/\/requests\/\d+$/);
  await page.waitForSelector('h1:has-text("화면 확인용 요청")');
  check('등록 후 잔액', await text('.balance-chip'), '610P');
  const newUrl = page.url();

  // 6. 새로고침해도 저장 결과가 보인다.
  await page.reload();
  await page.waitForSelector('h1:has-text("화면 확인용 요청")');
  check('새로고침 후 제목', await text('h1'), '화면 확인용 요청');

  // 7. 입력 오류는 항목별 이유가 표시되고 저장되지 않는다.
  await page.click('nav >> text=요청하기');
  await page.fill('#title', 'a');
  await page.fill('#rewardPoints', '5000');
  await page.click('button:has-text("등록하기")');
  await page.waitForSelector('.field-error');
  check('입력 오류 메시지', await page.locator('.field-error').allTextContents(), (v) =>
    ['제목은 2자 이상', '내용을 입력', '1000P 이하'].every((m) => v.some((x) => x.includes(m))),
  );
  await shot('06-form-errors');

  // 8. 화면이 오래된 상태: 다른 탭에서 먼저 취소된 요청을 다시 취소 → 서버가 거절하고 화면이 최신으로 바뀐다.
  await page.goto(`${BASE}/`);
  await page.click('text=React 상태 관리 질문');
  await page.waitForSelector('button:has-text("요청 취소")');
  const staleId = page.url().split('/').pop();
  await page.evaluate(
    (id) => fetch(`/api/requests/${id}/cancel`, { method: 'POST', credentials: 'include' }),
    staleId,
  );
  await page.click('button:has-text("요청 취소")');
  await page.waitForSelector('.alert-error');
  await page.waitForSelector('.badge:has-text("취소됨")');
  check('이미 취소된 요청 다시 취소', await text('.alert-error'), (v) => v.includes('모집 중'));
  check('환불은 한 번만(610 + 120)', await text('.balance-chip'), '730P');
  await shot('12-stale-error');

  // 9. 캐롤: 완료 확인 → 도우미(앨리스)에게 지급
  await logout();
  await login('carol@pumasi.dev');
  await page.selectOption('select[aria-label="상태"]', 'SUBMITTED');
  await page.click('text=선형대수 필기 공유해 주세요');
  await page.waitForSelector('button:has-text("완료 확인")');
  await shot('07-confirm-before');
  await page.click('button:has-text("완료 확인")');
  await page.waitForSelector('.alert-success');
  check('완료 확인', await text('.alert-success'), '완료를 확인했어요. 100P가 지급되었어요.');
  await shot('08-confirm-after');

  // 10. 밥: 앨리스의 새 요청에 지원, 포인트 내역 확인
  await logout();
  await login('bob@pumasi.dev');
  await page.goto(newUrl);
  await page.fill('#apply-message', '제가 도와드릴게요');
  await page.click('button:has-text("지원하기")');
  await page.waitForSelector('.alert-success');
  check('지원', await text('.alert-success'), (v) => v.startsWith('지원했어요'));
  await shot('09-applied');
  await page.goto(`${BASE}/me?tab=ledger`);
  await page.waitForSelector('.table');
  await shot('10-ledger');

  // 11. 학생은 관리자 화면에 들어갈 수 없다.
  await page.goto(`${BASE}/admin/disputes`);
  await page.waitForSelector('.alert-error');
  check('학생의 관리자 화면 접근', await text('.alert-error'), '이 화면에 접근할 권한이 없습니다.');
  await shot('13-forbidden');

  // 12. 관리자: 분쟁을 요청자 환불로 판정
  await logout();
  await login('admin@pumasi.dev');
  await page.click('nav >> text=분쟁 관리');
  await page.waitForSelector('text=동아리 포스터');
  await shot('11-admin-disputes');
  await page.fill('textarea[aria-label="판정 사유"]', '피드백 내용이 약속보다 부족하여 환불');
  await page.click('button:has-text("요청자에게 환불")');
  await page.waitForSelector('text=처리할 분쟁이 없어요');
  await page.click('text=판정 완료');
  await page.waitForSelector('text=동아리 포스터');
  check('판정 완료 탭에 "요청자에게 환불" 표시', (await text('.card'))?.includes('요청자에게 환불'), true);
  await shot('14-resolved');

  check('화면 스크립트 오류', pageErrors, (v) => v.length === 0);
} catch (err) {
  console.error('✗ 진행 중 오류:', err.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
console.log(process.exitCode ? '\n실패한 항목이 있습니다.' : `\n모든 항목 통과 (${step}개)`);
