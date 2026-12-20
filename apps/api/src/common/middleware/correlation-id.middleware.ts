import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { RequestWithContext } from '../types/request-context';

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: RequestWithContext, res: Response, next: NextFunction): void {
    const headerVal = req.headers['x-correlation-id'];
    const correlationId =
      typeof headerVal === 'string' && /^[a-zA-Z0-9._-]{8,128}$/.test(headerVal)
        ? headerVal
        : `req_${randomUUID()}`;
    req.correlationId = correlationId;
    res.setHeader('x-correlation-id', correlationId);
    next();
  }
}
