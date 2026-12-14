import { Router } from 'express';
import { z } from 'zod';
import { createCustomerSchema, customerPaymentSchema } from '@ims/shared';
import { getAuth, requireAuth } from '../../middleware/auth';
import { param, validateBody } from '../../middleware/validate';
import * as svc from './customers.service';

export const customersRouter = Router();
customersRouter.use(requireAuth);

const listQuery = z.object({
  search: z.string().trim().max(80).optional(),
  dues: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

customersRouter.get('/', async (req, res) => {
  const q = listQuery.parse(req.query);
  res.json(await svc.listCustomers(getAuth(req).shopId, q.search, q.dues));
});

customersRouter.get('/:id', async (req, res) => {
  res.json(await svc.getCustomer(getAuth(req).shopId, param(req, 'id')));
});

customersRouter.post('/', validateBody(createCustomerSchema), async (req, res) => {
  res.status(201).json(await svc.createCustomer(getAuth(req), req.body));
});

customersRouter.patch('/:id', validateBody(createCustomerSchema.partial()), async (req, res) => {
  res.json(await svc.updateCustomer(getAuth(req), param(req, 'id'), req.body));
});

customersRouter.post('/:id/payments', validateBody(customerPaymentSchema), async (req, res) => {
  res.status(201).json(await svc.recordCustomerPayment(getAuth(req), param(req, 'id'), req.body));
});
