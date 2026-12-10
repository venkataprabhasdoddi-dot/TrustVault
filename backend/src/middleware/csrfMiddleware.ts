import { NextFunction, Request, Response } from 'express';
import { timingSafeEqualHex } from '../utils/crypto';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function verifyCsrf(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  if (!req.auth) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }

  const headerToken = req.get('X-CSRF-Token');
  if (!headerToken || !timingSafeEqualHex(headerToken, req.auth.csrfToken)) {
    next(new ForbiddenError('Invalid or missing CSRF token'));
    return;
  }

  next();
}
