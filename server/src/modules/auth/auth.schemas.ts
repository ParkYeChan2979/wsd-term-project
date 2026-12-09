import { z } from 'zod';

export const signupSchema = z.object({
  email: z
    .string({ error: '이메일을 입력해 주세요.' })
    .trim()
    .toLowerCase()
    .pipe(z.email('이메일 형식이 올바르지 않습니다.').max(100)),
  password: z
    .string({ error: '비밀번호를 입력해 주세요.' })
    .min(8, '비밀번호는 8자 이상이어야 합니다.')
    .max(64, '비밀번호는 64자 이하여야 합니다.')
    .regex(/[A-Za-z]/, '비밀번호에 영문자를 포함해 주세요.')
    .regex(/[0-9]/, '비밀번호에 숫자를 포함해 주세요.'),
  nickname: z
    .string({ error: '닉네임을 입력해 주세요.' })
    .trim()
    .min(2, '닉네임은 2자 이상이어야 합니다.')
    .max(20, '닉네임은 20자 이하여야 합니다.'),
});

export const loginSchema = z.object({
  email: z
    .string({ error: '이메일을 입력해 주세요.' })
    .trim()
    .toLowerCase()
    .min(1, '이메일을 입력해 주세요.'),
  password: z.string({ error: '비밀번호를 입력해 주세요.' }).min(1, '비밀번호를 입력해 주세요.'),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
