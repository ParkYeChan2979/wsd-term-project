import type { Role } from '@prisma/client';

export interface AuthUser {
  id: number;
  role: Role;
  nickname: string;
}

declare global {
  namespace Express {
    interface Request {
      /** requireAuth를 통과한 요청에만 설정된다. */
      user?: AuthUser;
    }
  }
}
