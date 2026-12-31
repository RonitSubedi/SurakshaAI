import { MongoMemoryServer } from 'mongodb-memory-server';
import nodemailer from 'nodemailer';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app';
import { connectDatabase, disconnectDatabase } from '../src/config/database';
import { env } from '../src/config/env';
import { PendingRegistration } from '../src/models/PendingRegistration';
import { User } from '../src/models/User';

const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

const app = createApp();
const sendMail = vi.fn();
let mongoServer: MongoMemoryServer;

function register(role: 'user' | 'rescuer', email: string) {
  const req = request(app)
    .post(`/api/auth/register/${role}`)
    .field('fullName', 'Sita Gurung')
    .field('email', email)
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
    .attach('citizenshipFront', PNG, 'front.png')
    .attach('citizenshipBack', PNG, 'back.png');
  if (role === 'rescuer') {
    req
      .field('organizationName', 'Nepal Red Cross')
      .field('organizationType', 'NGO')
      .field('designation', 'Volunteer')
      .attach('employeeIdCard', PNG, 'id.png')
      .attach('professionalCertificate', PNG, 'cert.png');
  }
  return req;
}

function lastMail(): { to: string; code: string } {
  const mail = sendMail.mock.calls[sendMail.mock.calls.length - 1][0];
  return { to: mail.to, code: mail.text.match(/\d{6}/)[0] };
}

describe('Email delivery of verification and reset codes', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    env.smtpHost = 'smtp.test';
    env.smtpUser = 'sender@test.com';
    env.smtpPassword = 'secret';
    vi.spyOn(nodemailer, 'createTransport').mockReturnValue({ sendMail } as never);
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer?.stop();
  });

  beforeEach(async () => {
    sendMail.mockReset();
    sendMail.mockResolvedValue({});
    await Promise.all([User.deleteMany({}), PendingRegistration.deleteMany({})]);
  });

  it.each(['user', 'rescuer'] as const)('emails the %s registration code', async (role) => {
    const email = `${role}@example.com`;
    const res = await register(role, email);
    expect(res.status).toBe(202);
    expect(res.body.data.accessToken).toBeUndefined();
    expect(await User.findOne({ email })).toBeNull();

    const mail = lastMail();
    expect(mail.to).toBe(email);

    const tooSoon = await request(app)
      .post('/api/auth/resend-registration-otp')
      .send({ email });
    expect(tooSoon.status).toBe(429);

    const verified = await request(app)
      .post('/api/auth/verify-registration-otp')
      .send({ email, code: mail.code });
    expect(verified.status).toBe(201);
    expect(verified.body.data.user.emailVerified).toBe(true);
  });

  it('emails the password reset code', async () => {
    await User.create({
      fullName: 'Reset User',
      email: 'user@example.com',
      phone: '9841234500',
      passwordHash: 'hash',
      role: 'user',
      accountStatus: 'active',
      verificationStatus: 'approved',
      emailVerified: true,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsentAccepted: true,
    });
    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'user@example.com' });
    expect(res.status).toBe(200);
    expect(res.body.data).toBeUndefined();
    expect(lastMail().to).toBe('user@example.com');
  });

  it('reports delivery failures and allows a retry', async () => {
    sendMail.mockRejectedValue(new Error('down'));
    await User.create({
      fullName: 'Reset Rescuer',
      email: 'rescuer@example.com',
      phone: '9841234501',
      passwordHash: 'hash',
      role: 'rescuer',
      accountStatus: 'active',
      verificationStatus: 'approved',
      emailVerified: true,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsentAccepted: true,
    });
    const reset = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'rescuer@example.com' });
    expect(reset.status).toBe(502);

    const email = 'retry@example.com';
    const res = await register('user', email);
    expect(res.status).toBe(502);
    expect(await User.findOne({ email })).toBeNull();
    expect(await PendingRegistration.findOne({ email, status: 'pending' })).toBeNull();

    sendMail.mockResolvedValue({});
    const retry = await register('user', email);
    expect(retry.status).toBe(202);

    const { code } = lastMail();
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/auth/verify-registration-otp').send({ email, code: wrong });
    }
    const locked = await request(app)
      .post('/api/auth/verify-registration-otp')
      .send({ email, code });
    expect(locked.status).toBe(400);
    expect(await User.findOne({ email })).toBeNull();
  });
});
