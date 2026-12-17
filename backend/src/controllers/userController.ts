import { NextFunction, Request, Response } from 'express';
import { IUser } from '../models/User';
import { recordAuditLog } from '../services/auditService';
import {
  deletePrivateDocument,
  readPrivateDocumentBuffer,
  storePrivateDocument,
} from '../services/storageService';
import { serializeUser } from '../services/userSerializer';

function normalizePhone(phone?: string): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return undefined;
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function updateMyProfile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = req.authUser!;
    const { fullName, phone, address, avatarDataUrl } = req.body as {
      fullName?: string;
      phone?: string;
      address?: IUser['address'];
      avatarDataUrl?: string;
    };

    if (fullName !== undefined) user.fullName = fullName.trim();
    if (phone !== undefined) {
      user.phone = phone.trim();
      user.phoneNormalized = normalizePhone(phone.trim());
    }
    if (address !== undefined) {
      user.address = address;
    }
    if (avatarDataUrl !== undefined) {
      if (avatarDataUrl.length > 120000) {
        res.status(400).json({
          success: false,
          message: 'That photo is too large to store on the account. Use the profile photo upload.',
        });
        return;
      }
      user.avatarDataUrl = avatarDataUrl === '' ? undefined : avatarDataUrl;
    }

    await user.save();

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: 'PROFILE_UPDATED',
      targetUserId: user._id,
      req,
    });

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      data: { user: serializeUser(user) },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateMySafetyStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = req.authUser!;
    const { safetyStatus, locationNote } = req.body as {
      safetyStatus: 'safe' | 'not_safe' | 'unknown';
      locationNote?: string;
    };

    user.safetyStatus = safetyStatus;
    user.safetyUpdatedAt = new Date();
    if (locationNote !== undefined) {
      user.safetyLocationNote = locationNote.trim() || undefined;
    }

    await user.save();

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: 'SAFETY_STATUS_UPDATED',
      targetUserId: user._id,
      details: { safetyStatus, locationNote: user.safetyLocationNote },
      req,
    });

    res.status(200).json({
      success: true,
      message:
        safetyStatus === 'safe'
          ? 'Marked as SAFE and synced for authorized rescuers.'
          : safetyStatus === 'not_safe'
            ? 'Marked as NOT SAFE and flagged for authorized rescuers.'
            : 'Safety status updated.',
      data: { user: serializeUser(user) },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateMyPreferences(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = req.authUser!;
    const updates = req.body as Partial<IUser['preferences']>;

    user.preferences = {
      disasterAlertsEnabled:
        updates.disasterAlertsEnabled ??
        user.preferences?.disasterAlertsEnabled ??
        true,
      sosUpdatesEnabled:
        updates.sosUpdatesEnabled ??
        user.preferences?.sosUpdatesEnabled ??
        true,
      rescuerMessagesEnabled:
        updates.rescuerMessagesEnabled ??
        user.preferences?.rescuerMessagesEnabled ??
        true,
      shareSafetyWithRescuers:
        updates.shareSafetyWithRescuers ??
        user.preferences?.shareSafetyWithRescuers ??
        true,
      shareLocationOnSos:
        updates.shareLocationOnSos ??
        user.preferences?.shareLocationOnSos ??
        true,
    };

    await user.save();

    res.status(200).json({
      success: true,
      message: 'Preferences updated.',
      data: { user: serializeUser(user) },
    });
  } catch (err) {
    next(err);
  }
}

function avatarContentType(storageKey: string): string {
  if (storageKey.endsWith('.png')) return 'image/png';
  if (storageKey.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export async function uploadMyAvatar(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = req.authUser!;
    const file = req.file;
    if (!file) {
      res.status(400).json({ success: false, message: 'Choose a photo first.' });
      return;
    }
    const stored = await storePrivateDocument(user._id.toString(), file);
    if (user.avatarStorageKey) {
      await deletePrivateDocument(user.avatarStorageKey);
    }
    user.avatarStorageKey = stored.storageKey;
    user.avatarDataUrl = undefined;
    await user.save();
    res.status(200).json({
      success: true,
      message: 'Profile photo saved.',
      data: { user: serializeUser(user) },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteMyAvatar(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = req.authUser!;
    if (user.avatarStorageKey) {
      await deletePrivateDocument(user.avatarStorageKey);
      user.avatarStorageKey = undefined;
    }
    user.avatarDataUrl = undefined;
    await user.save();
    res.status(200).json({
      success: true,
      message: 'Profile photo removed.',
      data: { user: serializeUser(user) },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyAvatar(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = req.authUser!;
    if (!user.avatarStorageKey) {
      res.status(404).json({ success: false, message: 'No profile photo is saved.' });
      return;
    }
    const buffer = await readPrivateDocumentBuffer(user.avatarStorageKey);
    res.setHeader('Content-Type', avatarContentType(user.avatarStorageKey));
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}
