import pino from 'pino';
import { isProd } from '../config/env';

// Structured JSON logs in production (searchable), pretty logs in development.
export const logger = pino({
  level: isProd ? 'info' : 'debug',
  redact: ['req.headers.authorization', 'req.headers.cookie', '*.password'],
  ...(isProd ? {} : { transport: { target: 'pino-pretty', options: { colorize: true } } }),
});
