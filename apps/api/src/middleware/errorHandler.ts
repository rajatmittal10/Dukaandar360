import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import multer from 'multer';
import { Prisma } from '@prisma/client';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';

function isHttpClientError(err: unknown): err is { status: number; type?: string } {
  if (typeof err !== 'object' || err === null || !('status' in err)) return false;
  const status = (err as { status: unknown }).status;
  return typeof status === 'number' && status >= 400 && status < 500 && 'type' in err;
}

// Every error in the app ends up here (Express 5 forwards async errors too).
// The client always gets the same JSON shape: { error: { code, message, fields? } }
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: { code: 'VALIDATION', message: 'Please check the highlighted fields', fields: err.flatten().fieldErrors },
    });
    return;
  }

  // Errors from express.json(): broken JSON (400) or body too large (413).
  // These are the client's fault, so they must not show up as 500 server errors.
  if (isHttpClientError(err)) {
    const tooLarge = err.status === 413;
    res.status(err.status).json({
      error: {
        code: tooLarge ? 'PAYLOAD_TOO_LARGE' : 'BAD_REQUEST',
        message: tooLarge ? 'The data sent is too large' : 'The request was not valid JSON',
      },
    });
    return;
  }

  // Upload problems (file too big, too many files…) are the user's to fix, not a server crash.
  if (err instanceof multer.MulterError) {
    const tooBig = err.code === 'LIMIT_FILE_SIZE';
    res.status(tooBig ? 413 : 400).json({
      error: { code: tooBig ? 'FILE_TOO_LARGE' : 'BAD_UPLOAD', message: tooBig ? 'The file is too large. Please use a photo under 10 MB.' : 'The upload was not valid. Try one file at a time.' },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    res.status(409).json({ error: { code: 'CONFLICT', message: 'This already exists' } });
    return;
  }

  // P2025: update/delete found no row (e.g. wrong id, or another shop's id).
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
    return;
  }

  // Unknown error: log full details for us, show a generic message to the user.
  logger.error({ err, path: req.path }, 'Unhandled error');
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } });
}
