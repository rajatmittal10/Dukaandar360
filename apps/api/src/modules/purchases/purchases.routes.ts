import { Router } from 'express';
import { z } from 'zod';
import { createPurchaseSchema, purchaseReturnSchema, updatePurchaseSchema } from '@ims/shared';
import { getAuth, requireAuth, requireRole } from '../../middleware/auth';
import { param, validateBody } from '../../middleware/validate';
import * as svc from './purchases.service';
import { billPhotoUpload } from '../../lib/uploads';
import { badRequest } from '../../lib/errors';
import { scanBill } from '../scan/scan.service';

export const purchasesRouter = Router();
purchasesRouter.use(requireAuth);

const listQuerySchema = z.object({
  supplierId: z.string().max(40).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});

purchasesRouter.get('/', async (req, res) => {
  res.json(await svc.listPurchases(getAuth(req).shopId, listQuerySchema.parse(req.query)));
});

// ── Read a bill photo (on this computer, with Tesseract) and suggest the form's contents. Saves nothing. ──
purchasesRouter.post('/scan', billPhotoUpload, async (req, res) => {
  if (!req.file) throw badRequest('Choose a photo to upload');
  res.json(await scanBill(getAuth(req).shopId, req.file.buffer));
});

purchasesRouter.get('/:id', async (req, res) => {
  res.json(await svc.getPurchase(getAuth(req).shopId, param(req, 'id')));
});

purchasesRouter.post('/', validateBody(createPurchaseSchema), async (req, res) => {
  res.status(201).json(await svc.createPurchase(getAuth(req), req.body));
});

// ── Fixing a saved purchase (owner only: these change stock and money owed) ──
purchasesRouter.put('/:id', requireRole('OWNER'), validateBody(updatePurchaseSchema), async (req, res) => {
  res.json(await svc.updatePurchase(getAuth(req), param(req, 'id'), req.body));
});

purchasesRouter.post('/:id/cancel', requireRole('OWNER'), async (req, res) => {
  res.json(await svc.cancelPurchase(getAuth(req), param(req, 'id')));
});

purchasesRouter.post('/:id/returns', requireRole('OWNER'), validateBody(purchaseReturnSchema), async (req, res) => {
  res.status(201).json(await svc.createPurchaseReturn(getAuth(req), param(req, 'id'), req.body));
});

// ── Bill photo: upload (multipart field "photo"), view, remove ──
purchasesRouter.post('/:id/photo', billPhotoUpload, async (req, res) => {
  if (!req.file) throw badRequest('Choose a photo to upload');
  res.status(201).json(await svc.attachBillPhoto(getAuth(req), param(req, 'id'), req.file.buffer));
});

purchasesRouter.get('/:id/photo', async (req, res) => {
  const { abs, mime } = await svc.billPhotoPath(getAuth(req).shopId, param(req, 'id'));
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(abs);
});

purchasesRouter.delete('/:id/photo', async (req, res) => {
  await svc.removeBillPhoto(getAuth(req), param(req, 'id'));
  res.status(204).end();
});
