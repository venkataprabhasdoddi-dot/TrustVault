import bcrypt from 'bcrypt';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { SessionModel, ISession } from '../models/Session';
import { IUser, UserModel } from '../models/User';
import { hmacSha256, sha256String, timingSafeEqualHex } from '../utils/crypto';
import { ConflictError, UnauthorizedError } from '../utils/errors';
import { AuditService } from './AuditService';

const BCRYPT_ROUNDS = 12;

export interface JwtSessionPayload {
  sub: string;
  sid: string;
  jti: string;
  role: string;
}

export interface SafeUserDto {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toSafeUserDto(user: IUser): SafeUserDto {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

export function computeCsrfToken(sessionId: string): string {
  return hmacSha256(env.sessionSecret, sessionId);
}

export class AuthService {
  static async register(input: {
    name: string;
    email: string;
    password: string;
  }): Promise<SafeUserDto> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await UserModel.findOne({ email: normalizedEmail }).lean();
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const user = await UserModel.create({
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'user',
      isActive: true
    });

    await AuditService.logEvent({
      actorId: user._id,
      action: 'REGISTER',
      documentId: null,
      targetUserId: user._id,
      metadata: {
        email: user.email,
        role: user.role
      }
    });

    return toSafeUserDto(user);
  }

  static async login(input: { email: string; password: string }): Promise<{
    user: SafeUserDto;
    token: string;
    csrfToken: string;
    sessionId: string;
  }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const user = await UserModel.findOne({ email: normalizedEmail }).select('+passwordHash');

    if (!user || !user.isActive) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const jti = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256String(jti);
    const expiresAt = new Date(Date.now() + env.jwtExpiresInSeconds * 1000);

    const session = await SessionModel.create({
      userId: user._id,
      tokenHash,
      expiresAt,
      revokedAt: null
    });

    const payload: JwtSessionPayload = {
      sub: user._id.toString(),
      sid: session._id.toString(),
      jti,
      role: user.role
    };

    const token = jwt.sign(payload, env.jwtSecret, {
      expiresIn: env.jwtExpiresInSeconds
    });

    const csrfToken = computeCsrfToken(session._id.toString());

    await AuditService.logEvent({
      actorId: user._id,
      action: 'LOGIN',
      documentId: null,
      targetUserId: user._id,
      metadata: {
        sessionId: session._id.toString()
      }
    });

    return {
      user: toSafeUserDto(user),
      token,
      csrfToken,
      sessionId: session._id.toString()
    };
  }

  static async logout(sessionId: string, userId: string): Promise<void> {
    const now = new Date();
    const session = await SessionModel.findOneAndUpdate(
      { _id: sessionId, userId, revokedAt: null },
      { $set: { revokedAt: now } },
      { new: true }
    );

    if (session) {
      await AuditService.logEvent({
        actorId: userId,
        action: 'LOGOUT',
        documentId: null,
        targetUserId: userId,
        metadata: {
          sessionId
        }
      });
    }
  }

  static async verifySessionToken(token: string): Promise<{
    user: IUser;
    session: ISession;
    csrfToken: string;
  }> {
    let decoded: JwtSessionPayload;
    try {
      decoded = jwt.verify(token, env.jwtSecret) as JwtSessionPayload;
    } catch {
      throw new UnauthorizedError('Invalid or expired authentication token');
    }

    if (!decoded?.sub || !decoded?.sid || !decoded?.jti) {
      throw new UnauthorizedError('Malformed authentication token');
    }

    const session = await SessionModel.findOne({
      _id: decoded.sid,
      userId: decoded.sub,
      revokedAt: null,
      expiresAt: { $gt: new Date() }
    });

    if (!session) {
      throw new UnauthorizedError('Session has expired or been revoked');
    }

    const incomingHash = sha256String(decoded.jti);
    if (!timingSafeEqualHex(incomingHash, session.tokenHash)) {
      throw new UnauthorizedError('Session token verification failed');
    }

    const user = await UserModel.findById(decoded.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedError('User account is inactive or unavailable');
    }

    return {
      user,
      session,
      csrfToken: computeCsrfToken(session._id.toString())
    };
  }
}
