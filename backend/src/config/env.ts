import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const isTest = process.env.NODE_ENV === 'test';
const isProd = process.env.NODE_ENV === 'production';

function getRequiredEnv(name: string, fallbackForDevTest: string): string {
  const value = process.env[name]?.trim();
  if (value) return value;
  if (isProd) {
    throw new Error(`Missing required environment variable in production: ${name}`);
  }
  return fallbackForDevTest;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  isTest,
  port: Number(process.env.PORT || 5000),
  mongodbUri: getRequiredEnv(
    'MONGODB_URI',
    isTest ? 'mongodb://127.0.0.1:27017/trustvault_test' : 'mongodb://127.0.0.1:27017/trustvault'
  ),
  jwtSecret: getRequiredEnv(
    'JWT_SECRET',
    'dev-only-jwt-secret-change-me-in-production-64-characters-min-len'
  ),
  sessionSecret: getRequiredEnv(
    'SESSION_SECRET',
    'dev-only-session-secret-change-me-in-production-64-characters-min'
  ),
  clientUrl: process.env.CLIENT_URL?.trim() || 'http://localhost:5173',
  maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB || 10),
  get maxFileSizeBytes(): number {
    return Math.max(1, this.maxFileSizeMb) * 1024 * 1024;
  },
  cookieDomain: process.env.COOKIE_DOMAIN?.trim() || undefined,
  jwtExpiresInSeconds: 60 * 60 * 24 // 24 hours
};
