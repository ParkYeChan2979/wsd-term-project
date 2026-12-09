import { Prisma, type Application, type RequestStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { forbidden, invalidState, notFound } from '../../lib/errors.js';
import type { AuthUser } from '../../types/express.js';
import { credit, debit } from '../points/points.service.js';
import { assertStatus, lockRequest, STATUS_LABEL } from './request.policy.js';
import type {
  CreateRequestInput,
  ListRequestsQuery,
  UpdateRequestInput,
} from './requests.schemas.js';

const userSummary = { select: { id: true, nickname: true } } as const;

const requestInclude = {
  requester: userSummary,
  helper: userSummary,
  _count: { select: { applications: { where: { status: 'APPLIED' } } } },
} satisfies Prisma.HelpRequestInclude;

type RequestWithRelations = Prisma.HelpRequestGetPayload<{ include: typeof requestInclude }>;

/** API 응답용 요청 표현 */
export function toRequestDto(r: RequestWithRelations) {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category,
    rewardPoints: r.rewardPoints,
    dueAt: r.dueAt,
    status: r.status,
    statusLabel: STATUS_LABEL[r.status],
    requester: r.requester,
    helper: r.helper,
    applicantCount: r._count.applications,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

/**
 * 화면에 보여줄 버튼을 정하기 위한 "지금 할 수 있는 행동" 목록.
 * 화면은 이 값으로 버튼을 숨기거나 보여주지만, 실제 허용 여부는 각 API가 다시 검사한다.
 */
export function allowedActions(
  r: { requesterId: number; helperId: number | null; status: RequestStatus; dueAt: Date },
  viewer: AuthUser,
  activeApplicants: number,
  myApplication: Pick<Application, 'status'> | null,
) {
  const isRequester = r.requesterId === viewer.id;
  const isHelper = r.helperId === viewer.id;
  const open = r.status === 'OPEN';
  return {
    edit: isRequester && open && activeApplicants === 0,
    cancel: isRequester && open,
    apply:
      !isRequester &&
      viewer.role === 'STUDENT' &&
      open &&
      r.dueAt.getTime() > Date.now() &&
      myApplication === null,
    withdraw: myApplication?.status === 'APPLIED',
    select: isRequester && open,
    submit: isHelper && r.status === 'MATCHED',
    confirm: isRequester && r.status === 'SUBMITTED',
    dispute: (isRequester || isHelper) && (r.status === 'MATCHED' || r.status === 'SUBMITTED'),
  };
}

// ---------------------------------------------------------------------------
// 등록
// ---------------------------------------------------------------------------

async function findByIdempotencyKey(userId: number, key: string) {
  const row = await prisma.idempotencyKey.findUnique({
    where: { userId_key: { userId, key } },
  });
  if (!row?.requestId) return null;
  return prisma.helpRequest.findUnique({ where: { id: row.requestId }, include: requestInclude });
}

/**
 * 도움 요청 등록. 한 트랜잭션에서
 *   (1) 멱등성 키 기록 (2) 요청 생성 (3) 보상 포인트 차감(HOLD) + 장부 기록
 * 을 처리한다. 잔액이 부족하면 (3)에서 실패하고 (1)(2)도 함께 되돌려진다.
 *
 * 같은 Idempotency-Key로 다시 요청하면 새로 만들지 않고 처음 만든 요청을 돌려준다.
 */
export async function createRequest(
  userId: number,
  input: CreateRequestInput,
  idempotencyKey?: string,
) {
  if (idempotencyKey) {
    const existing = await findByIdempotencyKey(userId, idempotencyKey);
    if (existing) return { request: toRequestDto(existing), replayed: true };
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const keyRow = idempotencyKey
        ? await tx.idempotencyKey.create({ data: { userId, key: idempotencyKey } })
        : null;

      const request = await tx.helpRequest.create({
        data: { ...input, requesterId: userId },
      });
      await debit(tx, { userId, amount: input.rewardPoints, type: 'HOLD', requestId: request.id });

      if (keyRow) {
        await tx.idempotencyKey.update({
          where: { id: keyRow.id },
          data: { requestId: request.id },
        });
      }
      return tx.helpRequest.findUniqueOrThrow({
        where: { id: request.id },
        include: requestInclude,
      });
    });
    return { request: toRequestDto(created), replayed: false };
  } catch (err) {
    // 같은 키로 동시에 두 요청이 들어오면 UNIQUE(user_id, key) 때문에 하나만 성공한다.
    // 늦게 온 요청은 먼저 만들어진 요청을 그대로 돌려받는다.
    if (
      idempotencyKey &&
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      const existing = await findByIdempotencyKey(userId, idempotencyKey);
      if (existing) return { request: toRequestDto(existing), replayed: true };
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// 조회
// ---------------------------------------------------------------------------

export async function listRequests(query: ListRequestsQuery) {
  const where: Prisma.HelpRequestWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: 'insensitive' } },
            { description: { contains: query.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.helpRequest.findMany({
      where,
      include: requestInclude,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.size,
      take: query.size,
    }),
    prisma.helpRequest.count({ where }),
  ]);

  return { items: items.map(toRequestDto), page: query.page, size: query.size, total };
}

/**
 * 상세 조회. 요청자와 관리자는 모든 지원서를, 그 외 사용자는 자기 지원서만 본다.
 */
export async function getRequest(id: number, viewer: AuthUser) {
  const r = await prisma.helpRequest.findUnique({
    where: { id },
    include: {
      ...requestInclude,
      applications: {
        include: { applicant: userSummary },
        orderBy: { createdAt: 'asc' },
      },
      dispute: true,
    },
  });
  if (!r) throw notFound('도움 요청을 찾을 수 없습니다.');

  const isRequester = r.requesterId === viewer.id;
  const isHelper = r.helperId === viewer.id;
  const isAdmin = viewer.role === 'ADMIN';
  const myApplication = r.applications.find((a) => a.applicantId === viewer.id) ?? null;

  const toApplicationDto = (a: (typeof r.applications)[number]) => ({
    id: a.id,
    applicant: a.applicant,
    message: a.message,
    status: a.status,
    createdAt: a.createdAt,
  });

  return {
    ...toRequestDto(r),
    applications: isRequester || isAdmin ? r.applications.map(toApplicationDto) : undefined,
    myApplication: myApplication ? toApplicationDto(myApplication) : null,
    dispute: isRequester || isHelper || isAdmin ? r.dispute : undefined,
    actions: allowedActions(r, viewer, r._count.applications, myApplication),
  };
}

// ---------------------------------------------------------------------------
// 수정 · 취소
// ---------------------------------------------------------------------------

/** 수정: 요청자 본인, 모집 중, 아직 대기 중인 지원자가 없을 때만 가능하다. */
export async function updateRequest(id: number, viewer: AuthUser, input: UpdateRequestInput) {
  return prisma.$transaction(async (tx) => {
    const r = await lockRequest(tx, id);
    if (r.requesterId !== viewer.id) throw forbidden('본인이 등록한 요청만 수정할 수 있습니다.');
    assertStatus(r.status, ['OPEN'], '수정');

    const activeApplicants = await tx.application.count({
      where: { requestId: id, status: 'APPLIED' },
    });
    if (activeApplicants > 0) {
      throw invalidState('지원자가 있는 요청은 수정할 수 없습니다. 지원 조건이 바뀌기 때문입니다.');
    }

    const updated = await tx.helpRequest.update({
      where: { id },
      data: input,
      include: requestInclude,
    });
    return toRequestDto(updated);
  });
}

/**
 * 취소: 요청자 본인, 모집 중일 때만 가능하다. 한 트랜잭션에서
 *   (1) 요청 CANCELLED (2) 대기 중인 지원서 모두 REJECTED (3) 보상 포인트 환불 + 장부 기록
 * 매칭 이후에는 도우미가 이미 시간을 쓰고 있으므로 취소 대신 분쟁 절차를 거쳐야 한다.
 */
export async function cancelRequest(id: number, viewer: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const r = await lockRequest(tx, id);
    if (r.requesterId !== viewer.id) throw forbidden('본인이 등록한 요청만 취소할 수 있습니다.');
    assertStatus(r.status, ['OPEN'], '취소');

    await tx.helpRequest.update({ where: { id }, data: { status: 'CANCELLED' } });
    await tx.application.updateMany({
      where: { requestId: id, status: 'APPLIED' },
      data: { status: 'REJECTED' },
    });
    await credit(tx, {
      userId: r.requesterId,
      amount: r.rewardPoints,
      type: 'REFUND',
      requestId: id,
    });

    const updated = await tx.helpRequest.findUniqueOrThrow({
      where: { id },
      include: requestInclude,
    });
    return toRequestDto(updated);
  });
}
