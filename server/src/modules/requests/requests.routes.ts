import { Router } from 'express';
import { currentUser, requireAuth, requireRole } from '../../middlewares/auth.js';
import { parseId, validateBody } from '../../middlewares/validate.js';
import {
  createRequestSchema,
  disputeSchema,
  idempotencyKeySchema,
  listRequestsQuerySchema,
  updateRequestSchema,
} from './requests.schemas.js';
import * as service from './requests.service.js';
import * as lifecycle from './lifecycle.service.js';
import * as applications from '../applications/applications.service.js';
import { selectSchema } from '../applications/applications.schemas.js';

export const requestsRouter = Router();

// 모든 도움 요청 API는 로그인이 필요하다. (1단계: 인증)
requestsRouter.use(requireAuth);

requestsRouter.get('/', async (req, res) => {
  const query = listRequestsQuerySchema.parse(req.query);
  res.json(await service.listRequests(query));
});

// 요청 등록은 학생만 할 수 있다. (2단계: 권한)
requestsRouter.post(
  '/',
  requireRole('STUDENT'),
  validateBody(createRequestSchema),
  async (req, res) => {
    const header = req.get('Idempotency-Key');
    const key = header === undefined ? undefined : idempotencyKeySchema.parse(header);
    const { request, replayed } = await service.createRequest(currentUser(req).id, req.body, key);
    // 같은 키로 다시 온 요청이면 새로 만들지 않았으므로 200, 처음이면 201
    res.status(replayed ? 200 : 201).json({ request, replayed });
  },
);

requestsRouter.get('/:id', async (req, res) => {
  res.json({ request: await service.getRequest(parseId(req.params.id), currentUser(req)) });
});

requestsRouter.patch('/:id', validateBody(updateRequestSchema), async (req, res) => {
  const request = await service.updateRequest(parseId(req.params.id), currentUser(req), req.body);
  res.json({ request });
});

requestsRouter.post('/:id/cancel', async (req, res) => {
  const request = await service.cancelRequest(parseId(req.params.id), currentUser(req));
  res.json({ request });
});

requestsRouter.post('/:id/select', validateBody(selectSchema), async (req, res) => {
  const result = await applications.selectHelper(
    parseId(req.params.id),
    currentUser(req),
    req.body.applicationId,
  );
  res.json(result);
});

requestsRouter.post('/:id/submit', async (req, res) => {
  res.json({ request: await lifecycle.submit(parseId(req.params.id), currentUser(req)) });
});

requestsRouter.post('/:id/confirm', async (req, res) => {
  res.json({ result: await lifecycle.confirm(parseId(req.params.id), currentUser(req)) });
});

requestsRouter.post('/:id/dispute', validateBody(disputeSchema), async (req, res) => {
  const dispute = await lifecycle.openDispute(
    parseId(req.params.id),
    currentUser(req),
    req.body.reason,
  );
  res.status(201).json({ dispute });
});
