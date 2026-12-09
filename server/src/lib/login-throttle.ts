import { tooManyRequests } from './errors.js';

/**
 * 로그인 실패 횟수 제한: 같은 (IP, 이메일)로 15분 안에 5번 틀리면 남은 시간 동안 로그인을 거절한다.
 * 비밀번호를 반복해서 대입하는 공격을 늦추기 위한 것이다. 로그인에 성공하면 기록을 지운다.
 *
 * 서버 한 대로 운영하므로 메모리에 보관한다. (서버를 여러 대로 늘리면 Redis 같은 공유 저장소로 옮겨야 한다.)
 */
export const MAX_FAILURES = 5;
export const WINDOW_MS = 15 * 60 * 1000;
const MAX_ENTRIES = 10_000;

interface Entry {
  failures: number;
  /** 첫 실패로부터 WINDOW_MS가 지나는 시각. 이후에는 기록을 버린다. */
  resetAt: number;
}

const entries = new Map<string, Entry>();

export const throttleKey = (ip: string | undefined, email: string) =>
  `${ip ?? 'unknown'}|${email.trim().toLowerCase()}`;

function current(key: string, now: number): Entry | undefined {
  const entry = entries.get(key);
  if (entry && entry.resetAt <= now) {
    entries.delete(key);
    return undefined;
  }
  return entry;
}

/** 이미 제한에 걸린 상태면 429를 던진다. 다시 시도할 수 있을 때까지 남은 초를 함께 알린다. */
export function assertLoginAllowed(key: string, now = Date.now()): void {
  const entry = current(key, now);
  if (entry && entry.failures >= MAX_FAILURES) {
    const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
    const minutes = Math.ceil(retryAfter / 60);
    throw tooManyRequests(
      `로그인 시도가 너무 많습니다. ${minutes}분 뒤에 다시 시도해 주세요.`,
      retryAfter,
    );
  }
}

export function recordLoginFailure(key: string, now = Date.now()): void {
  const entry = current(key, now);
  if (entry) {
    entry.failures += 1;
    return;
  }
  if (entries.size >= MAX_ENTRIES) {
    for (const [k, e] of entries) if (e.resetAt <= now) entries.delete(k);
  }
  entries.set(key, { failures: 1, resetAt: now + WINDOW_MS });
}

export function clearLoginFailures(key: string): void {
  entries.delete(key);
}

/** 테스트 격리용 */
export function resetLoginThrottle(): void {
  entries.clear();
}
