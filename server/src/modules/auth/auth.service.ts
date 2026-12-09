import { Prisma, type User } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { AppError, duplicate } from '../../lib/errors.js';
import { credit } from '../points/points.service.js';
import type { LoginInput, SignupInput } from './auth.schemas.js';

/** 존재하지 않는 이메일로 로그인할 때도 같은 시간이 걸리도록 비교에 쓰는 해시 */
const DUMMY_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8.zIDl5nFhgxdW7JHH6s3m6IIt6Xz.';

export function toPublicUser(
  user: Pick<User, 'id' | 'email' | 'nickname' | 'role' | 'pointBalance'>,
) {
  return {
    id: user.id,
    email: user.email,
    nickname: user.nickname,
    role: user.role,
    pointBalance: user.pointBalance,
  };
}

/**
 * 회원가입: 사용자 생성 + 가입 보너스 지급 + 장부 기록을 하나의 트랜잭션으로 처리한다.
 * 보너스 지급이 실패하면 사용자 생성도 함께 취소된다.
 */
export async function signup(input: SignupInput) {
  const passwordHash = await hashPassword(input.password);

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: input.email, passwordHash, nickname: input.nickname },
      });
      const balance =
        env.SIGNUP_BONUS > 0
          ? await credit(tx, { userId: user.id, amount: env.SIGNUP_BONUS, type: 'SIGNUP_BONUS' })
          : 0;
      return toPublicUser({ ...user, pointBalance: balance });
    });
  } catch (err) {
    // 같은 이메일로 동시에 가입해도 UNIQUE(email) 제약이 하나만 통과시킨다.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw duplicate('이미 가입된 이메일입니다.');
    }
    throw err;
  }
}

/** 로그인: 이메일이 없든 비밀번호가 틀리든 같은 메시지를 돌려줘 계정 존재 여부를 숨긴다. */
export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const ok = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !ok) {
    throw new AppError(401, 'UNAUTHENTICATED', '이메일 또는 비밀번호가 올바르지 않습니다.');
  }
  if (!user.isActive) {
    throw new AppError(401, 'UNAUTHENTICATED', '비활성화된 계정입니다. 관리자에게 문의하세요.');
  }
  return toPublicUser(user);
}

export async function getMe(userId: number) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return toPublicUser(user);
}
