import request from 'supertest';
import type { Express } from 'express';
import { prisma } from '../../src/lib/prisma.js';
import { hashPassword } from '../../src/lib/password.js';

export const DEFAULT_PASSWORD = 'password123';

/** 회원가입 후 로그인까지 마친 agent를 돌려준다. agent는 쿠키를 유지한다. */
export async function signupAndLogin(app: Express, nickname: string) {
  const email = `${nickname.toLowerCase()}@test.com`;
  const agent = request.agent(app);
  const signup = await agent
    .post('/api/auth/signup')
    .send({ email, password: DEFAULT_PASSWORD, nickname });
  if (signup.status !== 201) throw new Error(`signup failed: ${JSON.stringify(signup.body)}`);
  const login = await agent.post('/api/auth/login').send({ email, password: DEFAULT_PASSWORD });
  if (login.status !== 200) throw new Error(`login failed: ${JSON.stringify(login.body)}`);
  return { agent, user: login.body.user as { id: number; email: string; pointBalance: number } };
}

/** 관리자 계정은 가입 API로 만들 수 없으므로 DB에 직접 만들고 로그인한다. */
export async function createAdminAndLogin(app: Express, nickname = 'Admin') {
  const email = `${nickname.toLowerCase()}@test.com`;
  const user = await prisma.user.create({
    data: { email, nickname, role: 'ADMIN', passwordHash: await hashPassword(DEFAULT_PASSWORD) },
  });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: DEFAULT_PASSWORD });
  return { agent, user };
}
