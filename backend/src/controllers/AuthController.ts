import { CookieOptions, NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AUTH_COOKIE_NAME } from '../middleware/authMiddleware';
import { AuthService, toSafeUserDto } from '../services/AuthService';
import { UserService } from '../services/UserService';

function getAuthCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? 'none' : 'lax',
    maxAge: env.jwtExpiresInSeconds * 1000,
    path: '/',
    ...(env.cookieDomain ? { domain: env.cookieDomain } : {})
  };
}

export class AuthController {
  static async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await AuthService.register(req.body);
      res.status(201).json({
        message: 'Registration successful',
        user
      });
    } catch (err) {
      next(err);
    }
  }

  static async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await AuthService.login(req.body);
      res.cookie(AUTH_COOKIE_NAME, result.token, getAuthCookieOptions());
      res.status(200).json({
        message: 'Login successful',
        user: result.user,
        csrfToken: result.csrfToken
      });
    } catch (err) {
      next(err);
    }
  }

  static async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.auth) {
        await AuthService.logout(req.auth.session._id.toString(), req.auth.user._id.toString());
      }
      const clearOptions = getAuthCookieOptions();
      delete clearOptions.maxAge;
      res.clearCookie(AUTH_COOKIE_NAME, clearOptions);
      res.status(200).json({ message: 'Logged out successfully' });
    } catch (err) {
      next(err);
    }
  }

  static async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const profile = await UserService.getProfile(req.auth!.user._id.toString());
      res.status(200).json({
        user: profile ?? toSafeUserDto(req.auth!.user),
        csrfToken: req.auth!.csrfToken
      });
    } catch (err) {
      next(err);
    }
  }
}
