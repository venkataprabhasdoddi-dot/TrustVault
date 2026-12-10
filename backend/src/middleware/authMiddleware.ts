import { NextFunction, Request, Response } from 'express';
import { ISession } from '../models/Session';
import { IUser } from '../models/User';
import { AuthService } from '../services/AuthService';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

export const AUTH_COOKIE_NAME = 'trustvault_token';

export interface AuthContext {
  user: IUser;
  session: ISession;
  csrfToken: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedError('Authentication cookie is missing');
    }

    const authContext = await AuthService.verifySessionToken(token);
    req.auth = authContext;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }
  if (req.auth.user.role !== 'admin') {
    next(new ForbiddenError('Administrator privileges required'));
    return;
  }
  next();
}
