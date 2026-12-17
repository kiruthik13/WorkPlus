import crypto from 'node:crypto';
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { Request, Response } from 'express';

@Injectable()
export class StructuredLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const started = Date.now();
    const requestId =
      (typeof req.headers['x-request-id'] === 'string' && req.headers['x-request-id']) ||
      crypto.randomUUID();

    res.setHeader('X-Request-Id', requestId);

    return next.handle().pipe(
      tap(() => {
        const durationMs = Date.now() - started;
        // Log only safe metadata; never log authorization headers, tokens, or request bodies
        this.logger.log(
          JSON.stringify({
            requestId,
            method: req.method,
            path: req.url.split('?')[0],
            statusCode: res.statusCode,
            durationMs,
          }),
        );
      }),
    );
  }
}
