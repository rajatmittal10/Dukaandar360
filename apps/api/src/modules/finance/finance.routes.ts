import { Router } from 'express';
import { z } from 'zod';
import { createExpenseSchema, dateRangeSchema } from '@ims/shared';
import { getAuth, requireAuth, requireRole } from '../../middleware/auth';
import { param, validateBody } from '../../middleware/validate';
import * as svc from './finance.service';

export const financeRouter = Router();
// Profit, expenses and cash flow are the owner's business: staff cannot see them.
financeRouter.use(requireAuth, requireRole('OWNER'));

financeRouter.get('/summary', async (req, res) => {
  res.json(await svc.getFinanceSummary(getAuth(req).shopId, dateRangeSchema.parse(req.query)));
});

const listQuery = z
  .object({
    from: z.string(),
    to: z.string(),
    category: z.string().trim().max(60).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(50),
  })
  .and(dateRangeSchema);

financeRouter.get('/expenses', async (req, res) => {
  res.json(await svc.listExpenses(getAuth(req).shopId, listQuery.parse(req.query)));
});

financeRouter.get('/expense-categories', async (req, res) => {
  res.json(await svc.usedExpenseCategories(getAuth(req).shopId));
});

financeRouter.post('/expenses', validateBody(createExpenseSchema), async (req, res) => {
  res.status(201).json(await svc.createExpense(getAuth(req), req.body));
});

financeRouter.delete('/expenses/:id', async (req, res) => {
  await svc.deleteExpense(getAuth(req), param(req, 'id'));
  res.status(204).end();
});
