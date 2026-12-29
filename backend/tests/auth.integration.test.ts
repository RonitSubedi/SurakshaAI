import bcrypt from 'bcrypt';
import fs from 'fs/promises';
import { MongoMemoryServer } from 'mongodb-memory-server';
import nodemailer from 'nodemailer';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { connectDatabase, disconnectDatabase } from '../src/config/database';
import { AuditLog } from '../src/models/AuditLog';
import { EmailVerificationOtp } from '../src/models/EmailVerificationOtp';
import { PasswordResetToken } from '../src/models/PasswordResetToken';
import { RefreshToken } from '../src/models/RefreshToken';
import { User } from '../src/models/User';
import { VerificationApplication } from '../src/models/VerificationApplication';
import { getTestEmailOtp } from '../src/services/emailService';
import { hashToken } from '../src/services/tokenService';
import {
  rescuerRegistrationSchema,
  updateProfileSchema,
  userRegistrationSchema,
  verifyEmailSchema,
} from '../src/validators/authValidators';

const testStorageDir = env.privateStorageDir;

// Minimal valid 1x1 PNG buffer (magic bytes 89 50 4E 47 0D 0A 1A 0A)
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

// Minimal valid JPEG buffer (FF D8 FF E0 ...)
const VALID_JPEG_BUFFER = Buffer.from(
  'ffd8ffe000104a46494600010101004800480000ffd9',
  'hex'
);

const app = createApp();
let mongoServer: MongoMemoryServer;

