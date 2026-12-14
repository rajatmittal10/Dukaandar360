import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { env } from './config/env';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './lib/errors';
import { authRouter } from './modules/auth/auth.routes';
import { categoriesRouter } from './modules/categories/categories.routes';
import { productsRouter } from './modules/products/products.routes';
import { suppliersRouter } from './modules/suppliers/suppliers.routes';
import { purchasesRouter } from './modules/purchases/purchases.routes';
import { shopRouter } from './modules/shop/shop.routes';
import { customersRouter } from './modules/customers/customers.routes';
import { invoicesRouter } from './modules/invoices/invoices.routes';
import { financeRouter } from './modules/finance/finance.routes';
import { staffRouter } from './modules/staff/staff.routes';

// The Express app is built here and started in index.ts. Keeping them separate
// lets tests import the app without opening a port.
export function createApp() {
  const app = express();

  app.set('trust proxy', 1); // if a proxy ever sits in front of the app, this keeps real client IPs for rate limits
  app.use(helmet()); // secure HTTP headers
  app.use(cors({ origin: env.CORS_ORIGIN.split(','), credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));

  app.get('/api/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/categories', categoriesRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/suppliers', suppliersRouter);
  app.use('/api/purchases', purchasesRouter);
  app.use('/api/shop', shopRouter);
  app.use('/api/customers', customersRouter);
  app.use('/api/invoices', invoicesRouter);
  app.use('/api/finance', financeRouter);
  app.use('/api/staff', staffRouter);

  app.use((_req, _res) => {
    throw notFound('Route not found');
  });
  app.use(errorHandler);

  return app;
}
