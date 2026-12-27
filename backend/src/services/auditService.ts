import { Request } from 'express';
import mongoose from 'mongoose';
import { AuditLog } from '../models/AuditLog';

export interface AuditEntryInput {
  actorId?: mongoose.Types.ObjectId | string;
  actorRole: 'user' | 'rescuer' | 'admin' | 'guest' | 'system';
  actorEmail?: string;
  action: string;
  targetUserId?: mongoose.Types.ObjectId | string;
  targetApplicationId?: mongoose.Types.ObjectId | string;
  details?: Record<string, unknown>;
  req?: Request;
}

export async function recordAuditLog(entry: AuditEntryInput): Promise<void> {
  try {
    await AuditLog.create({
      actorId: entry.actorId,
      actorRole: entry.actorRole,
      actorEmail: entry.actorEmail,
      action: entry.action,
      targetUserId: entry.targetUserId,
      targetApplicationId: entry.targetApplicationId,
      details: entry.details,
      ipAddress: entry.req?.ip || entry.req?.socket?.remoteAddress,
      userAgent: entry.req?.get('user-agent')?.slice(0, 250),
    });
  } catch (err) {
    // Audit logging should never crash a primary operation, but should warn in server logs
    console.warn('Audit log write failed:', (err as Error).message);
  }
}
