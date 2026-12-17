import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { RefreshToken } from '../models/RefreshToken';
import { IUser } from '../models/User';

export interface AccessTokenPayload {
  sub: string;
  role: IUser['role'];
  verificationStatus: IUser['verificationStatus'];
  accountStatus: IUser['accountStatus'];
  type: 'access';
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateNumericCode(length = 6): string {
  const max = Math.pow(10, length);
  const min = Math.pow(10, length - 1);
  return String(crypto.randomInt(min, max));
}

export function generateAccessToken(user: IUser): string {
  const payload: AccessTokenPayload = {
    sub: user._id.toString(),
    role: user.role,
    verificationStatus: user.verificationStatus,
    accountStatus: user.accountStatus,
    type: 'access',
  };

  const options: SignOptions = {
    expiresIn: env.jwtAccessExpiresIn as SignOptions['expiresIn'],
    issuer: 'surakshaai-auth',
    audience: 'surakshaai-mobile',
  };

  return jwt.sign(payload, env.jwtAccessSecret, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.jwtAccessSecret, {
    issuer: 'surakshaai-auth',
    audience: 'surakshaai-mobile',
  }) as AccessTokenPayload;

  if (decoded.type !== 'access' || !decoded.sub) {
    throw new Error('Invalid token payload');
  }

  return decoded;
}

export async function issueTokenPair(
  user: IUser,
  meta?: { deviceInfo?: string; ipAddress?: string; familyId?: string }
): Promise<{ accessToken: string; refreshToken: string; familyId: string }> {
  const accessToken = generateAccessToken(user);
  const rawRefreshToken = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashToken(rawRefreshToken);
  const familyId = meta?.familyId || crypto.randomUUID();
  const expiresAt = new Date(
    Date.now() + env.jwtRefreshExpiresDays * 24 * 60 * 60 * 1000
  );

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    familyId,
    expiresAt,
    deviceInfo: meta?.deviceInfo,
    ipAddress: meta?.ipAddress,
  });

  return { accessToken, refreshToken: rawRefreshToken, familyId };
}

export async function revokeRefreshTokenFamily(familyId: string): Promise<void> {
  await RefreshToken.updateMany(
    { familyId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } }
  );
}

export async function revokeAllUserRefreshTokens(
  userId: mongoose.Types.ObjectId | string
): Promise<void> {
  await RefreshToken.updateMany(
    { userId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } }
  );
}
