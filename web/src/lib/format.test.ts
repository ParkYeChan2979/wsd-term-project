import { afterEach, describe, expect, it, vi } from 'vitest';
import { dueText, newIdempotencyKey, points, signedPoints, toLocalInput } from './format';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('newIdempotencyKey', () => {
  it('보안 컨텍스트(HTTPS·localhost)에서는 crypto.randomUUID를 쓴다', () => {
    const randomUUID = vi.fn(() => '11111111-1111-4111-8111-111111111111');
    vi.stubGlobal('crypto', { randomUUID, getRandomValues: crypto.getRandomValues.bind(crypto) });
    expect(newIdempotencyKey()).toBe('11111111-1111-4111-8111-111111111111');
    expect(randomUUID).toHaveBeenCalledOnce();
  });

  it('HTTP 배포처럼 randomUUID가 없어도 UUID v4 형식의 서로 다른 키를 만든다 (회귀 테스트)', () => {
    // 배포 주소(HTTP)에서 randomUUID가 없어 요청 작성 화면이 멈췄던 문제를 재현한다.
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    const keys = Array.from({ length: 50 }, () => newIdempotencyKey());
    for (const key of keys) expect(key).toMatch(UUID_V4);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('dueText', () => {
  const now = new Date('2026-12-09T12:00:00+09:00');
  const after = (ms: number) => new Date(now.getTime() + ms).toISOString();

  it('남은 시간을 분·시간·일 단위로, 지나면 마감됨으로 보여 준다', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    expect(dueText(after(-1000))).toBe('마감됨');
    expect(dueText(after(30 * 60_000))).toBe('30분 남음');
    expect(dueText(after(20_000))).toBe('1분 남음');
    expect(dueText(after(5 * 3600_000))).toBe('5시간 남음');
    expect(dueText(after(3 * 24 * 3600_000 + 60_000))).toBe('3일 남음');
  });
});

describe('포인트 표시', () => {
  it('천 단위 구분과 부호를 붙인다', () => {
    expect(points(1000)).toBe('1,000P');
    expect(signedPoints(300)).toBe('+300P');
    expect(signedPoints(-80)).toBe('-80P');
  });
});

describe('toLocalInput', () => {
  it('datetime-local 입력칸 형식(YYYY-MM-DDTHH:mm)으로 바꾼다', () => {
    expect(toLocalInput(new Date(2026, 0, 3, 9, 5))).toBe('2026-01-03T09:05');
  });
});
