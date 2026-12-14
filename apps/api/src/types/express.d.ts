import type { Role } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth. shopId here is the ONLY shopId queries may use. */
      auth?: {
        userId: string;
        shopId: string;
        role: Role;
      };
    }
  }
}

export {};
