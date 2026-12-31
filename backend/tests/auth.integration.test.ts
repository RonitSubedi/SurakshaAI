import bcrypt from 'bcrypt';
import fs from 'fs/promises';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { connectDatabase, disconnectDatabase } from '../src/config/database';
import { AuditLog } from '../src/models/AuditLog';
import { PasswordResetToken } from '../src/models/PasswordResetToken';
import { PendingRegistration } from '../src/models/PendingRegistration';
import { RefreshToken } from '../src/models/RefreshToken';
import { User } from '../src/models/User';
import { VerificationApplication } from '../src/models/VerificationApplication';
import { getTestEmailOtp } from '../src/services/emailService';
import {
  placeSchema,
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
      PendingRegistration.deleteMany({}),
    ]);
  });

  async function completeRegistration(
    role: 'user' | 'rescuer',
    fields: Record<string, string>,
    files: Array<{ field: string; buffer: Buffer; filename: string; contentType: string }>
  ) {
    let req = request(app).post(`/api/auth/register/${role}`);
    for (const [key, value] of Object.entries(fields)) {
      req = req.field(key, value);
    }
    for (const file of files) {
      req = req.attach(file.field, file.buffer, {
        filename: file.filename,
        contentType: file.contentType,
      });
    }
    const started = await req;
    expect(started.status).toBe(202);
    expect(started.body.data.accessToken).toBeUndefined();
    expect(await User.findOne({ email: fields.email.toLowerCase() })).toBeNull();
    const code = getTestEmailOtp(fields.email);
    expect(code).toMatch(/^\d{6}$/);
    const verified = await request(app)
      .post('/api/auth/verify-registration-otp')
      .send({ email: fields.email, code });
    expect(verified.status).toBe(201);
    return verified;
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
    const res = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Sita Gurung')
      .field('email', 'sita@example.com')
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

    expect(res.status).toBe(202);
    expect(res.body.data.accessToken).toBeUndefined();
    expect(await User.countDocuments({ email: 'sita@example.com' })).toBe(0);

    const verified = await request(app)
      .post('/api/auth/verify-registration-otp')
      .send({ email: 'sita@example.com', code: getTestEmailOtp('sita@example.com') });
    expect(verified.status).toBe(201);
    expect(verified.body.data.user.role).toBe('user');
    expect(verified.body.data.user.verificationStatus).toBe('pending');
    expect(verified.body.data.user.accountStatus).toBe('active');
    expect(verified.body.data.user.emailVerified).toBe(true);
    expect(verified.body.data.applicationReferenceNumber).toMatch(/^SRK-USR-/);

    const token = verified.body.data.accessToken;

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

  it('accepts official municipality names that contain hyphens', () => {
    const valid = {
      fullName: 'Sita Sharma',
      email: 'sita@example.com',
      phone: '9841234567',
      dateOfBirth: '1998-04-12',
      province: 'Koshi',
      district: 'Sunsari',
      municipality: 'Dharan Sub-Metropolitan City',
      password: 'Password123',
      confirmPassword: 'Password123',
      termsAccepted: 'true',
      privacyAccepted: 'true',
      identityConsentAccepted: 'true',
      organizationName: 'Nepal Red Cross Society',
      organizationType: 'Non-Governmental Organization',
      designation: 'Rescue Specialist',
    };
    const municipalities = [
      'Dharan Sub-Metropolitan City',
      'Butwal Sub-Metropolitan City',
      'Hetauda Sub-Metropolitan City',
      'Kathmandu Metropolitan City',
      'Bhaktapur Municipality',
    ];

    for (const municipality of municipalities) {
      expect(placeSchema('Municipality').safeParse(municipality).success, municipality).toBe(true);
      expect(
        userRegistrationSchema.safeParse({ ...valid, municipality }).success,
        municipality
      ).toBe(true);
      expect(
        rescuerRegistrationSchema.safeParse({ ...valid, municipality }).success,
        municipality
      ).toBe(true);
      expect(
        updateProfileSchema.safeParse({
          address: {
            province: valid.province,
            district: valid.district,
            municipality,
          },
        }).success,
        municipality
      ).toBe(true);
    }

    const rejected = ['', '   ', 'a', 'Dharan@City', 'A'.repeat(121)];
    for (const municipality of rejected) {
      expect(placeSchema('Municipality').safeParse(municipality).success, municipality).toBe(false);
      expect(
        userRegistrationSchema.safeParse({ ...valid, municipality }).success,
        municipality
      ).toBe(false);
      expect(
        rescuerRegistrationSchema.safeParse({ ...valid, municipality }).success,
        municipality
      ).toBe(false);
      expect(
        updateProfileSchema.safeParse({
          address: {
            province: valid.province,
            district: valid.district,
            municipality,
          },
        }).success,
        municipality
      ).toBe(false);
    }
  });

  it('rejects numbers in the full name for user and rescuer registration', async () => {
    for (const role of ['user', 'rescuer']) {
      const res = await request(app)
        .post(`/api/auth/register/${role}`)
        .field('fullName', '12234 5')
        .field('email', 'digits@example.com')
        .field('phone', '9841234568')
        .field('dateOfBirth', '1999-05-14')
        .field('province', 'Gandaki')
        .field('district', 'Kaski')
        .field('municipality', 'Pokhara')
        .field('organizationName', 'Red Cross')
        .field('organizationType', 'NGO')
        .field('designation', 'Volunteer')
        .field('password', 'Password123')
        .field('confirmPassword', 'Password123')
        .field('termsAccepted', 'true')
        .field('privacyAccepted', 'true')
        .field('identityConsentAccepted', 'true');
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Full name can contain letters and spaces only.');
    }
  });

  it('rejects spoofed invalid magic-byte uploads', async () => {
    const fakeBuffer = Buffer.from('NOT_A_REAL_PNG_FILE_CONTENT_123456');
    const res = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Fake Doc')
      .field('email', 'fake@example.com')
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

    const rescuerReg = await request(app)
      .post('/api/auth/register/rescuer')
      .field('fullName', 'Bikram Thapa')
      .field('email', 'bikram@rescue.org.np')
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

    expect(rescuerReg.status).toBe(202);
    const rescuerVerified = await request(app)
      .post('/api/auth/verify-registration-otp')
      .send({
        email: 'bikram@rescue.org.np',
        code: getTestEmailOtp('bikram@rescue.org.np'),
      });
    expect(rescuerVerified.status).toBe(201);
    expect(rescuerVerified.body.data.user.role).toBe('rescuer');
    expect(rescuerVerified.body.data.user.verificationStatus).toBe('pending');
    const rescuerToken = rescuerVerified.body.data.accessToken;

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

    const userReg = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Asha Tamang')
      .field('email', 'asha@example.com')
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

    expect(userReg.status).toBe(202);
    const userVerified = await request(app)
      .post('/api/auth/verify-registration-otp')
      .send({ email: 'asha@example.com', code: getTestEmailOtp('asha@example.com') });
    expect(userVerified.status).toBe(201);
    expect(userVerified.body.data.user.emailVerified).toBe(true);
    const userToken = userVerified.body.data.accessToken;
    const refreshToken1 = userVerified.body.data.refreshToken;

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
    expect(forgotRes.body.data).toBeUndefined();
    const resetCode = getTestEmailOtp('asha@example.com');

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
    const userReg = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Ramesh Gurung')
      .field('email', 'ramesh@example.com')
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

    expect(userReg.status).toBe(202);
    const verifiedUser = await request(app)
      .post('/api/auth/verify-registration-otp')
      .send({ email: 'ramesh@example.com', code: getTestEmailOtp('ramesh@example.com') });
    expect(verifiedUser.status).toBe(201);
    const token = verifiedUser.body.data.accessToken;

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

  it('does not create an account before OTP verification and rejects a wrong code', async () => {
    const started = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Nabin Rai')
      .field('email', 'nabin@example.com')
      .field('phone', '9841556677')
      .field('dateOfBirth', '1996-03-11')
      .field('province', 'Bagmati')
      .field('district', 'Bhaktapur')
      .field('municipality', 'Bhaktapur')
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

    expect(started.status).toBe(202);
    expect(started.body.data.otp).toBeUndefined();
    expect(await PendingRegistration.countDocuments({ email: 'nabin@example.com', status: 'pending' })).toBe(1);
    expect(await User.countDocuments({ email: 'nabin@example.com' })).toBe(0);

    const wrong = await request(app)
      .post('/api/auth/verify-registration-otp')
      .send({ email: 'nabin@example.com', code: '000000' });
    expect(wrong.status).toBe(400);
    expect(await User.countDocuments({ email: 'nabin@example.com' })).toBe(0);

    const duplicate = await request(app)
      .post('/api/auth/register/user')
      .field('fullName', 'Nabin Rai')
      .field('email', 'NABIN@example.com')
      .field('phone', '9841556677')
      .field('dateOfBirth', '1996-03-11')
      .field('province', 'Bagmati')
      .field('district', 'Bhaktapur')
      .field('municipality', 'Bhaktapur')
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
    expect(duplicate.status).toBe(409);

    const verified = await completeRegistration(
      'user',
      {
        fullName: 'Should Fail',
        email: 'nabin@example.com',
        phone: '9841556677',
        dateOfBirth: '1996-03-11',
        province: 'Bagmati',
        district: 'Bhaktapur',
        municipality: 'Bhaktapur',
        password: 'Password123',
        confirmPassword: 'Password123',
        termsAccepted: 'true',
        privacyAccepted: 'true',
        identityConsentAccepted: 'true',
      },
      [
        {
          field: 'citizenshipFront',
          buffer: VALID_PNG_BUFFER,
          filename: 'front.png',
          contentType: 'image/png',
        },
        {
          field: 'citizenshipBack',
          buffer: VALID_PNG_BUFFER,
          filename: 'back.png',
          contentType: 'image/png',
        },
      ]
    ).catch(() => null);
    expect(verified).toBeNull();
  });

  it('allows only one simultaneous registration for the same email', async () => {
    const payload = () =>
      request(app)
        .post('/api/auth/register/user')
        .field('fullName', 'Same Person')
        .field('email', 'same@example.com')
        .field('phone', '9841667788')
        .field('dateOfBirth', '1995-07-07')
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

    const [first, second] = await Promise.all([payload(), payload()]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([202, 409]);
    expect(await PendingRegistration.countDocuments({ email: 'same@example.com', status: 'pending' })).toBe(1);
    expect(await User.countDocuments({ email: 'same@example.com' })).toBe(0);
  });

  it('blocks login until a legacy unverified account confirms email ownership', async () => {
    const hash = await bcrypt.hash('LegacyPass12', 4);
    await User.create({
      fullName: 'Legacy User',
      email: 'legacy@example.com',
      phone: '9841000099',
      passwordHash: hash,
      role: 'user',
      accountStatus: 'active',
      verificationStatus: 'approved',
      emailVerified: false,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsentAccepted: true,
    });

    const blocked = await request(app).post('/api/auth/login').send({
      email: 'legacy@example.com',
      password: 'LegacyPass12',
    });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('EMAIL_NOT_VERIFIED');

    const resent = await request(app)
      .post('/api/auth/resend-account-verification')
      .send({ email: 'legacy@example.com' });
    expect(resent.status).toBe(200);

    const verified = await request(app).post('/api/auth/verify-email').send({
      email: 'legacy@example.com',
      code: getTestEmailOtp('legacy@example.com'),
    });
    expect(verified.status).toBe(200);

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'legacy@example.com',
      password: 'LegacyPass12',
    });
    expect(loginRes.status).toBe(200);
  });

  it('lets an approved verified user load dashboard alerts after login', async () => {
    const hash = await bcrypt.hash('DashPass12', 4);
    await User.create({
      fullName: 'Dashboard User',
      email: 'dash@example.com',
      phone: '9841000088',
      passwordHash: hash,
      role: 'user',
      accountStatus: 'active',
      verificationStatus: 'approved',
      emailVerified: true,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsentAccepted: true,
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'dash@example.com',
      password: 'DashPass12',
    });
    expect(loginRes.status).toBe(200);

    const alerts = await request(app)
      .get('/api/user/alerts')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`);
    expect(alerts.status).toBe(200);
    expect(Array.isArray(alerts.body.data.alerts)).toBe(true);
  });
});
