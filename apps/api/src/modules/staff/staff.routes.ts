import { Router } from 'express';
import { z } from 'zod';
import {
  advanceSchema,
  attendanceSchema,
  employeeSchema,
  paySalarySchema,
  staffLoginSchema,
  staffLoginStatusSchema,
  staffPasswordSchema,
} from '@ims/shared';
import { getAuth, requireAuth, requireRole } from '../../middleware/auth';
import { param, validateBody } from '../../middleware/validate';
import { monthOf, todayIST } from './staff.dates';
import * as svc from './staff.service';

export const staffRouter = Router();
// Salaries and attendance are the owner's business.
staffRouter.use(requireAuth, requireRole('OWNER'));

const dateQuery = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });
const monthQuery = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() });

// Static paths first, so "attendance" or "salary" is never read as a staff id.
staffRouter.get('/attendance', async (req, res) => {
  const { date } = dateQuery.parse(req.query);
  res.json(await svc.dayAttendance(getAuth(req).shopId, date ?? todayIST()));
});

staffRouter.get('/salary', async (req, res) => {
  const { month } = monthQuery.parse(req.query);
  res.json(await svc.salaryList(getAuth(req).shopId, month ?? monthOf(todayIST())));
});

staffRouter.delete('/salary-payments/:id', async (req, res) => {
  await svc.undoSalary(getAuth(req), param(req, 'id'));
  res.status(204).end();
});

staffRouter.delete('/advances/:id', async (req, res) => {
  await svc.deleteAdvance(getAuth(req), param(req, 'id'));
  res.status(204).end();
});

staffRouter.get('/', async (req, res) => {
  res.json(await svc.listEmployees(getAuth(req).shopId, req.query.all === 'true'));
});

staffRouter.post('/', validateBody(employeeSchema), async (req, res) => {
  res.status(201).json(await svc.createEmployee(getAuth(req), req.body));
});

staffRouter.get('/:id', async (req, res) => {
  const { month } = monthQuery.parse(req.query);
  res.json(await svc.employeeDetail(getAuth(req).shopId, param(req, 'id'), month ?? monthOf(todayIST())));
});

staffRouter.patch('/:id', validateBody(employeeSchema.partial().extend({ isActive: z.boolean().optional() })), async (req, res) => {
  res.json(await svc.updateEmployee(getAuth(req), param(req, 'id'), req.body));
});

staffRouter.put('/:id/attendance', validateBody(attendanceSchema), async (req, res) => {
  res.json(await svc.markAttendance(getAuth(req), param(req, 'id'), req.body));
});

staffRouter.post('/:id/advances', validateBody(advanceSchema), async (req, res) => {
  res.status(201).json(await svc.giveAdvance(getAuth(req), param(req, 'id'), req.body));
});

staffRouter.post('/:id/salary', validateBody(paySalarySchema), async (req, res) => {
  res.status(201).json(await svc.paySalary(getAuth(req), param(req, 'id'), req.body));
});

// App login for this staff member (owner only, like everything in this router).
staffRouter.post('/:id/login', validateBody(staffLoginSchema), async (req, res) => {
  res.status(201).json(await svc.createLogin(getAuth(req), param(req, 'id'), req.body));
});

staffRouter.put('/:id/login/password', validateBody(staffPasswordSchema), async (req, res) => {
  await svc.resetLoginPassword(getAuth(req), param(req, 'id'), req.body.password);
  res.status(204).end();
});

staffRouter.patch('/:id/login', validateBody(staffLoginStatusSchema), async (req, res) => {
  res.json(await svc.setLoginActive(getAuth(req), param(req, 'id'), req.body.isActive));
});
