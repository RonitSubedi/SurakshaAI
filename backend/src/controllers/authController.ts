import crypto from 'crypto';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import {
  isSmtpConfigured,
  sendEmailVerificationOtp,
  sendPasswordChangedNotice,
  sendPasswordResetOtp,
} from '../services/emailService';
import { AppError } from '../middleware/errorHandler';
import { PasswordResetToken } from '../models/PasswordResetToken';
import { PendingRegistration } from '../models/PendingRegistration';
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
const PENDING_REGISTRATION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

async function deliverCode(send: () => Promise<void>): Promise<void> {
  if (!env.isTest && !isSmtpConfigured()) {
    throw new AppError('Email delivery is not configured. Please try again later.', 503);
  }
  try {
    await send();
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('Could not send the email. Please try again later.', 502);
  }
}

type UploadedFileMap = Record<string, Express.Multer.File[]>;

function isDuplicateKey(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: number }).code === 11000);
}

async function cleanupPendingFiles(documents: IDocumentMetadata[]): Promise<void> {
  await cleanupStoredFiles(documents.map((doc) => doc.storageKey));
}

export async function cleanupExpiredPendingRegistrations(): Promise<void> {
  const expired = await PendingRegistration.find({
    status: 'pending',
    expiresAt: { $lte: new Date() },
  });
  for (const pending of expired) {
    await cleanupPendingFiles(pending.documents);
    pending.status = 'expired';
    await pending.save();
  }
}

async function storeRegistrationDocuments(
  storageOwner: string,
  files: UploadedFileMap,
  role: 'user' | 'rescuer'
): Promise<IDocumentMetadata[]> {
  const frontFile = files.citizenshipFront?.[0];
  const backFile = files.citizenshipBack?.[0];
  if (!frontFile || !backFile) {
    throw new AppError(
      'Both Nepalese citizenship front-side and back-side photographs are required.',
      400
    );
  }

  const stored: IDocumentMetadata[] = [];
  const storedFront = await storePrivateDocument(storageOwner, frontFile);
  stored.push({ documentType: 'citizenship_front', ...storedFront } as IDocumentMetadata);
  const storedBack = await storePrivateDocument(storageOwner, backFile);
  stored.push({ documentType: 'citizenship_back', ...storedBack } as IDocumentMetadata);

  if (role === 'rescuer') {
    const idCardFile = files.employeeIdCard?.[0];
    const certFile = files.professionalCertificate?.[0];
    if (!idCardFile || !certFile) {
      await cleanupPendingFiles(stored);
      throw new AppError(
        'All four verification documents are required: citizenship front, citizenship back, official employee ID card, and professional certificate/authorization letter.',
        400
      );
    }
    const storedIdCard = await storePrivateDocument(storageOwner, idCardFile);
    stored.push({ documentType: 'employee_id_card', ...storedIdCard } as IDocumentMetadata);
    const storedCert = await storePrivateDocument(storageOwner, certFile, { allowPdf: true });
    stored.push({
      documentType: 'professional_certificate',
      ...storedCert,
    } as IDocumentMetadata);
  }

  return stored;
}

