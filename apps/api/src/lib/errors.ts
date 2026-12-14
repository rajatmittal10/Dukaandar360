// Errors we throw on purpose. The error handler turns them into clean
// JSON responses. Anything else is an unexpected bug -> 500 + logged.
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'ERROR',
  ) {
    super(message);
  }
}

export const badRequest = (msg: string) => new AppError(400, msg, 'BAD_REQUEST');
export const unauthorized = (msg = 'Please log in again') => new AppError(401, msg, 'UNAUTHORIZED');
export const forbidden = (msg = 'You do not have permission') => new AppError(403, msg, 'FORBIDDEN');
export const notFound = (msg = 'Not found') => new AppError(404, msg, 'NOT_FOUND');
export const conflict = (msg: string) => new AppError(409, msg, 'CONFLICT');
