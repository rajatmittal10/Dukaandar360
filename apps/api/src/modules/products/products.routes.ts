import { Router } from 'express';
import { z } from 'zod';
import { createProductSchema, stockAdjustmentSchema, updateProductSchema } from '@ims/shared';
import { getAuth, requireAuth, requireRole } from '../../middleware/auth';
import { param, validateBody } from '../../middleware/validate';
import * as svc from './products.service';

export const productsRouter = Router();
productsRouter.use(requireAuth); // every route below needs a logged-in user

// Query strings are always text ("2", "true"), so coerce them to real types.
const listQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  categoryId: z.string().max(40).optional(),
  lowStock: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

productsRouter.get('/', async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  res.json(await svc.listProducts(getAuth(req).shopId, query));
});

// Must come before '/:id', otherwise Express would treat "summary" as an id.
productsRouter.get('/summary', async (req, res) => {
  res.json(await svc.getInventorySummary(getAuth(req).shopId));
});

productsRouter.get('/:id', async (req, res) => {
  res.json(await svc.getProduct(getAuth(req).shopId, param(req, 'id')));
});

productsRouter.post('/', validateBody(createProductSchema), async (req, res) => {
  res.status(201).json(await svc.createProduct(getAuth(req), req.body));
});

productsRouter.patch('/:id', validateBody(updateProductSchema), async (req, res) => {
  res.json(await svc.updateProduct(getAuth(req), param(req, 'id'), req.body));
});

productsRouter.delete('/:id', requireRole('OWNER'), async (req, res) => {
  await svc.archiveProduct(getAuth(req), param(req, 'id'));
  res.status(204).end();
});

productsRouter.post('/:id/adjust', validateBody(stockAdjustmentSchema), async (req, res) => {
  res.json(await svc.adjustStock(getAuth(req), param(req, 'id'), req.body));
});
