import { PrismaClient } from '@prisma/client';

// One shared client for the whole app. Each PrismaClient opens its own
// connection pool, so creating many would exhaust database connections.
export const prisma = new PrismaClient();
