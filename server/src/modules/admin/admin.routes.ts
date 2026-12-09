import { Router } from 'express';
import { currentUser, requireAuth, requireRole } from '../../middlewares/auth.js';
import { parseId, validateBody } from '../../middlewares/validate.js';
import { listDisputesQuerySchema, resolveDisputeSchema } from './disputes.schemas.js';
import * as disputes from './disputes.service.js';

export const adminRouter = Router();

// 관리자 API는 로그인 + ADMIN 역할이 모두 필요하다. 화면에서 메뉴를 숨겨도 서버가 다시 검사한다.
adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get('/disputes', async (req, res) => {
  const { status } = listDisputesQuerySchema.parse(req.query);
  res.json(await disputes.listDisputes(status));
});

adminRouter.post('/disputes/:id/resolve', validateBody(resolveDisputeSchema), async (req, res) => {
  const dispute = await disputes.resolveDispute(parseId(req.params.id), currentUser(req), req.body);
  res.json({ dispute });
});
