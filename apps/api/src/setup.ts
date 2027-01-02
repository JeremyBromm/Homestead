import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** Which web pages may call the API, and what happens when it closes. */
export function setUp(app: INestApplication): void {
  const origins = (process.env.WEB_ORIGINS ?? 'http://localhost:5173').split(',');
  // Refuses changes sent by any other page; CORS alone only hides the answer.
  app.use((request: Request, response: Response, next: NextFunction) => {
    const { origin } = request.headers;
    const reads = request.method === 'GET' || request.method === 'HEAD';
    if (reads || !origin || origins.includes(origin)) return next();
    response.status(403).json({ message: 'That page may not use this API.' });
  });
  app.enableCors({ origin: origins, credentials: true });
  app.enableShutdownHooks();
}
