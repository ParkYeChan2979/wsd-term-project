import { z } from 'zod';

/**
 * 서버가 사용하는 환경변수를 한 곳에서 검증한다.
 * 값이 빠졌거나 형식이 틀리면 서버가 시작하지 않고 바로 이유를 알려준다.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET은 16자 이상이어야 합니다.'),
  JWT_EXPIRES_IN: z.string().default('2h'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  SIGNUP_BONUS: z.coerce.number().int().min(0).default(1000),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`환경변수 설정이 올바르지 않습니다.\n${issues.join('\n')}`);
  }
  return parsed.data;
}

export const env = loadEnv();
