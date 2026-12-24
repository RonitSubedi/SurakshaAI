import bcrypt from 'bcrypt';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { connectDatabase, disconnectDatabase } from '../src/config/database';
import { DisasterAlert } from '../src/models/DisasterAlert';
import { User } from '../src/models/User';

const app = createApp();
let mongoServer: MongoMemoryServer;

async function createAccount(options: {
  fullName: string;
  email: string;
  password: string;
  role: 'user' | 'rescuer' | 'admin';
  verificationStatus?: 'pending' | 'approved';
}) {
  const hash = await bcrypt.hash(options.password, 4);
  return User.create({
    fullName: options.fullName,
    email: options.email,
    phone: '9841000000',
    passwordHash: hash,
    role: options.role,
    accountStatus: 'active',
    verificationStatus: options.verificationStatus || 'approved',
    emailVerified: true,
    termsAccepted: true,
    privacyAccepted: true,
    identityConsentAccepted: true,
    safetyStatus: 'unknown',
    preferences: {
      disasterAlertsEnabled: true,
      sosUpdatesEnabled: true,
      rescuerMessagesEnabled: true,
      shareSafetyWithRescuers: true,
      shareLocationOnSos: true,
    },
    address: {
      province: 'Bagmati',
      district: 'Kathmandu',
      municipality: 'Kathmandu Metropolitan',
    },
  });
}

async function login(email: string, password: string): Promise<string> {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data.accessToken as string;
}

const sampleAlert = {
  title: 'Bagmati river flood warning',
  category: 'Flood',
  severity: 'High',
  status: 'Active',
  affectedLocation: 'Kathmandu Metropolitan, Bagmati',
  district: 'Kathmandu',
  latitude: 27.7172,
  longitude: 85.324,
  radiusKm: 8,
  description: 'Water levels are rising along the Bagmati riverbank.',
  safetyInstructions: ['Move to higher ground', 'Avoid riverbanks'],
  publicationStatus: 'published',
  verificationStatus: 'verified',
};

describe('SurakshaAI disaster alerts API', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), DisasterAlert.deleteMany({})]);
  });

  it('lets an approved user read published verified alerts and hides drafts', async () => {
    await createAccount({
      fullName: 'Alert Admin',
      email: 'alert.admin@example.com',
      password: 'AdminAlert#2026',
      role: 'admin',
    });
    await createAccount({
      fullName: 'Alert User',
      email: 'alert.user@example.com',
      password: 'UserAlert#2026',
      role: 'user',
    });
    await createAccount({
      fullName: 'Pending User',
      email: 'alert.pending@example.com',
      password: 'UserAlert#2026',
      role: 'user',
      verificationStatus: 'pending',
    });

    const adminToken = await login('alert.admin@example.com', 'AdminAlert#2026');
    const userToken = await login('alert.user@example.com', 'UserAlert#2026');
    const pendingToken = await login('alert.pending@example.com', 'UserAlert#2026');

    const unauthenticated = await request(app).get('/api/user/alerts');
    expect(unauthenticated.status).toBe(401);

    const pending = await request(app)
      .get('/api/user/alerts')
      .set('Authorization', `Bearer ${pendingToken}`);
    expect(pending.status).toBe(403);

    const created = await request(app)
      .post('/api/admin/alerts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(sampleAlert);
    expect(created.status).toBe(201);
    expect(created.body.data.alert.verificationStatus).toBe('verified');
    expect(created.body.data.alert.publicationStatus).toBe('published');

    const draft = await request(app)
      .post('/api/admin/alerts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ...sampleAlert,
        title: 'Unpublished landslide watch',
        category: 'Landslide',
        publicationStatus: 'draft',
        verificationStatus: 'pending',
      });
    expect(draft.status).toBe(201);

    const list = await request(app)
      .get('/api/user/alerts')
      .set('Authorization', `Bearer ${userToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.alerts).toHaveLength(1);
    expect(list.body.data.alerts[0].title).toBe(sampleAlert.title);
    expect(list.body.data.alerts[0].severity).toBe('High');
    expect(list.body.data.alerts[0].type).toBe('Flood');
    expect(list.body.data.alerts[0].affectedLocation).toBe(sampleAlert.affectedLocation);
    expect(list.body.data.alerts[0].issuedAt).toBeTruthy();
    expect(list.body.data.alerts[0].verificationStatus).toBe('verified');

    const detail = await request(app)
      .get(`/api/user/alerts/${created.body.data.alert.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.alert.safetyInstructions).toEqual(sampleAlert.safetyInstructions);

    const hidden = await request(app)
      .get(`/api/user/alerts/${draft.body.data.alert.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(hidden.status).toBe(404);

    const userCreate = await request(app)
      .post('/api/admin/alerts')
      .set('Authorization', `Bearer ${userToken}`)
      .send(sampleAlert);
    expect(userCreate.status).toBe(403);
  });
});
