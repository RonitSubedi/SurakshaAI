import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { env, validateRuntimeEnv } from '../config/env';
import { AuditLog } from '../models/AuditLog';
import { User } from '../models/User';

dotenv.config();

async function seedAdmin() {
  try {
    validateRuntimeEnv();

    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || '';
    const adminFullName = (
      process.env.ADMIN_FULL_NAME || 'SurakshaAI System Administrator'
    ).trim();
    const adminPhone = (process.env.ADMIN_PHONE || '').trim();
    const digits = adminPhone.replace(/\D/g, '');
    const adminPhoneNormalized =
      digits.length >= 10 ? digits.slice(-10) : digits || undefined;

    if (!adminEmail || !adminPassword) {
      throw new Error(
        'ADMIN_EMAIL and ADMIN_PASSWORD must be set in backend/.env before running seed:admin.'
      );
    }

    if (adminPassword.length < 8) {
      throw new Error('ADMIN_PASSWORD must be at least 8 characters long.');
    }

    await connectDatabase();

    const passwordHash = await bcrypt.hash(adminPassword, env.bcryptRounds);
    const existing = await User.findOne({ email: adminEmail });

    if (existing) {
      existing.fullName = adminFullName;
      existing.phone = adminPhone || existing.phone;
      existing.phoneNormalized = adminPhoneNormalized || existing.phoneNormalized;
      existing.passwordHash = passwordHash;
      existing.role = 'admin';
      existing.accountStatus = 'active';
      existing.verificationStatus = 'approved';
      existing.emailVerified = true;
      await existing.save();

      await AuditLog.create({
        actorId: existing._id,
        actorRole: 'system',
        actorEmail: existing.email,
        action: 'ADMIN_SEED_UPDATED',
        targetUserId: existing._id,
        details: { email: existing.email },
      });

      console.log(`Existing administrator account updated: ${existing.email}`);
    } else {
      const admin = await User.create({
        fullName: adminFullName,
        email: adminEmail,
        phone: adminPhone || undefined,
        phoneNormalized: adminPhoneNormalized,
        passwordHash,
        role: 'admin',
        accountStatus: 'active',
        verificationStatus: 'approved',
        emailVerified: true,
        termsAccepted: true,
        privacyAccepted: true,
        identityConsentAccepted: true,
        consentAcceptedAt: new Date(),
      });

      await AuditLog.create({
        actorId: admin._id,
        actorRole: 'system',
        actorEmail: admin.email,
        action: 'ADMIN_SEED_CREATED',
        targetUserId: admin._id,
        details: { email: admin.email },
      });

      console.log(`Initial administrator account created: ${admin.email}`);
    }
  } catch (err) {
    console.error('Admin seed failed:', (err as Error).message);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase().catch(() => undefined);
  }
}

seedAdmin();
