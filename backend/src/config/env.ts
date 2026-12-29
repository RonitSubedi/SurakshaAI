import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const isTest = process.env.NODE_ENV === 'test';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isTest,
  port: Number(process.env.PORT || 5000),
  mongodbUri: process.env.MONGODB_URI || '',
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET ||
    (isTest ? 'test-access-secret-key-min-32-characters-long' : 'dev-suraksha-access-secret-change-in-env'),
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET ||
    (isTest ? 'test-refresh-secret-key-min-32-characters-long' : 'dev-suraksha-refresh-secret-change-in-env'),
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresDays: Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 7),
  privateStorageDir: path.resolve(
    process.cwd(),
    process.env.PRIVATE_STORAGE_DIR || './storage/private-documents'
  ),
  documentRetentionDays: Number(process.env.DOCUMENT_RETENTION_DAYS || 365),
  bcryptRounds: isTest ? 4 : 12,
  smtpHost: (process.env.SMTP_HOST || '').trim(),
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: (process.env.SMTP_USER || '').trim(),
  // Google shows App Passwords in groups separated by spaces.
  smtpPassword:
    process.env.SMTP_HOST?.trim().toLowerCase() === 'smtp.gmail.com'
      ? (process.env.SMTP_PASSWORD || '').replace(/\s/g, '')
      : process.env.SMTP_PASSWORD || '',
  emailFrom:
    process.env.EMAIL_FROM ||
    `SurakshaAI <${process.env.SMTP_USER?.trim() || 'noreply@surakshaai.local'}>`,
};

export function validateRuntimeEnv(): void {
  if (!env.mongodbUri || env.mongodbUri.includes('<username>')) {
    throw new Error(
      'MONGODB_URI is not configured. Copy backend/.env.example to backend/.env and set your MongoDB Atlas connection string.'
    );
  }
  if (env.isProduction) {
    if (
      env.jwtAccessSecret.includes('dev-suraksha') ||
      env.jwtAccessSecret.length < 32
    ) {
      throw new Error('JWT_ACCESS_SECRET must be at least 32 characters in production.');
    }
    if (
      env.jwtRefreshSecret.includes('dev-suraksha') ||
      env.jwtRefreshSecret.length < 32
    ) {
      throw new Error('JWT_REFRESH_SECRET must be at least 32 characters in production.');
    }
  }
}
