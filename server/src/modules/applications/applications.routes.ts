import { Router } from 'express';
import { currentUser, requireAuth, requireRole } from '../../middlewares/auth.js';
import { parseId, validateBody } from '../../middlewares/validate.js';
import { applySchema } from './applications.schemas.js';
import * as service from './applications.service.js';

/** /api/requests/:id/applications */
export const requestApplicationsRouter = Router({ mergeParams: true });

requestApplicationsRouter.post(
  '/',
  requireAuth,
  requireRole('STUDENT'),
  validateBody(applySchema),
  async (req, res) => {
    const params = req.params as { id?: string };
    const application = await service.apply(parseId(params.id), currentUser(req), req.body);
    res.status(201).json({ application });
  },
);

/** /api/applications */
export const applicationsRouter = Router();

applicationsRouter.post('/:id/withdraw', requireAuth, async (req, res) => {
  const application = await service.withdraw(parseId(req.params.id), currentUser(req));
  res.json({ application });
});