describe('SurakshaAI Authentication, Authorization & Identity Verification API', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
    await fs.rm(testStorageDir, { recursive: true, force: true }).catch(() => undefined);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      VerificationApplication.deleteMany({}),
      AuditLog.deleteMany({}),
      RefreshToken.deleteMany({}),
      PasswordResetToken.deleteMany({}),
      EmailVerificationOtp.deleteMany({}),
    ]);
  });

  async function verifyRegistrationEmail(email: string): Promise<string> {
    const sendRes = await request(app)
      .post('/api/auth/send-email-otp')
      .send({ email });
    expect(sendRes.status).toBe(200);
    expect(sendRes.body.data?.code).toBeUndefined();
    expect(JSON.stringify(sendRes.body)).not.toContain(getTestEmailOtp(email) || '______');

    const stored = await EmailVerificationOtp.findOne({ email }).sort({ createdAt: -1 });
    const code = getTestEmailOtp(email);
    expect(code).toMatch(/^\d{6}$/);
    expect(stored?.tokenHash).toBe(hashToken(code!));
    expect(stored?.tokenHash).not.toBe(code);

    const verifyRes = await request(app)
      .post('/api/auth/verify-email-otp')
      .send({ email, code });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.emailVerificationToken).toBeTruthy();
    expect(verifyRes.body.data.code).toBeUndefined();
    return verifyRes.body.data.emailVerificationToken as string;
  }

  async function seedTestAdmin() {
    const hash = await bcrypt.hash('AdminStrong#2026', 4);
    return User.create({
      fullName: 'Test Admin',
      email: 'admin@surakshaai.org.np',
      phone: '+977-9800000000',
      passwordHash: hash,
      role: 'admin',
      accountStatus: 'active',
      verificationStatus: 'approved',
      emailVerified: true,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsentAccepted: true,
    });
  }

  it('allows public access to emergency reference info without authentication', async () => {
    const res = await request(app).get('/api/public/emergency-info');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.emergencyContacts.length).toBeGreaterThan(0);
  });

  it('registers a user with citizenship front & back, forces role=user & verificationStatus=pending, and enforces RBAC', async () => {
    const emailVerificationToken = await verifyRegistrationEmail('sita@example.com');
    const res = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Sita Gurung')
      .field('email', 'sita@example.com')
      .field('emailVerificationToken', emailVerificationToken)
      .field('phone', '9841234567')
      .field('dateOfBirth', '1999-05-14')
      .field('province', 'Bagmati')
      .field('district', 'Kathmandu')
      .field('municipality', 'Kathmandu Metropolitan')
      .field('password', 'Password123')
      .field('confirmPassword', 'Password123')
      .field('role', 'admin') // Attempt privilege escalation - must be ignored
      .field('verificationStatus', 'approved') // Must be ignored
      .field('termsAccepted', 'true')
      .field('privacyAccepted', 'true')
      .field('identityConsentAccepted', 'true')
      .attach('citizenshipFront', VALID_PNG_BUFFER, {
        filename: 'front.png',
        contentType: 'image/png',
      })
      .attach('citizenshipBack', VALID_JPEG_BUFFER, {
        filename: 'back.jpg',
        contentType: 'image/jpeg',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('user');
    expect(res.body.data.user.verificationStatus).toBe('pending');
    expect(res.body.data.user.accountStatus).toBe('active');
    expect(res.body.data.applicationReferenceNumber).toMatch(/^SRK-USR-/);
    expect(res.body.data.user.emailVerified).toBe(true);
    expect(res.body.data.devEmailVerificationCode).toBeUndefined();

    const token = res.body.data.accessToken;

    // Pending user cannot access verified user portal
    const verifiedPortalRes = await request(app)
      .get('/api/user/verified-profile')
      .set('Authorization', `Bearer ${token}`);
    expect(verifiedPortalRes.status).toBe(403);
    expect(verifiedPortalRes.body.code).toBe('VERIFICATION_REQUIRED');

    // Pending user cannot access admin endpoints
    const adminRes = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${token}`);
    expect(adminRes.status).toBe(403);

    // Pending user CAN check their verification status and own documents
    const statusRes = await request(app)
      .get('/api/verification/status')
      .set('Authorization', `Bearer ${token}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.application.documents).toHaveLength(2);
  });

  it('rejects spoofed invalid magic-byte uploads', async () => {
    const emailVerificationToken = await verifyRegistrationEmail('fake@example.com');
    const fakeBuffer = Buffer.from('NOT_A_REAL_PNG_FILE_CONTENT_123456');
    const res = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Fake Doc')
      .field('email', 'fake@example.com')
      .field('emailVerificationToken', emailVerificationToken)
      .field('phone', '9841234568')
      .field('dateOfBirth', '1999-05-14')
      .field('province', 'Gandaki')
      .field('district', 'Kaski')
      .field('municipality', 'Pokhara')
      .field('password', 'Password123')
      .field('confirmPassword', 'Password123')
      .field('termsAccepted', 'true')
      .field('privacyAccepted', 'true')
      .field('identityConsentAccepted', 'true')
      .attach('citizenshipFront', fakeBuffer, {
        filename: 'front.png',
        contentType: 'image/png',
      })
      .attach('citizenshipBack', VALID_PNG_BUFFER, {
        filename: 'back.png',
        contentType: 'image/png',
      });

    expect(res.status).toBe(500);
  });

  it('registers a rescuer, blocks rescuer portal until admin approval, logs admin review & unlocks access', async () => {
    await seedTestAdmin();

    const emailVerificationToken = await verifyRegistrationEmail('bikram@rescue.org.np');
    const rescuerReg = await request(app)
      .post('/api/auth/register/rescuer')
      .field('fullName', 'Bikram Thapa')
      .field('email', 'bikram@rescue.org.np')
      .field('emailVerificationToken', emailVerificationToken)
      .field('phone', '9851122334')
      .field('dateOfBirth', '1993-08-20')
      .field('province', 'Bagmati')
      .field('district', 'Lalitpur')
      .field('municipality', 'Lalitpur Metropolitan')
      .field('organizationName', 'Nepal Red Cross Society')
      .field('organizationType', 'Humanitarian NGO')
      .field('designation', 'Field Rescue Officer')
      .field('password', 'RescuePass99')
      .field('confirmPassword', 'RescuePass99')
      .field('termsAccepted', 'true')
      .field('privacyAccepted', 'true')
      .field('identityConsentAccepted', 'true')
      .attach('citizenshipFront', VALID_PNG_BUFFER, {
        filename: 'cit-front.png',
        contentType: 'image/png',
      })
      .attach('citizenshipBack', VALID_PNG_BUFFER, {
        filename: 'cit-back.png',
        contentType: 'image/png',
      })
      .attach('employeeIdCard', VALID_PNG_BUFFER, {
        filename: 'id-card.png',
        contentType: 'image/png',
      })
      .attach('professionalCertificate', VALID_PNG_BUFFER, {
        filename: 'cert.png',
        contentType: 'image/png',
      });

    expect(rescuerReg.status).toBe(201);
    expect(rescuerReg.body.data.user.role).toBe('rescuer');
    expect(rescuerReg.body.data.user.verificationStatus).toBe('pending');
    const rescuerToken = rescuerReg.body.data.accessToken;

    // Pending rescuer blocked from verified rescuer portal
    const blockedPortal = await request(app)
      .get('/api/rescuer/verified-portal')
      .set('Authorization', `Bearer ${rescuerToken}`);
    expect(blockedPortal.status).toBe(403);

    // Admin signs in via common login endpoint
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@surakshaai.org.np',
      password: 'AdminStrong#2026',
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.data.user.role).toBe('admin');
    const adminToken = adminLogin.body.data.accessToken;

    // Admin fetches stats & pending applications
    const statsRes = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.stats.totalRescuers).toBe(1);
    expect(statsRes.body.data.stats.pendingRescuers).toBe(1);

    const appsRes = await request(app)
      .get('/api/admin/applications?status=pending&role=rescuer')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(appsRes.status).toBe(200);
    expect(appsRes.body.data.applications).toHaveLength(1);
    const appId = appsRes.body.data.applications[0].id;
    const docId = appsRes.body.data.applications[0].documents[0].id;

    // Admin securely views private document
    const docView = await request(app)
      .get(`/api/admin/documents/${appId}/${docId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(docView.status).toBe(200);
    expect(docView.headers['cache-control']).toContain('no-store');

    // Admin approves rescuer
    const approveRes = await request(app)
      .patch(`/api/admin/applications/${appId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.user.verificationStatus).toBe('approved');

    // Now rescuer can access verified rescuer portal
    const unlockedPortal = await request(app)
      .get('/api/rescuer/verified-portal')
      .set('Authorization', `Bearer ${rescuerToken}`);
    expect(unlockedPortal.status).toBe(200);

    // Audit log captured document view and approval
    const logsRes = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logsRes.status).toBe(200);
    const actions = logsRes.body.data.auditLogs.map((l: { action: string }) => l.action);
    expect(actions).toContain('DOCUMENT_VIEWED_BY_ADMIN');
    expect(actions).toContain('APPLICATION_APPROVED');
  });

  it('supports rejection with required reason, document resubmission, refresh token rotation, logout, and password reset', async () => {
    await seedTestAdmin();

    const emailVerificationToken = await verifyRegistrationEmail('asha@example.com');
    const userReg = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Asha Tamang')
      .field('email', 'asha@example.com')
      .field('emailVerificationToken', emailVerificationToken)
      .field('phone', '9812345678')
      .field('dateOfBirth', '2000-01-12')
      .field('province', 'Koshi')
      .field('district', 'Morang')
      .field('municipality', 'Biratnagar')
      .field('password', 'Pass12345')
      .field('confirmPassword', 'Pass12345')
      .field('termsAccepted', 'true')
      .field('privacyAccepted', 'true')
      .field('identityConsentAccepted', 'true')
      .attach('citizenshipFront', VALID_PNG_BUFFER, {
        filename: 'front.png',
        contentType: 'image/png',
      })
      .attach('citizenshipBack', VALID_PNG_BUFFER, {
        filename: 'back.png',
        contentType: 'image/png',
      });

    const userToken = userReg.body.data.accessToken;
    const refreshToken1 = userReg.body.data.refreshToken;
    expect(userReg.body.data.user.emailVerified).toBe(true);
    expect(userReg.body.data.devEmailVerificationCode).toBeUndefined();

    // Admin login
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@surakshaai.org.np',
      password: 'AdminStrong#2026',
    });
    const adminToken = adminLogin.body.data.accessToken;

    const appsRes = await request(app)
      .get('/api/admin/applications')
      .set('Authorization', `Bearer ${adminToken}`);
    const appId = appsRes.body.data.applications[0].id;

    // Reject without reason fails
    const badReject = await request(app)
      .patch(`/api/admin/applications/${appId}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: '' });
    expect(badReject.status).toBe(400);

    // Reject with reason succeeds
    const rejectRes = await request(app)
      .patch(`/api/admin/applications/${appId}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Citizenship back photograph is blurry and unreadable.' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.user.verificationStatus).toBe('rejected');

    // User resubmits clearer documents
    const resubRes = await request(app)
      .post('/api/verification/resubmit')
      .set('Authorization', `Bearer ${userToken}`)
      .attach('citizenshipBack', VALID_JPEG_BUFFER, {
        filename: 'clear-back.jpg',
        contentType: 'image/jpeg',
      });
    expect(resubRes.status).toBe(200);
    expect(resubRes.body.data.user.verificationStatus).toBe('pending');
    expect(resubRes.body.data.application.submissionCount).toBe(2);

    // Refresh token rotation
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: refreshToken1 });
    expect(refreshRes.status).toBe(200);
    const refreshToken2 = refreshRes.body.data.refreshToken;
    expect(refreshToken2).not.toBe(refreshToken1);

    // Replaying old refreshToken1 triggers reuse detection and invalidates family
    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: refreshToken1 });
    expect(replayRes.status).toBe(401);

    const revokedFamilyRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: refreshToken2 });
    expect(revokedFamilyRes.status).toBe(401);

    // Forgot & reset password
    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'asha@example.com' });
    expect(forgotRes.status).toBe(200);
    const resetCode = forgotRes.body.data.devResetCode;

    const verifyRes = await request(app).post('/api/auth/verify-reset-otp').send({
      email: 'asha@example.com',
      code: resetCode,
    });
    expect(verifyRes.status).toBe(200);
    const resetToken = verifyRes.body.data.resetToken;

    const reusedOtp = await request(app).post('/api/auth/verify-reset-otp').send({
      email: 'asha@example.com',
      code: resetCode,
    });
    expect(reusedOtp.status).toBe(400);

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      email: 'asha@example.com',
      resetToken,
      newPassword: 'NewStrongPass99',
      confirmPassword: 'NewStrongPass99',
    });
    expect(resetRes.status).toBe(200);

    // Login with new password works (both by email and by phone number)
    const newLogin = await request(app).post('/api/auth/login').send({
      email: 'asha@example.com',
      password: 'NewStrongPass99',
    });
    expect(newLogin.status).toBe(200);

    const phoneLogin = await request(app).post('/api/auth/login').send({
      email: '9812345678',
      password: 'NewStrongPass99',
    });
    expect(phoneLogin.status).toBe(200);
    expect(phoneLogin.body.data.user.email).toBe('asha@example.com');

    // Logout works
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${newLogin.body.data.accessToken}`)
      .send({ refreshToken: newLogin.body.data.refreshToken });
    expect(logoutRes.status).toBe(200);
  });

  it('allows authenticated user to update profile, safety status, preferences, and change password', async () => {
    const emailVerificationToken = await verifyRegistrationEmail('ramesh@example.com');
    const userReg = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Ramesh Gurung')
      .field('email', 'ramesh@example.com')
      .field('emailVerificationToken', emailVerificationToken)
      .field('phone', '9841223344')
      .field('dateOfBirth', '1997-04-15')
      .field('province', 'Gandaki Province')
      .field('district', 'Kaski')
      .field('municipality', 'Pokhara Metropolitan City')
      .field('password', 'RameshPass12')
      .field('confirmPassword', 'RameshPass12')
      .field('termsAccepted', 'true')
      .field('privacyAccepted', 'true')
      .field('identityConsentAccepted', 'true')
      .attach('citizenshipFront', VALID_PNG_BUFFER, {
        filename: 'front.png',
        contentType: 'image/png',
      })
      .attach('citizenshipBack', VALID_PNG_BUFFER, {
        filename: 'back.png',
        contentType: 'image/png',
      });

    expect(userReg.status).toBe(201);
    const token = userReg.body.data.accessToken;

    // Update profile (including avatar)
    const profileRes = await request(app)
      .patch('/api/user/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Ramesh Bahadur Gurung',
        phone: '9841223399',
        address: {
          province: 'Bagmati Province',
          district: 'Lalitpur',
          municipality: 'Lalitpur Metropolitan City',
        },
        avatarDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.user.fullName).toBe('Ramesh Bahadur Gurung');
    expect(profileRes.body.data.user.phone).toBe('9841223399');
    expect(profileRes.body.data.user.address.district).toBe('Lalitpur');
    expect(profileRes.body.data.user.address.province).toBe('Bagmati Province');
    expect(profileRes.body.data.user.address.municipality).toBe('Lalitpur Metropolitan City');

    // Update safety status (I AM NOT SAFE -> I AM SAFE)
    const notSafeRes = await request(app)
      .patch('/api/user/safety-status')
      .set('Authorization', `Bearer ${token}`)
      .send({
        safetyStatus: 'not_safe',
        locationNote: 'Near Patan Durbar Square',
      });
    expect(notSafeRes.status).toBe(200);
    expect(notSafeRes.body.data.user.safetyStatus).toBe('not_safe');
    expect(notSafeRes.body.data.user.safetyLocationNote).toBe('Near Patan Durbar Square');

    const safeRes = await request(app)
      .patch('/api/user/safety-status')
      .set('Authorization', `Bearer ${token}`)
      .send({ safetyStatus: 'safe' });
    expect(safeRes.status).toBe(200);
    expect(safeRes.body.data.user.safetyStatus).toBe('safe');

    // Update notification & privacy preferences
    const prefsRes = await request(app)
      .patch('/api/user/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({
        disasterAlertsEnabled: true,
        sosUpdatesEnabled: false,
        rescuerMessagesEnabled: true,
        shareSafetyWithRescuers: false,
        shareLocationOnSos: true,
      });
    expect(prefsRes.status).toBe(200);
    expect(prefsRes.body.data.user.preferences.sosUpdatesEnabled).toBe(false);
    expect(prefsRes.body.data.user.preferences.shareSafetyWithRescuers).toBe(false);

    // Change password
    const wrongOldPass = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: 'WrongPassword1',
        newPassword: 'UpdatedPass99',
        confirmPassword: 'UpdatedPass99',
      });
    expect(wrongOldPass.status).toBe(400);

    const changePassRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: 'RameshPass12',
        newPassword: 'UpdatedPass99',
        confirmPassword: 'UpdatedPass99',
      });
    expect(changePassRes.status).toBe(200);

    // Sign in with new password
    const loginNewRes = await request(app).post('/api/auth/login').send({
      email: 'ramesh@example.com',
      password: 'UpdatedPass99',
    });
    expect(loginNewRes.status).toBe(200);
  });

  it('rejects invalid registration names, phones, emails, and future dates of birth', async () => {
    const emailVerificationToken = await verifyRegistrationEmail('valid.person@example.com');

    const badName = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Sita 123')
      .field('email', 'valid.person@example.com')
      .field('emailVerificationToken', emailVerificationToken)
      .field('phone', '9841234567')
      .field('dateOfBirth', '1999-05-14')
      .field('province', 'Bagmati')
      .field('district', 'Kathmandu')
      .field('municipality', 'Kathmandu Metropolitan')
      .field('password', 'Password123')
      .field('confirmPassword', 'Password123')
      .field('termsAccepted', 'true')
      .field('privacyAccepted', 'true')
      .field('identityConsentAccepted', 'true')
      .attach('citizenshipFront', VALID_PNG_BUFFER, {
        filename: 'front.png',
        contentType: 'image/png',
      })
      .attach('citizenshipBack', VALID_PNG_BUFFER, {
        filename: 'back.png',
        contentType: 'image/png',
      });
    expect(badName.status).toBe(400);

    const badPhone = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Sita Gurung')
      .field('email', 'valid.person@example.com')
      .field('emailVerificationToken', emailVerificationToken)
      .field('phone', '98ABC4567')
      .field('dateOfBirth', '1999-05-14')
      .field('province', 'Bagmati')
      .field('district', 'Kathmandu')
      .field('municipality', 'Kathmandu Metropolitan')
      .field('password', 'Password123')
      .field('confirmPassword', 'Password123')
      .field('termsAccepted', 'true')
      .field('privacyAccepted', 'true')
      .field('identityConsentAccepted', 'true')
      .attach('citizenshipFront', VALID_PNG_BUFFER, {
        filename: 'front.png',
        contentType: 'image/png',
      })
      .attach('citizenshipBack', VALID_PNG_BUFFER, {
        filename: 'back.png',
        contentType: 'image/png',
      });
    expect(badPhone.status).toBe(400);

    const badEmail = await request(app)
      .post('/api/auth/send-email-otp')
      .send({ email: 'not-an-email' });
    expect(badEmail.status).toBe(400);

    const futureDob = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Sita Gurung')
      .field('email', 'valid.person@example.com')
      .field('emailVerificationToken', emailVerificationToken)
      .field('phone', '9841234567')
      .field('dateOfBirth', '2099-01-01')
      .field('province', 'Bagmati')
      .field('district', 'Kathmandu')
      .field('municipality', 'Kathmandu Metropolitan')
      .field('password', 'Password123')
      .field('confirmPassword', 'Password123')
      .field('termsAccepted', 'true')
      .field('privacyAccepted', 'true')
      .field('identityConsentAccepted', 'true')
      .attach('citizenshipFront', VALID_PNG_BUFFER, {
        filename: 'front.png',
        contentType: 'image/png',
      })
      .attach('citizenshipBack', VALID_PNG_BUFFER, {
        filename: 'back.png',
        contentType: 'image/png',
      });
    expect(futureDob.status).toBe(400);
  });

  it('rejects invalid values in every registration and profile field', () => {
    const valid = {
      fullName: 'Sita Sharma',
      email: 'sita@example.com',
      phone: '9841234567',
      dateOfBirth: '1998-04-12',
      province: 'Sudurpashchim Province',
      district: 'Doti',
      municipality: 'K.I. Singh Rural Municipality',
      password: 'Password123',
      confirmPassword: 'Password123',
      emailVerificationToken: 'x'.repeat(32),
      termsAccepted: 'true',
      privacyAccepted: 'true',
      identityConsentAccepted: 'true',
      organizationName: "Nepal Red Cross Society (NRCS) & Co.",
      organizationType: 'Government Disaster Agency (NDRRMA / Local)',
      designation: 'Fire & Rescue Specialist',
    };
    expect(userRegistrationSchema.safeParse(valid).success).toBe(true);
    expect(rescuerRegistrationSchema.safeParse(valid).success).toBe(true);

    const common: Record<string, string>[] = [
      { fullName: 'Sita 2' },
      { email: 'sita..x@example.com' },
      { phone: '98abc34567' },
      { phone: '1234567890' },
      { phone: '98412345' },
      { dateOfBirth: '1998-02-30' },
      { dateOfBirth: '2999-01-01' },
      { dateOfBirth: '1800-01-01' },
      { province: '12345' },
      { district: '@@' },
      { municipality: 'a' },
      { password: 'abcdefgh', confirmPassword: 'abcdefgh' },
      { confirmPassword: 'Different123' },
      { termsAccepted: 'false' },
      { privacyAccepted: 'false' },
      { identityConsentAccepted: 'false' },
    ];
    const rescuerOnly: Record<string, string>[] = [
      { organizationName: '12345' },
      { organizationName: '<script>' },
      { organizationType: '!!' },
      { designation: '999' },
      { employeeId: 'bad id!' },
    ];
    for (const change of common) {
      const result = userRegistrationSchema.safeParse({ ...valid, ...change });
      expect(result.success, JSON.stringify(change)).toBe(false);
    }
    for (const change of [...common, ...rescuerOnly]) {
      const result = rescuerRegistrationSchema.safeParse({ ...valid, ...change });
      expect(result.success, JSON.stringify(change)).toBe(false);
    }
    expect(updateProfileSchema.safeParse({ phone: 'abc1234567' }).success).toBe(false);
    expect(
      verifyEmailSchema.safeParse({ email: valid.email, code: 'abcdef' }).success
    ).toBe(false);
  });

  it('emails password reset codes and reports delivery failures', async () => {
    const admin = await seedTestAdmin();
    const sendMail = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue({});
    const transport = vi
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail } as never);
    env.smtpHost = 'smtp.test';
    env.smtpUser = 'sender@test.com';
    env.smtpPassword = 'secret';
    try {
      const failed = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: admin.email });
      expect(failed.status).toBe(502);
      expect(await PasswordResetToken.countDocuments({ userId: admin._id })).toBe(0);

      const sent = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: admin.email });
      expect(sent.status).toBe(200);
      expect(sent.body.data).toBeUndefined();
      const mail = sendMail.mock.calls[1][0];
      expect(mail.to).toBe(admin.email);
      const verified = await request(app)
        .post('/api/auth/verify-reset-otp')
        .send({ email: admin.email, code: mail.text.match(/\d{6}/)[0] });
      expect(verified.status).toBe(200);
    } finally {
      env.smtpHost = '';
      env.smtpUser = '';
      env.smtpPassword = '';
      transport.mockRestore();
    }
  });

  it('rejects incorrect and expired registration OTPs and never returns the code', async () => {
    const sendRes = await request(app)
      .post('/api/auth/send-email-otp')
      .send({ email: 'otp.user@example.com' });
    expect(sendRes.status).toBe(200);
    expect(sendRes.body.data?.code).toBeUndefined();
    expect(sendRes.body.data?.devEmailVerificationCode).toBeUndefined();

    const wrong = await request(app)
      .post('/api/auth/verify-email-otp')
      .send({ email: 'otp.user@example.com', code: '000000' });
    expect(wrong.status).toBe(400);

    await EmailVerificationOtp.updateMany(
      { email: 'otp.user@example.com' },
      { expiresAt: new Date(Date.now() - 1000) }
    );
    const expired = await request(app)
      .post('/api/auth/verify-email-otp')
      .send({
        email: 'otp.user@example.com',
        code: getTestEmailOtp('otp.user@example.com'),
      });
    expect(expired.status).toBe(400);

    const cooldown = await request(app)
      .post('/api/auth/send-email-otp')
      .send({ email: 'otp.user@example.com' });
    expect([200, 429]).toContain(cooldown.status);
  });

  it('blocks registration and admin review until email OTP succeeds', async () => {
    await seedTestAdmin();

    const unverifiedRegister = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Nabin Karki')
      .field('email', 'nabin@example.com')
      .field('phone', '9841555666')
      .field('dateOfBirth', '1998-03-03')
      .field('province', 'Bagmati')
      .field('district', 'Kathmandu')
      .field('municipality', 'Kathmandu Metropolitan')
      .field('password', 'Password123')
      .field('confirmPassword', 'Password123')
      .field('termsAccepted', 'true')
      .field('privacyAccepted', 'true')
      .field('identityConsentAccepted', 'true')
      .attach('citizenshipFront', VALID_PNG_BUFFER, {
        filename: 'front.png',
        contentType: 'image/png',
      })
      .attach('citizenshipBack', VALID_PNG_BUFFER, {
        filename: 'back.png',
        contentType: 'image/png',
      });
    expect(unverifiedRegister.status).toBe(400);
    expect(await User.countDocuments({ email: 'nabin@example.com' })).toBe(0);
    expect(await VerificationApplication.countDocuments({})).toBe(0);

    const hiddenUser = await User.create({
      fullName: 'Hidden Applicant',
      email: 'hidden@example.com',
      phone: '9841777888',
      passwordHash: await bcrypt.hash('Password123', 4),
      role: 'user',
      accountStatus: 'active',
      verificationStatus: 'pending',
      emailVerified: false,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsentAccepted: true,
    });
    const hiddenApp = await VerificationApplication.create({
      userId: hiddenUser._id,
      applicationReferenceNumber: 'SRK-USR-2026-HIDDEN',
      applicantRole: 'user',
      status: 'pending',
      personalSnapshot: {
        fullName: hiddenUser.fullName,
        email: hiddenUser.email,
        phone: hiddenUser.phone,
        dateOfBirth: '1998-03-03',
        province: 'Bagmati',
        district: 'Kathmandu',
        municipality: 'Kathmandu Metropolitan',
      },
      documents: [],
      submissionCount: 1,
      submittedAt: new Date(),
      retentionPolicy: {
        retainUntil: new Date(Date.now() + 86400000),
        purpose: 'Identity verification and regulatory compliance',
      },
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@surakshaai.org.np',
      password: 'AdminStrong#2026',
    });
    const adminToken = adminLogin.body.data.accessToken;

    const hiddenList = await request(app)
      .get('/api/admin/applications')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(hiddenList.status).toBe(200);
    expect(hiddenList.body.data.applications).toHaveLength(0);

    const hiddenDetail = await request(app)
      .get(`/api/admin/applications/${hiddenApp._id.toString()}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(hiddenDetail.status).toBe(404);

    const emailVerificationToken = await verifyRegistrationEmail('visible@example.com');
    const visibleRegister = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Visible Applicant')
      .field('email', 'visible@example.com')
      .field('emailVerificationToken', emailVerificationToken)
      .field('phone', '9841999000')
      .field('dateOfBirth', '1996-07-07')
      .field('province', 'Bagmati')
      .field('district', 'Kathmandu')
      .field('municipality', 'Kathmandu Metropolitan')
      .field('password', 'Password123')
      .field('confirmPassword', 'Password123')
      .field('termsAccepted', 'true')
      .field('privacyAccepted', 'true')
      .field('identityConsentAccepted', 'true')
      .attach('citizenshipFront', VALID_PNG_BUFFER, {
        filename: 'front.png',
        contentType: 'image/png',
      })
      .attach('citizenshipBack', VALID_PNG_BUFFER, {
        filename: 'back.png',
        contentType: 'image/png',
      });
    expect(visibleRegister.status).toBe(201);

    const visibleList = await request(app)
      .get('/api/admin/applications')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(visibleList.status).toBe(200);
    expect(visibleList.body.data.applications).toHaveLength(1);
    expect(visibleList.body.data.applications[0].personalSnapshot.email).toBe(
      'visible@example.com'
    );
  });
});
