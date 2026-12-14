import { Router } from 'express';
import { createCategorySchema } from '@ims/shared';
import { getAuth, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import * as svc from './categories.service';

export const categoriesRouter = Router();
categoriesRouter.use(requireAuth);

categoriesRouter.get('/', async (req, res) => {
  res.json(await svc.listCategories(getAuth(req).shopId));
});

categoriesRouter.post('/', validateBody(createCategorySchema), async (req, res) => {
  res.status(201).json(await svc.createCategory(getAuth(req).shopId, req.body.name));
});
