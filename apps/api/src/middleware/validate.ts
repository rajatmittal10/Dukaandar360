import type { Request, Response, NextFunction } from 'express';
import type { ZodSchema } from 'zod';
import { badRequest } from '../lib/errors';

/** Reads a URL parameter like :id and guarantees it is a plain string. */
export function param(req: Request, name: string): string {
  const value = (req.params as Record<string, unknown>)[name];
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) {
    throw badRequest(`Invalid ${name}`);
  }
  return value;
}

/**
 * Validates and cleans req.body with a Zod schema before the handler runs.
 * Unknown fields are stripped, so a client cannot sneak in e.g. { role: "OWNER" }.
 */
export function validateBody(schema: ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.body = schema.parse(req.body); // throws ZodError -> errorHandler -> 400
    next();
  };
}
