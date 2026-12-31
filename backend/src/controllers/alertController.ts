import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import {
  AlertLifecycleStatus,
  AlertPublicationStatus,
  AlertSeverity,
  AlertVerificationStatus,
  DisasterAlert,
} from '../models/DisasterAlert';
import { DisasterCategory } from '../models/DisasterAlert';
import { isUserVisibleAlert, serializeAlert } from '../services/alertService';

interface AlertWriteBody {
  title?: string;
  category?: DisasterCategory;
  severity?: AlertSeverity;
  status?: AlertLifecycleStatus;
  affectedLocation?: string;
  district?: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  description?: string;
  safetyInstructions?: string[];
  publicationStatus?: AlertPublicationStatus;
  verificationStatus?: AlertVerificationStatus;
}

function applyPublicationState(
  alert: InstanceType<typeof DisasterAlert>,
  adminId: mongoose.Types.ObjectId,
  adminName: string
): void {
  if (alert.publicationStatus === 'published' && alert.verificationStatus === 'verified') {
    alert.publishedBy = adminId;
    alert.publishedAt = alert.publishedAt || new Date();
    alert.approvedBy = alert.approvedBy || adminName;
    return;
  }

  if (alert.publicationStatus !== 'published') {
    alert.publishedAt = undefined;
  }
}

export async function listPublishedAlerts(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const alerts = await DisasterAlert.find({
      publicationStatus: 'published',
      verificationStatus: 'verified',
    }).sort({ publishedAt: -1, createdAt: -1 });

    res.status(200).json({
      success: true,
      data: { alerts: alerts.map(serializeAlert) },
    });
  } catch (err) {
    next(err);
  }
}

export async function getPublishedAlert(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const alert = await DisasterAlert.findById(req.params.id);
    if (!alert || !isUserVisibleAlert(alert)) {
      res.status(404).json({
        success: false,
        message: 'Alert not found.',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: { alert: serializeAlert(alert) },
    });
  } catch (err) {
    next(err);
  }
}

export async function listAdminAlerts(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const alerts = await DisasterAlert.find().sort({ createdAt: -1 });
    res.status(200).json({
      success: true,
      data: { alerts: alerts.map(serializeAlert) },
    });
  } catch (err) {
    next(err);
  }
}

export async function createAdminAlert(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const admin = req.authUser!;
    const body = req.body as AlertWriteBody;
    const publicationStatus = body.publicationStatus || 'draft';
    const verificationStatus =
      body.verificationStatus || (publicationStatus === 'published' ? 'verified' : 'pending');

    const alert = await DisasterAlert.create({
      title: body.title,
      category: body.category,
      severity: body.severity,
      status: body.status || 'Active',
      affectedLocation: body.affectedLocation,
      district: body.district,
      latitude: body.latitude,
      longitude: body.longitude,
      radiusKm: body.radiusKm ?? 5,
      description: body.description,
      safetyInstructions: body.safetyInstructions || [],
      publicationStatus,
      verificationStatus,
      approvedBy: publicationStatus === 'published' ? admin.fullName : '',
    });

    applyPublicationState(alert, admin._id, admin.fullName);
    await alert.save();

    res.status(201).json({
      success: true,
      data: { alert: serializeAlert(alert) },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminAlert(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const admin = req.authUser!;
    const alert = await DisasterAlert.findById(req.params.id);
    if (!alert) {
      res.status(404).json({
        success: false,
        message: 'Alert not found.',
      });
      return;
    }

    const body = req.body as AlertWriteBody;
    if (body.title !== undefined) alert.title = body.title;
    if (body.category !== undefined) alert.category = body.category;
    if (body.severity !== undefined) alert.severity = body.severity;
    if (body.status !== undefined) alert.status = body.status;
    if (body.affectedLocation !== undefined) alert.affectedLocation = body.affectedLocation;
    if (body.district !== undefined) alert.district = body.district;
    if (body.latitude !== undefined) alert.latitude = body.latitude;
    if (body.longitude !== undefined) alert.longitude = body.longitude;
    if (body.radiusKm !== undefined) alert.radiusKm = body.radiusKm;
    if (body.description !== undefined) alert.description = body.description;
    if (body.safetyInstructions !== undefined) {
      alert.safetyInstructions = body.safetyInstructions;
    }
    if (body.publicationStatus !== undefined) alert.publicationStatus = body.publicationStatus;
    if (body.verificationStatus !== undefined) {
      alert.verificationStatus = body.verificationStatus;
    }

    applyPublicationState(alert, admin._id, admin.fullName);
    await alert.save();

    res.status(200).json({
      success: true,
      data: { alert: serializeAlert(alert) },
    });
  } catch (err) {
    next(err);
  }
}
