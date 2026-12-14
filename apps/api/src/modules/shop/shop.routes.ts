import { Router } from 'express';
import { shopSettingsSchema } from '@ims/shared';
import { getAuth, requireAuth, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import * as svc from './shop.service';

export const shopRouter = Router();
shopRouter.use(requireAuth);

shopRouter.get('/', async (req, res) => {
  res.json(await svc.getShop(getAuth(req).shopId));
});

// Only the owner may change business details printed on bills.
shopRouter.patch('/', requireRole('OWNER'), validateBody(shopSettingsSchema), async (req, res) => {
  res.json(await svc.updateShop(getAuth(req), req.body));
});
