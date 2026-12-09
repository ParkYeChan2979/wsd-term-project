import { z } from 'zod';

export const listDisputesQuerySchema = z.object({
  status: z.enum(['OPEN', 'RESOLVED']).optional(),
});

export const resolveDisputeSchema = z.object({
  resolution: z.enum(['PAY_HELPER', 'REFUND_REQUESTER'], {
    error: '판정은 PAY_HELPER(도우미 지급) 또는 REFUND_REQUESTER(요청자 환불)여야 합니다.',
  }),
  note: z
    .string({ error: '판정 사유를 입력해 주세요.' })
    .trim()
    .min(5, '판정 사유는 5자 이상 입력해 주세요.')
    .max(1000, '판정 사유는 1000자 이하여야 합니다.'),
});

export type ResolveDisputeInput = z.infer<typeof resolveDisputeSchema>;
