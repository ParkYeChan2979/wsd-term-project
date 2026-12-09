import { z } from 'zod';
import { MAX_DB_ID } from '../../middlewares/validate.js';

export const applySchema = z.object({
  message: z
    .string({ error: '지원 메시지를 입력해 주세요.' })
    .trim()
    .min(1, '지원 메시지를 입력해 주세요.')
    .max(500, '지원 메시지는 500자 이하여야 합니다.'),
});

export const selectSchema = z.object({
  applicationId: z
    .number({ error: '선택할 지원서 ID를 입력해 주세요.' })
    .int()
    .positive('지원서 ID가 올바르지 않습니다.')
    .max(MAX_DB_ID, '지원서 ID가 올바르지 않습니다.'),
});

export type ApplyInput = z.infer<typeof applySchema>;
export type SelectInput = z.infer<typeof selectSchema>;
