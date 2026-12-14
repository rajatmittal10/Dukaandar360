import { Router } from 'express';
import { createSupplierSchema, supplierPaymentSchema, updateSupplierSchema } from '@ims/shared';
import { getAuth, requireAuth } from '../../middleware/auth';
import { param, validateBody } from '../../middleware/validate';
import * as svc from './suppliers.service';

export const suppliersRouter = Router();
suppliersRouter.use(requireAuth);

suppliersRouter.get('/', async (req, res) => {
  res.json(await svc.listSuppliers(getAuth(req).shopId));
});

suppliersRouter.get('/:id', async (req, res) => {
  res.json(await svc.getSupplier(getAuth(req).shopId, param(req, 'id')));
});

suppliersRouter.post('/', validateBody(createSupplierSchema), async (req, res) => {
  res.status(201).json(await svc.createSupplier(getAuth(req), req.body));
});

suppliersRouter.patch('/:id', validateBody(updateSupplierSchema), async (req, res) => {
  res.json(await svc.updateSupplier(getAuth(req), param(req, 'id'), req.body));
});

suppliersRouter.post('/:id/payments', validateBody(supplierPaymentSchema), async (req, res) => {
  res.status(201).json(await svc.recordSupplierPayment(getAuth(req), param(req, 'id'), req.body));
});
