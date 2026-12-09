import { Router } from 'express';
import { currentUser, requireAuth } from '../../middlewares/auth.js';
import * as service from './me.service.js';

export const meRouter = Router();

meRouter.use(requireAuth);

meRouter.get('/requests', async (req, res) => {
  res.json(await service.myRequests(currentUser(req).id));
});

meRouter.get('/applications', async (req, res) => {
  res.json(await service.myApplications(currentUser(req).id));
});

meRouter.get('/ledger', async (req, res) => {
  res.json(await service.myLedger(currentUser(req).id));
});