async function startPendingRegistration(
  req: Request,
  res: Response,
  role: 'user' | 'rescuer'
): Promise<void> {
  await cleanupExpiredPendingRegistrations();

  const parsed =
    role === 'user'
      ? userRegistrationSchema.safeParse(req.body)
      : rescuerRegistrationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: parsed.error.issues[0]?.message || 'Invalid registration data.',
      errors: formatZodError(parsed.error),
    });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    res.status(409).json({
      success: false,
      message: 'An account with this email address already exists.',
    });
    return;
  }

  const activePending = await PendingRegistration.findOne({ email, status: 'pending' });
  if (activePending && activePending.expiresAt.getTime() > Date.now()) {
    res.status(409).json({
      success: false,
      message:
        'A registration request for this email is already waiting for verification. Enter the code from your email or wait for it to expire.',
    });
    return;
  }
  if (activePending) {
    await cleanupPendingFiles(activePending.documents);
    activePending.status = 'expired';
    await activePending.save();
  }

  const pendingId = new mongoose.Types.ObjectId();
  const documents = await storeRegistrationDocuments(
    pendingId.toString(),
    (req.files || {}) as UploadedFileMap,
    role
  );
  const otp = generateNumericCode(6);
  const passwordHash = await bcrypt.hash(parsed.data.password, env.bcryptRounds);
  const rescuerData = parsed.data as typeof parsed.data & {
    organizationName?: string;
    organizationType?: string;
    designation?: string;
    employeeId?: string;
  };

  try {
    await PendingRegistration.create({
      _id: pendingId,
      email,
      role,
      passwordHash,
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      phoneNormalized: normalizePhone(parsed.data.phone),
      dateOfBirth: parsed.data.dateOfBirth,
      province: parsed.data.province,
      district: parsed.data.district,
      municipality: parsed.data.municipality,
      organizationName: rescuerData.organizationName,
      organizationType: rescuerData.organizationType,
      designation: rescuerData.designation,
      employeeId: rescuerData.employeeId,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsentAccepted: true,
      documents,
      otpHash: hashToken(otp),
      otpExpiresAt: new Date(Date.now() + EMAIL_OTP_TTL_MS),
      otpAttempts: 0,
      resendCount: 0,
      lastSentAt: new Date(),
      status: 'pending',
      expiresAt: new Date(Date.now() + PENDING_REGISTRATION_TTL_MS),
    });
  } catch (err) {
    await cleanupPendingFiles(documents);
    if (isDuplicateKey(err)) {
      res.status(409).json({
        success: false,
        message:
          'A registration request for this email is already waiting for verification. Enter the code from your email or wait for it to expire.',
      });
      return;
    }
    throw err;
  }

  try {
    await deliverCode(() => sendEmailVerificationOtp(email, otp));
  } catch (err) {
    await PendingRegistration.deleteOne({ _id: pendingId });
    await cleanupPendingFiles(documents);
    throw err;
  }

  await recordAuditLog({
    actorRole: 'guest',
    actorEmail: email,
    action: role === 'rescuer' ? 'RESCUER_REGISTRATION_STARTED' : 'USER_REGISTRATION_STARTED',
    details: { role },
    req,
  });

  res.status(202).json({
    success: true,
    message: 'Check your email for the 6-digit verification code. The code expires in 10 minutes.',
    data: {
      email,
      expiresInSeconds: EMAIL_OTP_TTL_MS / 1000,
      resendAfterSeconds: EMAIL_OTP_RESEND_MS / 1000,
    },
  });
}

async function createAccountFromPending(
  pending: InstanceType<typeof PendingRegistration>,
  req: Request
) {
  const referenceNumber = buildReferenceNumber(pending.role);
  const user = new User({
    fullName: pending.fullName,
    email: pending.email,
    phone: pending.phone,
    phoneNormalized: pending.phoneNormalized,
    passwordHash: pending.passwordHash,
    role: pending.role,
    accountStatus: 'active',
    verificationStatus: 'pending',
    emailVerified: true,
    dateOfBirth: pending.dateOfBirth,
    address: {
      province: pending.province,
      district: pending.district,
      municipality: pending.municipality,
    },
    rescuerProfile:
      pending.role === 'rescuer'
        ? {
            organizationName: pending.organizationName,
            organizationType: pending.organizationType,
            designation: pending.designation,
            employeeId: pending.employeeId,
          }
        : undefined,
    applicationReferenceNumber: referenceNumber,
    termsAccepted: true,
    privacyAccepted: true,
    identityConsentAccepted: true,
    consentAcceptedAt: new Date(),
  });

  const createRecords = async (session?: mongoose.ClientSession) => {
    await user.save(session ? { session } : undefined);
    const application = await VerificationApplication.create(
      [
        {
          userId: user._id,
          applicationReferenceNumber: referenceNumber,
          applicantRole: pending.role,
          status: 'pending',
          personalSnapshot: {
            fullName: pending.fullName,
            email: pending.email,
            phone: pending.phone,
            dateOfBirth: pending.dateOfBirth,
            province: pending.province,
            district: pending.district,
            municipality: pending.municipality,
          },
          rescuerSnapshot:
            pending.role === 'rescuer'
              ? {
                  organizationName: pending.organizationName,
                  organizationType: pending.organizationType,
                  designation: pending.designation,
                  employeeId: pending.employeeId,
                }
              : undefined,
          documents: pending.documents,
          submissionCount: 1,
          submittedAt: new Date(),
          retentionPolicy: {
            retainUntil: getRetentionDate(),
            purpose:
              pending.role === 'rescuer'
                ? 'Rescuer credential & identity verification for SurakshaAI'
                : 'Citizen identity verification for SurakshaAI disaster network',
          },
        },
      ],
      session ? { session } : undefined
    );
    pending.status = 'completed';
    pending.completedAt = new Date();
    pending.otpHash = hashToken(crypto.randomBytes(16).toString('hex'));
    await pending.save(session ? { session } : undefined);
    return application[0];
  };

  let application;
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    application = await createRecords(session);
    await session.commitTransaction();
  } catch (err) {
    await session.abortTransaction().catch(() => undefined);
    const message = err instanceof Error ? err.message : String(err);
    if (/Transaction numbers are only allowed|replica set|IllegalOperation/i.test(message)) {
      application = await createRecords();
    } else {
      throw err;
    }
  } finally {
    await session.endSession();
  }

  const tokens = await issueTokenPair(user, {
    deviceInfo: req.get('user-agent'),
    ipAddress: req.ip,
  });

  await recordAuditLog({
    actorId: user._id,
    actorRole: pending.role,
    actorEmail: user.email,
    action: pending.role === 'rescuer' ? 'RESCUER_REGISTERED' : 'USER_REGISTERED',
    targetUserId: user._id,
    targetApplicationId: application._id,
    details: { applicationReferenceNumber: referenceNumber },
    req,
  });

  return { user, application, tokens, referenceNumber };
}

