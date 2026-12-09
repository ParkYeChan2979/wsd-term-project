import { z } from 'zod';

const MAX_DUE_DAYS = 30;

const title = z
  .string({ error: '제목을 입력해 주세요.' })
  .trim()
  .min(2, '제목은 2자 이상이어야 합니다.')
  .max(100, '제목은 100자 이하여야 합니다.');

const description = z
  .string({ error: '내용을 입력해 주세요.' })
  .trim()
  .min(1, '내용을 입력해 주세요.')
  .max(2000, '내용은 2000자 이하여야 합니다.');

const category = z.enum(['STUDY', 'ERRAND', 'TECH', 'ETC'], {
  error: '카테고리는 STUDY, ERRAND, TECH, ETC 중 하나여야 합니다.',
});

/** 마감 시각: 지금 이후, 30일 이내 */
const dueAt = z.coerce
  .date({ error: '마감 시각 형식이 올바르지 않습니다.' })
  .refine((d) => d.getTime() > Date.now(), '마감 시각은 현재 이후여야 합니다.')
  .refine(
    (d) => d.getTime() <= Date.now() + MAX_DUE_DAYS * 24 * 60 * 60 * 1000,
    `마감 시각은 ${MAX_DUE_DAYS}일 이내여야 합니다.`,
  );

export const createRequestSchema = z.object({
  title,
  description,
  category,
  rewardPoints: z
    .number({ error: '보상 포인트를 숫자로 입력해 주세요.' })
    .int('보상 포인트는 정수여야 합니다.')
    .min(10, '보상 포인트는 10P 이상이어야 합니다.')
    .max(1000, '보상 포인트는 1000P 이하여야 합니다.'),
  dueAt,
});

/** 수정: 보상 포인트는 이미 묶여 있으므로 바꿀 수 없다. */
export const updateRequestSchema = z
  .strictObject(
    {
      title: title.optional(),
      description: description.optional(),
      category: category.optional(),
      dueAt: dueAt.optional(),
    },
    {
      error: (iss) =>
        iss.code === 'unrecognized_keys'
          ? `수정할 수 없는 항목입니다: ${iss.keys.join(', ')}`
          : undefined,
    },
  )
  .refine((v) => Object.keys(v).length > 0, '수정할 항목을 하나 이상 입력해 주세요.');

export const listRequestsQuerySchema = z.object({
  status: z
    .enum(['OPEN', 'MATCHED', 'SUBMITTED', 'COMPLETED', 'CANCELLED', 'DISPUTED', 'RESOLVED'])
    .optional(),
  category: category.optional(),
  q: z.string().trim().max(50).optional(),
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(50).default(10),
});

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(8, 'Idempotency-Key는 8자 이상이어야 합니다.')
  .max(100, 'Idempotency-Key는 100자 이하여야 합니다.');

export const disputeSchema = z.object({
  reason: z
    .string({ error: '분쟁 사유를 입력해 주세요.' })
    .trim()
    .min(5, '분쟁 사유는 5자 이상 입력해 주세요.')
    .max(1000, '분쟁 사유는 1000자 이하여야 합니다.'),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type UpdateRequestInput = z.infer<typeof updateRequestSchema>;
export type ListRequestsQuery = z.infer<typeof listRequestsQuerySchema>;
