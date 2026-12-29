import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import {
  isSmtpConfigured,
  sendEmailVerificationOtp,
  sendPasswordChangedNotice,
  sendPasswordResetOtp,
} from '../services/emailService';
import { EmailVerificationOtp } from '../models/EmailVerificationOtp';
import { PasswordResetToken } from '../models/PasswordResetToken';
import { RefreshToken } from '../models/RefreshToken';
import { User } from '../models/User';
import {
  IDocumentMetadata,
  VerificationApplication,
} from '../models/VerificationApplication';
import { recordAuditLog } from '../services/auditService';
import {
  cleanupStoredFiles,
  storePrivateDocument,
} from '../services/storageService';
import {
  generateNumericCode,
  hashToken,
  issueTokenPair,
  revokeAllUserRefreshTokens,
  revokeRefreshTokenFamily,
} from '../services/tokenService';
import { serializeUser } from '../services/userSerializer';
import { AppError } from '../middleware/errorHandler';
import { formatZodError } from '../middleware/validate';
import {
  rescuerRegistrationSchema,
  userRegistrationSchema,
} from '../validators/authValidators';

function normalizePhone(phone?: string): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return undefined;
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function buildReferenceNumber(role: 'user' | 'rescuer'): string {
  const prefix = role === 'rescuer' ? 'SRK-RSC' : 'SRK-USR';
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${suffix}`;
}

function getRetentionDate(): Date {
  return new Date(
    Date.now() + env.documentRetentionDays * 24 * 60 * 60 * 1000
  );
}

const EMAIL_OTP_TTL_MS = 10 * 60 * 1000;
const EMAIL_OTP_RESEND_MS = 60 * 1000;
const EMAIL_GRANT_TTL_MS = 30 * 60 * 1000;
const MAX_EMAIL_OTP_ATTEMPTS = 5;

async function findValidEmailVerificationGrant(
  email: string,
  grantToken: string
) {
  const record = await EmailVerificationOtp.findOne({
    email,
    grantHash: hashToken(grantToken),
    usedAt: { $exists: false },
  }).sort({ createdAt: -1 });

  if (
    !record ||
    !record.verifiedAt ||
    !record.grantExpiresAt ||
    record.grantExpiresAt.getTime() <= Date.now()
  ) {
    return null;
  }

  return record;
}

async function markEmailVerificationGrantUsed(
  record: InstanceType<typeof EmailVerificationOtp>
): Promise<void> {
  record.usedAt = new Date();
  record.grantHash = undefined;
  record.grantExpiresAt = undefined;
  await record.save();
}

async function issueEmailOtp(email: string): Promise<{
  cooldown: boolean;
  retryAfterSeconds: number;
}> {
  const recent = await EmailVerificationOtp.findOne({
    email,
    usedAt: { $exists: false },
  }).sort({ createdAt: -1 });

  if (recent && Date.now() - recent.lastSentAt.getTime() < EMAIL_OTP_RESEND_MS) {
    const retryAfterSeconds = Math.ceil(
      (EMAIL_OTP_RESEND_MS - (Date.now() - recent.lastSentAt.getTime())) / 1000
    );
    return { cooldown: true, retryAfterSeconds };
  }

  const code = generateNumericCode(6);
  await EmailVerificationOtp.deleteMany({ email, usedAt: { $exists: false } });
  const record = await EmailVerificationOtp.create({
    email,
    tokenHash: hashToken(code),
    attempts: 0,
    expiresAt: new Date(Date.now() + EMAIL_OTP_TTL_MS),
    lastSentAt: new Date(),
  });

  try {
    await sendEmailVerificationOtp(email, code);
  } catch (err) {
    await EmailVerificationOtp.deleteOne({ _id: record._id });
    throw err;
  }

  return { cooldown: false, retryAfterSeconds: Math.ceil(EMAIL_OTP_RESEND_MS / 1000) };
}

type UploadedFileMap = Record<string, Express.Multer.File[]>;

export async function registerUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const uploadedKeys: string[] = [];

  try {
    const parsed = userRegistrationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid registration data.',
        errors: formatZodError(parsed.error),
      });
      return;
    }

    const files = (req.files || {}) as UploadedFileMap;
    const frontFile = files.citizenshipFront?.[0];
    const backFile = files.citizenshipBack?.[0];

    if (!frontFile || !backFile) {
      res.status(400).json({
        success: false,
        message:
          'Both Nepalese citizenship front-side and back-side photographs are required.',
      });
      return;
    }

    const existing = await User.findOne({ email: parsed.data.email });
    if (existing) {
      res.status(409).json({
        success: false,
        message: 'An account with this email address already exists.',
      });
      return;
    }

    const emailGrant = await findValidEmailVerificationGrant(
      parsed.data.email,
      parsed.data.emailVerificationToken
    );
    if (!emailGrant) {
      res.status(400).json({
        success: false,
        message: 'Verify your email before completing registration.',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, env.bcryptRounds);
    const referenceNumber = buildReferenceNumber('user');

    // Explicitly enforce user + pending status regardless of body fields
    const user = new User({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      phone: parsed.data.phone,
      phoneNormalized: normalizePhone(parsed.data.phone),
      passwordHash,
      role: 'user',
      accountStatus: 'active',
      verificationStatus: 'pending',
      emailVerified: true,
      dateOfBirth: parsed.data.dateOfBirth,
      address: {
        province: parsed.data.province,
        district: parsed.data.district,
        municipality: parsed.data.municipality,
      },
      applicationReferenceNumber: referenceNumber,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsentAccepted: true,
      consentAcceptedAt: new Date(),
    });

    const userIdStr = user._id.toString();
    const storedFront = await storePrivateDocument(userIdStr, frontFile);
    uploadedKeys.push(storedFront.storageKey);

    const storedBack = await storePrivateDocument(userIdStr, backFile);
    uploadedKeys.push(storedBack.storageKey);

    await user.save();

    const application = await VerificationApplication.create({
      userId: user._id,
      applicationReferenceNumber: referenceNumber,
      applicantRole: 'user',
      status: 'pending',
      personalSnapshot: {
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        phone: parsed.data.phone,
        dateOfBirth: parsed.data.dateOfBirth,
        province: parsed.data.province,
        district: parsed.data.district,
        municipality: parsed.data.municipality,
      },
      documents: [
        { documentType: 'citizenship_front', ...storedFront },
        { documentType: 'citizenship_back', ...storedBack },
      ] as IDocumentMetadata[],
      submissionCount: 1,
      submittedAt: new Date(),
      retentionPolicy: {
        retainUntil: getRetentionDate(),
        purpose: 'Citizen identity verification for SurakshaAI disaster network',
      },
    });

    await markEmailVerificationGrantUsed(emailGrant);

    const tokens = await issueTokenPair(user, {
      deviceInfo: req.get('user-agent'),
      ipAddress: req.ip,
    });

    await recordAuditLog({
      actorId: user._id,
      actorRole: 'user',
      actorEmail: user.email,
      action: 'USER_REGISTERED',
      targetUserId: user._id,
      targetApplicationId: application._id,
      details: { applicationReferenceNumber: referenceNumber },
      req,
    });

    res.status(201).json({
      success: true,
      message:
        'Registration submitted successfully. Your identity verification is pending administrator review.',
      data: {
        user: serializeUser(user),
        applicationReferenceNumber: referenceNumber,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  } catch (err) {
    await cleanupStoredFiles(uploadedKeys);
    next(err);
  }
}

export async function registerRescuer(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const uploadedKeys: string[] = [];

  try {
    const parsed = rescuerRegistrationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid rescuer registration data.',
        errors: formatZodError(parsed.error),
      });
      return;
    }

    const files = (req.files || {}) as UploadedFileMap;
    const frontFile = files.citizenshipFront?.[0];
    const backFile = files.citizenshipBack?.[0];
    const idCardFile = files.employeeIdCard?.[0];
    const certFile = files.professionalCertificate?.[0];

    if (!frontFile || !backFile || !idCardFile || !certFile) {
      res.status(400).json({
        success: false,
        message:
          'All four verification documents are required: citizenship front, citizenship back, official employee ID card, and professional certificate/authorization letter.',
      });
      return;
    }

    const existing = await User.findOne({ email: parsed.data.email });
    if (existing) {
      res.status(409).json({
        success: false,
        message: 'An account with this email address already exists.',
      });
      return;
    }

    const emailGrant = await findValidEmailVerificationGrant(
      parsed.data.email,
      parsed.data.emailVerificationToken
    );
    if (!emailGrant) {
      res.status(400).json({
        success: false,
        message: 'Verify your email before completing registration.',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, env.bcryptRounds);
    const referenceNumber = buildReferenceNumber('rescuer');

    // Explicitly enforce rescuer + pending status regardless of body fields
    const user = new User({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      phone: parsed.data.phone,
      phoneNormalized: normalizePhone(parsed.data.phone),
      passwordHash,
      role: 'rescuer',
      accountStatus: 'active',
      verificationStatus: 'pending',
      emailVerified: true,
      dateOfBirth: parsed.data.dateOfBirth,
      address: {
        province: parsed.data.province,
        district: parsed.data.district,
        municipality: parsed.data.municipality,
      },
      rescuerProfile: {
        organizationName: parsed.data.organizationName,
        organizationType: parsed.data.organizationType,
        designation: parsed.data.designation,
        employeeId: parsed.data.employeeId,
      },
      applicationReferenceNumber: referenceNumber,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsentAccepted: true,
      consentAcceptedAt: new Date(),
    });

    const userIdStr = user._id.toString();
    const storedFront = await storePrivateDocument(userIdStr, frontFile);
    uploadedKeys.push(storedFront.storageKey);

    const storedBack = await storePrivateDocument(userIdStr, backFile);
    uploadedKeys.push(storedBack.storageKey);

    const storedIdCard = await storePrivateDocument(userIdStr, idCardFile);
    uploadedKeys.push(storedIdCard.storageKey);

    const storedCert = await storePrivateDocument(userIdStr, certFile, {
      allowPdf: true,
    });
    uploadedKeys.push(storedCert.storageKey);

    await user.save();

    const application = await VerificationApplication.create({
      userId: user._id,
      applicationReferenceNumber: referenceNumber,
      applicantRole: 'rescuer',
      status: 'pending',
      personalSnapshot: {
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        phone: parsed.data.phone,
        dateOfBirth: parsed.data.dateOfBirth,
        province: parsed.data.province,
        district: parsed.data.district,
        municipality: parsed.data.municipality,
      },
      rescuerSnapshot: {
        organizationName: parsed.data.organizationName,
        organizationType: parsed.data.organizationType,
        designation: parsed.data.designation,
        employeeId: parsed.data.employeeId,
      },
      documents: [
        { documentType: 'citizenship_front', ...storedFront },
        { documentType: 'citizenship_back', ...storedBack },
        { documentType: 'employee_id_card', ...storedIdCard },
        { documentType: 'professional_certificate', ...storedCert },
      ] as IDocumentMetadata[],
      submissionCount: 1,
      submittedAt: new Date(),
      retentionPolicy: {
        retainUntil: getRetentionDate(),
        purpose: 'Rescuer credential & identity verification for SurakshaAI',
      },
    });

    await markEmailVerificationGrantUsed(emailGrant);

    const tokens = await issueTokenPair(user, {
      deviceInfo: req.get('user-agent'),
      ipAddress: req.ip,
    });

    await recordAuditLog({
      actorId: user._id,
      actorRole: 'rescuer',
      actorEmail: user.email,
      action: 'RESCUER_REGISTERED',
      targetUserId: user._id,
      targetApplicationId: application._id,
      details: {
        applicationReferenceNumber: referenceNumber,
        organizationName: parsed.data.organizationName,
      },
      req,
    });

    res.status(201).json({
      success: true,
      message:
        'Rescuer application submitted successfully. Rescuer privileges remain locked until administrator approval.',
      data: {
        user: serializeUser(user),
        applicationReferenceNumber: referenceNumber,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  } catch (err) {
    await cleanupStoredFiles(uploadedKeys);
    next(err);
  }
}

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, password, deviceInfo } = req.body as {
      email: string;
      password: string;
      deviceInfo?: string;
    };

    const identifier = email.trim();
    const isEmail = identifier.includes('@');
    const normalizedPhone = normalizePhone(identifier);

    const user = isEmail
      ? await User.findOne({ email: identifier.toLowerCase() }).select('+passwordHash')
      : await User.findOne({
          $or: [
            { phone: identifier },
            ...(normalizedPhone ? [{ phoneNormalized: normalizedPhone }] : []),
          ],
        }).select('+passwordHash');

    if (!user) {
      await recordAuditLog({
        actorRole: 'guest',
        actorEmail: identifier,
        action: 'LOGIN_FAILED',
        details: { reason: 'account_not_found' },
        req,
      });
      res.status(401).json({
        success: false,
        message: 'Invalid email/phone or password.',
      });
      return;
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      await recordAuditLog({
        actorId: user._id,
        actorRole: user.role,
        actorEmail: user.email,
        action: 'LOGIN_FAILED',
        targetUserId: user._id,
        details: { reason: 'invalid_password' },
        req,
      });
      res.status(401).json({
        success: false,
        message: 'Invalid email/phone or password.',
      });
      return;
    }

    if (user.accountStatus === 'suspended') {
      await recordAuditLog({
        actorId: user._id,
        actorRole: user.role,
        actorEmail: user.email,
        action: 'LOGIN_BLOCKED_SUSPENDED',
        targetUserId: user._id,
        req,
      });
      res.status(403).json({
        success: false,
        code: 'ACCOUNT_SUSPENDED',
        message:
          'Your account has been suspended. Please contact the system administrator.',
      });
      return;
    }

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await issueTokenPair(user, {
      deviceInfo: deviceInfo || req.get('user-agent'),
      ipAddress: req.ip,
    });

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: 'LOGIN_SUCCESS',
      targetUserId: user._id,
      req,
    });

    res.status(200).json({
      success: true,
      message: 'Signed in successfully.',
      data: {
        user: serializeUser(user),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function refreshSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { refreshToken } = req.body as { refreshToken: string };
    const tokenHash = hashToken(refreshToken);

    const existingToken = await RefreshToken.findOne({ tokenHash });
    if (!existingToken) {
      res.status(401).json({
        success: false,
        message: 'Invalid refresh token.',
      });
      return;
    }

    // Reuse detection: if an already-revoked token is replayed, revoke entire token family
    if (existingToken.revokedAt) {
      await revokeRefreshTokenFamily(existingToken.familyId);
      await recordAuditLog({
        actorId: existingToken.userId,
        actorRole: 'system',
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        targetUserId: existingToken.userId,
        details: { familyId: existingToken.familyId },
        req,
      });
      res.status(401).json({
        success: false,
        message: 'Session security alert: please sign in again.',
      });
      return;
    }

    if (existingToken.expiresAt.getTime() <= Date.now()) {
      existingToken.revokedAt = new Date();
      await existingToken.save();
      res.status(401).json({
        success: false,
        message: 'Refresh token expired. Please sign in again.',
      });
      return;
    }

    const user = await User.findById(existingToken.userId);
    if (!user || user.accountStatus === 'suspended') {
      await revokeRefreshTokenFamily(existingToken.familyId);
      res.status(403).json({
        success: false,
        message: 'Account unavailable or suspended.',
      });
      return;
    }

    const nextPair = await issueTokenPair(user, {
      deviceInfo: req.get('user-agent'),
      ipAddress: req.ip,
      familyId: existingToken.familyId,
    });

    existingToken.revokedAt = new Date();
    existingToken.replacedByTokenHash = hashToken(nextPair.refreshToken);
    await existingToken.save();

    res.status(200).json({
      success: true,
      data: {
        user: serializeUser(user),
        accessToken: nextPair.accessToken,
        refreshToken: nextPair.refreshToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { refreshToken } = req.body as { refreshToken?: string };

    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      const doc = await RefreshToken.findOne({ tokenHash });
      if (doc && !doc.revokedAt) {
        doc.revokedAt = new Date();
        await doc.save();
      }
    } else if (req.authUser) {
      await revokeAllUserRefreshTokens(req.authUser._id);
    }

    if (req.authUser) {
      await recordAuditLog({
        actorId: req.authUser._id,
        actorRole: req.authUser.role,
        actorEmail: req.authUser.email,
        action: 'LOGOUT',
        targetUserId: req.authUser._id,
        req,
      });
    }

    res.status(200).json({
      success: true,
      message: 'Logged out securely.',
    });
  } catch (err) {
    next(err);
  }
}

export async function getCurrentUser(
  req: Request,
  res: Response
): Promise<void> {
  const user = req.authUser!;
  res.status(200).json({
    success: true,
    data: {
      user: serializeUser(user),
    },
  });
}

const OTP_TTL_MS = 5 * 60 * 1000;
const RESET_GRANT_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 45 * 1000;
const MAX_OTP_ATTEMPTS = 5;

export async function forgotPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email } = req.body as { email: string };
    const user = await User.findOne({ email });
    let devResetCode: string | undefined;

    if (user && user.accountStatus === 'active') {
      const recent = await PasswordResetToken.findOne({
        userId: user._id,
        usedAt: { $exists: false },
      }).sort({ createdAt: -1 });

      const coolingDown =
        recent && Date.now() - recent.createdAt.getTime() < RESEND_COOLDOWN_MS;

      if (!coolingDown) {
        const code = generateNumericCode(6);
        await PasswordResetToken.deleteMany({ userId: user._id, usedAt: { $exists: false } });
        await PasswordResetToken.create({
          userId: user._id,
          tokenHash: hashToken(code),
          attempts: 0,
          expiresAt: new Date(Date.now() + OTP_TTL_MS),
        });

        // Reset codes go out by email only. Automated tests read them from the response.
        if (env.isTest && !isSmtpConfigured()) {
          devResetCode = code;
        } else {
          try {
            if (!isSmtpConfigured()) {
              throw new AppError('Email delivery is not configured. Please try again later.', 503);
            }
            await sendPasswordResetOtp(user.email, code);
          } catch (mailError) {
            await PasswordResetToken.deleteMany({ userId: user._id, usedAt: { $exists: false } });
            if (mailError instanceof AppError) throw mailError;
            throw new AppError('Could not send the reset email. Please try again later.', 502);
          }
        }

        await recordAuditLog({
          actorId: user._id,
          actorRole: user.role,
          actorEmail: user.email,
          action: 'PASSWORD_RESET_REQUESTED',
          targetUserId: user._id,
          req,
        });
      }
    }

    res.status(200).json({
      success: true,
      message:
        'If an account exists for that email, a verification code has been sent. The code expires in 5 minutes.',
      ...(devResetCode ? { data: { devResetCode } } : {}),
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyResetOtp(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, code } = req.body as { email: string; code: string };
    const invalid = () => {
      res.status(400).json({
        success: false,
        message: 'That code is incorrect or has expired.',
      });
    };

    const user = await User.findOne({ email });
    if (!user || user.accountStatus !== 'active') {
      invalid();
      return;
    }

    const record = await PasswordResetToken.findOne({
      userId: user._id,
      usedAt: { $exists: false },
    }).sort({ createdAt: -1 });

    if (!record || record.expiresAt.getTime() <= Date.now() || record.attempts >= MAX_OTP_ATTEMPTS) {
      if (record && record.usedAt == null) {
        record.usedAt = new Date();
        await record.save();
      }
      invalid();
      return;
    }

    if (record.tokenHash !== hashToken(code)) {
      record.attempts += 1;
      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        record.usedAt = new Date();
      }
      await record.save();
      invalid();
      return;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    record.usedAt = new Date();
    record.resetGrantHash = hashToken(resetToken);
    record.resetGrantExpiresAt = new Date(Date.now() + RESET_GRANT_TTL_MS);
    await record.save();

    res.status(200).json({
      success: true,
      message: 'Code verified. You can choose a new password.',
      data: { resetToken },
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, resetToken, newPassword } = req.body as {
      email: string;
      resetToken: string;
      newPassword: string;
    };

    const user = await User.findOne({ email }).select('+passwordHash');
    const record = user
      ? await PasswordResetToken.findOne({
          userId: user._id,
          resetGrantHash: hashToken(resetToken),
        })
      : null;

    if (
      !user ||
      !record ||
      !record.resetGrantExpiresAt ||
      record.resetGrantExpiresAt.getTime() <= Date.now()
    ) {
      res.status(400).json({
        success: false,
        message: 'This reset session is invalid or has expired. Request a new code.',
      });
      return;
    }

    user.passwordHash = await bcrypt.hash(newPassword, env.bcryptRounds);
    await user.save();

    record.resetGrantHash = undefined;
    record.resetGrantExpiresAt = undefined;
    await record.save();

    await revokeAllUserRefreshTokens(user._id);
    await sendPasswordChangedNotice(user.email).catch(() => undefined);

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: 'PASSWORD_RESET_COMPLETED',
      targetUserId: user._id,
      req,
    });

    res.status(200).json({
      success: true,
      message: 'Your password has been reset. Please sign in with your new password.',
    });
  } catch (err) {
    next(err);
  }
}

export async function sendEmailOtp(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email } = req.body as { email: string };
    const existing = await User.findOne({ email });
    if (existing) {
      res.status(409).json({
        success: false,
        message: 'An account with this email address already exists.',
      });
      return;
    }

    const result = await issueEmailOtp(email);
    if (result.cooldown) {
      res.status(429).json({
        success: false,
        message: `Please wait ${result.retryAfterSeconds} seconds before requesting another code.`,
        data: { retryAfterSeconds: result.retryAfterSeconds },
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'A verification code has been sent to your email. It expires in 10 minutes.',
      data: {
        expiresInSeconds: Math.ceil(EMAIL_OTP_TTL_MS / 1000),
        resendAfterSeconds: result.retryAfterSeconds,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyEmailOtp(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, code } = req.body as { email: string; code: string };
    const invalid = (message = 'That code is incorrect or has expired.') => {
      res.status(400).json({
        success: false,
        message,
      });
    };

    const record = await EmailVerificationOtp.findOne({
      email,
      usedAt: { $exists: false },
    }).sort({ createdAt: -1 });

    if (!record || record.expiresAt.getTime() <= Date.now() || record.attempts >= MAX_EMAIL_OTP_ATTEMPTS) {
      if (record && record.usedAt == null) {
        record.usedAt = new Date();
        await record.save();
      }
      invalid();
      return;
    }

    if (record.tokenHash !== hashToken(code)) {
      record.attempts += 1;
      if (record.attempts >= MAX_EMAIL_OTP_ATTEMPTS) {
        record.usedAt = new Date();
      }
      await record.save();
      invalid(
        record.attempts >= MAX_EMAIL_OTP_ATTEMPTS
          ? 'Too many incorrect attempts. Request a new code.'
          : 'That code is incorrect or has expired.'
      );
      return;
    }

    const grantToken = crypto.randomBytes(32).toString('hex');
    record.verifiedAt = new Date();
    record.grantHash = hashToken(grantToken);
    record.grantExpiresAt = new Date(Date.now() + EMAIL_GRANT_TTL_MS);
    record.tokenHash = hashToken(crypto.randomBytes(16).toString('hex'));
    await record.save();

    res.status(200).json({
      success: true,
      message: 'Email verified. You can complete registration.',
      data: { emailVerificationToken: grantToken },
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyEmail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, code } = req.body as { email: string; code: string };
    const user = await User.findOne({ email });

    if (!user) {
      res.status(400).json({
        success: false,
        message: 'Invalid email verification request.',
      });
      return;
    }

    if (user.emailVerified) {
      res.status(200).json({
        success: true,
        message: 'Email address is already verified.',
        data: { user: serializeUser(user) },
      });
      return;
    }

    const record = await EmailVerificationOtp.findOne({
      email,
      usedAt: { $exists: false },
    }).sort({ createdAt: -1 });

    if (
      !record ||
      record.expiresAt.getTime() <= Date.now() ||
      record.attempts >= MAX_EMAIL_OTP_ATTEMPTS
    ) {
      if (record && record.usedAt == null) {
        record.usedAt = new Date();
        await record.save();
      }
      res.status(400).json({
        success: false,
        message: 'Verification code is invalid or expired.',
      });
      return;
    }

    if (record.tokenHash !== hashToken(code)) {
      record.attempts += 1;
      if (record.attempts >= MAX_EMAIL_OTP_ATTEMPTS) {
        record.usedAt = new Date();
      }
      await record.save();
      res.status(400).json({
        success: false,
        message:
          record.attempts >= MAX_EMAIL_OTP_ATTEMPTS
            ? 'Too many incorrect attempts. Request a new code.'
            : 'Verification code is invalid or expired.',
      });
      return;
    }

    record.usedAt = new Date();
    await record.save();

    user.emailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    await user.save();

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: 'EMAIL_VERIFIED',
      targetUserId: user._id,
      req,
    });

    res.status(200).json({
      success: true,
      message: 'Email address verified successfully.',
      data: { user: serializeUser(user) },
    });
  } catch (err) {
    next(err);
  }
}

export async function resendEmailVerification(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = req.authUser!;
    if (user.emailVerified) {
      res.status(200).json({
        success: true,
        message: 'Email is already verified.',
      });
      return;
    }

    const result = await issueEmailOtp(user.email);
    if (result.cooldown) {
      res.status(429).json({
        success: false,
        message: `Please wait ${result.retryAfterSeconds} seconds before requesting another code.`,
        data: { retryAfterSeconds: result.retryAfterSeconds },
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'A new verification code has been sent to your email.',
      data: {
        expiresInSeconds: Math.ceil(EMAIL_OTP_TTL_MS / 1000),
        resendAfterSeconds: result.retryAfterSeconds,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authUser = req.authUser!;
    const { currentPassword, newPassword } = req.body as {
      currentPassword: string;
      newPassword: string;
    };

    const user = await User.findById(authUser._id).select('+passwordHash');
    if (!user) {
      res.status(404).json({
        success: false,
        message: 'Account not found.',
      });
      return;
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      res.status(400).json({
        success: false,
        message: 'Current password is incorrect.',
      });
      return;
    }

    user.passwordHash = await bcrypt.hash(newPassword, env.bcryptRounds);
    await user.save();

    await revokeAllUserRefreshTokens(user._id);

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: 'PASSWORD_CHANGED',
      targetUserId: user._id,
      req,
    });

    const tokens = await issueTokenPair(user, {
      deviceInfo: req.get('user-agent'),
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Password updated successfully.',
      data: {
        user: serializeUser(user),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  } catch (err) {
    next(err);
  }
}
