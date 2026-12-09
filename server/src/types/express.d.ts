import type { Role } from '@prisma/client';

export interface AuthUser {
  id: number;
  role: Role;
  nickname: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** requireAuth를 통과한 요청에만 설정된다. */
      user?: AuthUser;
    }
  }
}