export async function registerUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await startPendingRegistration(req, res, 'user');
  } catch (err) {
    next(err);
  }
}

export async function registerRescuer(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await startPendingRegistration(req, res, 'rescuer');
  } catch (err) {
    next(err);
  }
}

export async function verifyRegistrationOtp(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, code } = req.body as { email: string; code: string };
    const pending = await PendingRegistration.findOne({
      email: email.trim().toLowerCase(),
      status: 'pending',
    }).select('+passwordHash +otpHash');

    if (!pending || pending.expiresAt.getTime() <= Date.now()) {
      if (pending) {
        await cleanupPendingFiles(pending.documents);
        pending.status = 'expired';
        await pending.save();
      }
      res.status(400).json({
        success: false,
        message: 'That code is incorrect or has expired. Start registration again if needed.',
      });
      return;
    }

    if (pending.otpExpiresAt.getTime() <= Date.now() || pending.otpAttempts >= MAX_OTP_ATTEMPTS) {
      res.status(400).json({
        success: false,
        message: 'That code is incorrect or has expired. Request a new code.',
      });
      return;
    }

    if (pending.otpHash !== hashToken(code)) {
      pending.otpAttempts += 1;
      await pending.save();
      res.status(400).json({
        success: false,
        message:
          pending.otpAttempts >= MAX_OTP_ATTEMPTS
            ? 'Too many incorrect attempts. Request a new code.'
            : 'That code is incorrect or has expired.',
      });
      return;
    }

    const existingUser = await User.findOne({ email: pending.email });
    if (existingUser) {
      res.status(409).json({
        success: false,
        message: 'An account with this email address already exists.',
      });
      return;
    }

    const created = await createAccountFromPending(pending, req);
    res.status(201).json({
      success: true,
      message:
        'Email verified. Your account was created and identity verification is pending administrator review.',
      data: {
        user: serializeUser(created.user),
        applicationReferenceNumber: created.referenceNumber,
        accessToken: created.tokens.accessToken,
        refreshToken: created.tokens.refreshToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function resendRegistrationOtp(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const email = String(req.body.email || '')
      .trim()
      .toLowerCase();
    const pending = await PendingRegistration.findOne({ email, status: 'pending' }).select(
      '+otpHash'
    );

    if (!pending || pending.expiresAt.getTime() <= Date.now()) {
      res.status(400).json({
        success: false,
        message: 'No active registration request was found for that email.',
      });
      return;
    }

    const waitMs = pending.lastSentAt.getTime() + EMAIL_OTP_RESEND_MS - Date.now();
    if (waitMs > 0) {
      res.status(429).json({
        success: false,
        message: `Please wait ${Math.ceil(waitMs / 1000)} seconds before requesting another code.`,
      });
      return;
    }

    const otp = generateNumericCode(6);
    const previous = {
      otpHash: pending.otpHash,
      otpExpiresAt: pending.otpExpiresAt,
      otpAttempts: pending.otpAttempts,
      resendCount: pending.resendCount,
      lastSentAt: pending.lastSentAt,
    };
    pending.otpHash = hashToken(otp);
    pending.otpExpiresAt = new Date(Date.now() + EMAIL_OTP_TTL_MS);
    pending.otpAttempts = 0;
    pending.resendCount += 1;
    pending.lastSentAt = new Date();
    await pending.save();
    try {
      await deliverCode(() => sendEmailVerificationOtp(email, otp));
    } catch (err) {
      pending.otpHash = previous.otpHash;
      pending.otpExpiresAt = previous.otpExpiresAt;
      pending.otpAttempts = previous.otpAttempts;
      pending.resendCount = previous.resendCount;
      pending.lastSentAt = previous.lastSentAt;
      await pending.save();
      throw err;
    }

    res.status(200).json({
      success: true,
      message: 'A new code was sent to your email. It expires in 10 minutes.',
      data: {
        email,
        expiresInSeconds: EMAIL_OTP_TTL_MS / 1000,
        resendAfterSeconds: EMAIL_OTP_RESEND_MS / 1000,
      },
    });
  } catch (err) {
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

    if (!user.emailVerified) {
      res.status(403).json({
        success: false,
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Verify your email before signing in.',
        data: { email: user.email },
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
    if (!user || user.accountStatus === 'suspended' || !user.emailVerified) {
      await revokeRefreshTokenFamily(existingToken.familyId);
      res.status(403).json({
        success: false,
        code: user && !user.emailVerified ? 'EMAIL_NOT_VERIFIED' : undefined,
        message: user && !user.emailVerified
          ? 'Verify your email before signing in.'
          : 'Account unavailable or suspended.',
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

export async function forgotPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email } = req.body as { email: string };
    const user = await User.findOne({ email });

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

        try {
          await deliverCode(() => sendPasswordResetOtp(user.email, code));
        } catch (mailError) {
          await PasswordResetToken.deleteMany({ userId: user._id, usedAt: { $exists: false } });
          throw mailError;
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

export async function verifyEmail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, code } = req.body as { email: string; code: string };
    const user = await User.findOne({ email }).select(
      '+emailVerificationTokenHash +emailVerificationExpiresAt +emailVerificationAttempts'
    );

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

    if (
      !user.emailVerificationTokenHash ||
      !user.emailVerificationExpiresAt ||
      user.emailVerificationExpiresAt.getTime() <= Date.now()
    ) {
      res.status(400).json({
        success: false,
        message: 'Verification code is invalid or expired. Request a new code.',
      });
      return;
    }

    if (user.emailVerificationTokenHash !== hashToken(code)) {
      const attempts = (user.emailVerificationAttempts || 0) + 1;
      const locked = attempts >= MAX_OTP_ATTEMPTS;
      if (locked) {
        user.emailVerificationTokenHash = undefined;
        user.emailVerificationExpiresAt = undefined;
        user.emailVerificationAttempts = undefined;
      } else {
        user.emailVerificationAttempts = attempts;
      }
      await user.save();
      res.status(400).json({
        success: false,
        message: locked
          ? 'Too many incorrect attempts. Request a new code.'
          : 'Verification code is invalid or expired.',
      });
      return;
    }

    user.emailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    user.emailVerificationAttempts = undefined;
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

export async function resendAccountVerification(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const email = String(req.body.email || '')
      .trim()
      .toLowerCase();
    const user = await User.findOne({ email }).select('+emailVerificationExpiresAt');
    const generic = {
      success: true,
      message:
        'If an unverified account exists for that email, a verification code has been sent.',
    };

    if (!user || user.emailVerified || user.accountStatus !== 'active') {
      res.status(200).json(generic);
      return;
    }

    const waitMs = user.emailVerificationExpiresAt
      ? user.emailVerificationExpiresAt.getTime() - EMAIL_OTP_TTL_MS + EMAIL_OTP_RESEND_MS - Date.now()
      : 0;
    if (waitMs > 0 && waitMs <= EMAIL_OTP_RESEND_MS) {
      res.status(429).json({
        success: false,
        message: `Please wait ${Math.ceil(waitMs / 1000)} seconds before requesting another code.`,
      });
      return;
    }

    const code = generateNumericCode(6);
    await deliverCode(() => sendEmailVerificationOtp(user.email, code));
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          emailVerificationTokenHash: hashToken(code),
          emailVerificationExpiresAt: new Date(Date.now() + EMAIL_OTP_TTL_MS),
          emailVerificationAttempts: 0,
        },
      }
    );

    res.status(200).json(generic);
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

    const current = await User.findById(user._id).select('+emailVerificationExpiresAt');
    const waitMs = current?.emailVerificationExpiresAt
      ? current.emailVerificationExpiresAt.getTime() -
        EMAIL_OTP_TTL_MS +
        EMAIL_OTP_RESEND_MS -
        Date.now()
      : 0;
    // Ignore codes issued under the older 24 hour lifetime.
    if (waitMs > 0 && waitMs <= EMAIL_OTP_RESEND_MS) {
      res.status(429).json({
        success: false,
        message: `Please wait ${Math.ceil(waitMs / 1000)} seconds before requesting another code.`,
      });
      return;
    }

    const code = generateNumericCode(6);
    await deliverCode(() => sendEmailVerificationOtp(user.email, code));
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          emailVerificationTokenHash: hashToken(code),
          emailVerificationExpiresAt: new Date(Date.now() + EMAIL_OTP_TTL_MS),
          emailVerificationAttempts: 0,
        },
      }
    );

    res.status(200).json({
      success: true,
      message: `A new code was sent to ${user.email}. It expires in 10 minutes.`,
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
