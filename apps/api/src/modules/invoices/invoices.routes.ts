import { Router } from 'express';
import { z } from 'zod';
import { createInvoiceSchema } from '@ims/shared';
import { getAuth, requireAuth, requireRole } from '../../middleware/auth';
import { param, validateBody } from '../../middleware/validate';
import * as svc from './invoices.service';

export const invoicesRouter = Router();
invoicesRouter.use(requireAuth);

const listQuery = z.object({
  search: z.string().trim().max(80).optional(),
  status: z.enum(['PAID', 'PARTIAL', 'UNPAID', 'CANCELLED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});

invoicesRouter.get('/', async (req, res) => {
  res.json(await svc.listInvoices(getAuth(req).shopId, listQuery.parse(req.query)));
});

invoicesRouter.get('/summary', async (req, res) => {
  res.json(await svc.getSalesSummary(getAuth(req).shopId));
});

invoicesRouter.get('/:id', async (req, res) => {
  res.json(await svc.getInvoice(getAuth(req).shopId, param(req, 'id')));
});

invoicesRouter.post('/', validateBody(createInvoiceSchema), async (req, res) => {
  res.status(201).json(await svc.createInvoice(getAuth(req), req.body));
});

// Cancelling a bill changes stock and money: owner only (staff could hide theft otherwise).
invoicesRouter.post('/:id/cancel', requireRole('OWNER'), async (req, res) => {
  await svc.cancelInvoice(getAuth(req), param(req, 'id'));
  res.status(204).end();
});
