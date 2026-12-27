import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { AuditLog } from '../models/AuditLog';
import { User, VerificationStatus } from '../models/User';
import { VerificationApplication } from '../models/VerificationApplication';
import { recordAuditLog } from '../services/auditService';
import { readPrivateDocumentBuffer } from '../services/storageService';
import { revokeAllUserRefreshTokens } from '../services/tokenService';
import { serializeUser } from '../services/userSerializer';

function getParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? val[0] ?? '' : val ?? '';
}

async function getEmailVerifiedApplicantIds(): Promise<mongoose.Types.ObjectId[]> {
  return User.find({
    emailVerified: true,
    role: { $in: ['user', 'rescuer'] },
  }).distinct('_id');
}

async function findEmailVerifiedApplicant(userId: mongoose.Types.ObjectId) {
  return User.findOne({ _id: userId, emailVerified: true });
}

function serializeApplicationForAdmin(
  app: InstanceType<typeof VerificationApplication>,
  userAccountStatus?: string
) {
  return {
    id: app._id.toString(),
    userId: app.userId.toString(),
    applicationReferenceNumber: app.applicationReferenceNumber,
    applicantRole: app.applicantRole,
    status: app.status,
    accountStatus: userAccountStatus || 'active',
    personalSnapshot: app.personalSnapshot,
    rescuerSnapshot: app.rescuerSnapshot,
    documents: app.documents.map((doc) => ({
      id: doc._id.toString(),
      documentType: doc.documentType,
      originalFileName: doc.originalFileName,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      uploadedAt: doc.uploadedAt,
    })),
    submissionCount: app.submissionCount,
    submittedAt: app.submittedAt,
    resubmittedAt: app.resubmittedAt,
    reviewedAt: app.reviewedAt,
    decisionReason: app.decisionReason,
    retentionPolicy: app.retentionPolicy,
  };
}

async function applyVerificationDecision(
  req: Request,
  res: Response,
  next: NextFunction,
  targetStatus: Extract<
    VerificationStatus,
    'approved' | 'rejected' | 'resubmission_required'
  >,
  reason?: string
): Promise<void> {
  try {
    const admin = req.authUser!;
    const id = getParam(req.params.id);

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: 'Invalid application identifier.',
      });
      return;
    }

    const application = await VerificationApplication.findById(id);
    if (!application) {
      res.status(404).json({
        success: false,
        message: 'Verification application not found.',
      });
      return;
    }

    const applicant = await findEmailVerifiedApplicant(application.userId);
    if (!applicant) {
      res.status(404).json({
        success: false,
        message: 'Verification application not found.',
      });
      return;
    }

    const previousStatus = application.status;
    const now = new Date();

    application.status = targetStatus;
    application.reviewedBy = admin._id;
    application.reviewedAt = now;
    application.decisionReason =
      targetStatus === 'approved' ? undefined : reason?.trim();

    applicant.verificationStatus = targetStatus;
    applicant.reviewedBy = admin._id;
    applicant.reviewedAt = now;

    if (targetStatus === 'approved') {
      applicant.rejectionReason = undefined;
      applicant.resubmissionNote = undefined;
    } else if (targetStatus === 'rejected') {
      applicant.rejectionReason = reason?.trim();
      applicant.resubmissionNote = undefined;
    } else {
      applicant.resubmissionNote = reason?.trim();
      applicant.rejectionReason = undefined;
    }

    await application.save();
    await applicant.save();

    const actionName =
      targetStatus === 'approved'
        ? 'APPLICATION_APPROVED'
        : targetStatus === 'rejected'
          ? 'APPLICATION_REJECTED'
          : 'APPLICATION_RESUBMISSION_REQUESTED';

    await recordAuditLog({
      actorId: admin._id,
      actorRole: 'admin',
      actorEmail: admin.email,
      action: actionName,
      targetUserId: applicant._id,
      targetApplicationId: application._id,
      details: {
        applicantRole: applicant.role,
        previousStatus,
        newStatus: targetStatus,
        reason: reason?.trim(),
        applicationReferenceNumber: application.applicationReferenceNumber,
      },
      req,
    });

    res.status(200).json({
      success: true,
      message:
        targetStatus === 'approved'
          ? 'Application approved successfully.'
          : targetStatus === 'rejected'
            ? 'Application rejected.'
            : 'Document resubmission requested.',
      data: {
        user: serializeUser(applicant),
        application: serializeApplicationForAdmin(
          application,
          applicant.accountStatus
        ),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getDashboardStats(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const verifiedApplicantIds = await getEmailVerifiedApplicantIds();
    const [
      totalUsers,
      totalRescuers,
      pendingUsers,
      pendingRescuers,
      approvedUsers,
      approvedRescuers,
      rejectedApplications,
      resubmissionApplications,
      suspendedAccounts,
    ] = await Promise.all([
      User.countDocuments({ role: 'user' }),
      User.countDocuments({ role: 'rescuer' }),
      User.countDocuments({
        role: 'user',
        verificationStatus: 'pending',
        emailVerified: true,
      }),
      User.countDocuments({
        role: 'rescuer',
        verificationStatus: 'pending',
        emailVerified: true,
      }),
      User.countDocuments({ role: 'user', verificationStatus: 'approved' }),
      User.countDocuments({ role: 'rescuer', verificationStatus: 'approved' }),
      VerificationApplication.countDocuments({
        status: 'rejected',
        userId: { $in: verifiedApplicantIds },
      }),
      VerificationApplication.countDocuments({
        status: 'resubmission_required',
        userId: { $in: verifiedApplicantIds },
      }),
      User.countDocuments({ accountStatus: 'suspended' }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        stats: {
          totalUsers,
          totalRescuers,
          pendingUsers,
          pendingRescuers,
          approvedUsers,
          approvedRescuers,
          rejectedApplications,
          resubmissionApplications,
          suspendedAccounts,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listUsers(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { status, search } = req.query as {
      status?: string;
      search?: string;
    };

    const filter: Record<string, unknown> = { role: 'user' };
    if (status && status !== 'all') {
      filter.verificationStatus = status;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [
        { fullName: regex },
        { email: regex },
        { applicationReferenceNumber: regex },
      ];
    }

    const users = await User.find(filter).sort({ createdAt: -1 }).limit(100);
    res.status(200).json({
      success: true,
      data: {
        users: users.map(serializeUser),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listRescuers(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { status, search } = req.query as {
      status?: string;
      search?: string;
    };

    const filter: Record<string, unknown> = { role: 'rescuer' };
    if (status && status !== 'all') {
      filter.verificationStatus = status;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [
        { fullName: regex },
        { email: regex },
        { 'rescuerProfile.organizationName': regex },
        { 'rescuerProfile.employeeId': regex },
        { applicationReferenceNumber: regex },
      ];
    }

    const rescuers = await User.find(filter).sort({ createdAt: -1 }).limit(100);
    res.status(200).json({
      success: true,
      data: {
        rescuers: rescuers.map(serializeUser),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listApplications(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { status, role, search } = req.query as {
      status?: string;
      role?: string;
      search?: string;
    };

    const verifiedApplicantIds = await getEmailVerifiedApplicantIds();
    const filter: Record<string, unknown> = {
      userId: { $in: verifiedApplicantIds },
    };
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (role && (role === 'user' || role === 'rescuer')) {
      filter.applicantRole = role;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [
        { 'personalSnapshot.fullName': regex },
        { 'personalSnapshot.email': regex },
        { applicationReferenceNumber: regex },
        { 'rescuerSnapshot.organizationName': regex },
      ];
    }

    const applications = await VerificationApplication.find(filter)
      .sort({ submittedAt: -1 })
      .limit(100);

    const userIds = applications.map((a) => a.userId);
    const users = await User.find({ _id: { $in: userIds } }).select(
      '_id accountStatus'
    );
    const statusMap = new Map(
      users.map((u) => [u._id.toString(), u.accountStatus])
    );

    res.status(200).json({
      success: true,
      data: {
        applications: applications.map((app) =>
          serializeApplicationForAdmin(app, statusMap.get(app.userId.toString()))
        ),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getApplicationDetail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = getParam(req.params.id);

    const query = mongoose.Types.ObjectId.isValid(id)
      ? { $or: [{ _id: id }, { userId: id }] }
      : { applicationReferenceNumber: id };

    const application = await VerificationApplication.findOne(query);
    if (!application) {
      res.status(404).json({
        success: false,
        message: 'Application not found.',
      });
      return;
    }

    const applicant = await findEmailVerifiedApplicant(application.userId);
    if (!applicant) {
      res.status(404).json({
        success: false,
        message: 'Application not found.',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        application: serializeApplicationForAdmin(
          application,
          applicant?.accountStatus
        ),
        user: applicant ? serializeUser(applicant) : null,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function viewApplicationDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const admin = req.authUser!;
    const applicationId = getParam(req.params.applicationId);
    const documentId = getParam(req.params.documentId);

    if (!mongoose.Types.ObjectId.isValid(applicationId)) {
      res.status(400).json({
        success: false,
        message: 'Invalid application identifier.',
      });
      return;
    }

    const application = await VerificationApplication.findById(applicationId);
    if (!application) {
      res.status(404).json({
        success: false,
        message: 'Verification application not found.',
      });
      return;
    }

    const applicant = await findEmailVerifiedApplicant(application.userId);
    if (!applicant) {
      res.status(404).json({
        success: false,
        message: 'Verification application not found.',
      });
      return;
    }

    const doc = application.documents.find((d) => d._id.toString() === documentId);
    if (!doc) {
      res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
      return;
    }

    const buffer = await readPrivateDocumentBuffer(doc.storageKey);

    await recordAuditLog({
      actorId: admin._id,
      actorRole: 'admin',
      actorEmail: admin.email,
      action: 'DOCUMENT_VIEWED_BY_ADMIN',
      targetUserId: application.userId,
      targetApplicationId: application._id,
      details: {
        documentId,
        documentType: doc.documentType,
      },
      req,
    });

    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function approveApplication(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  return applyVerificationDecision(req, res, next, 'approved');
}

export async function rejectApplication(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const { reason } = req.body as { reason: string };
  return applyVerificationDecision(req, res, next, 'rejected', reason);
}

export async function requestApplicationResubmission(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const { reason } = req.body as { reason: string };
  return applyVerificationDecision(
    req,
    res,
    next,
    'resubmission_required',
    reason
  );
}

export async function updateAccountStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const admin = req.authUser!;
    const userId = getParam(req.params.userId);
    const { accountStatus, reason } = req.body as {
      accountStatus: 'active' | 'suspended';
      reason?: string;
    };

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      res.status(400).json({
        success: false,
        message: 'Invalid user ID.',
      });
      return;
    }

    if (admin._id.toString() === userId) {
      res.status(400).json({
        success: false,
        message: 'Administrators cannot suspend their own account.',
      });
      return;
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      res.status(404).json({
        success: false,
        message: 'Account not found.',
      });
      return;
    }

    if (targetUser.role === 'admin') {
      res.status(403).json({
        success: false,
        message: 'Administrator accounts cannot be suspended from mobile admin.',
      });
      return;
    }

    const previousAccountStatus = targetUser.accountStatus;
    targetUser.accountStatus = accountStatus;
    await targetUser.save();

    if (accountStatus === 'suspended') {
      await revokeAllUserRefreshTokens(targetUser._id);
    }

    await recordAuditLog({
      actorId: admin._id,
      actorRole: 'admin',
      actorEmail: admin.email,
      action:
        accountStatus === 'suspended'
          ? 'ACCOUNT_SUSPENDED'
          : 'ACCOUNT_REACTIVATED',
      targetUserId: targetUser._id,
      details: {
        previousAccountStatus,
        newAccountStatus: accountStatus,
        reason,
      },
      req,
    });

    res.status(200).json({
      success: true,
      message:
        accountStatus === 'suspended'
          ? 'Account suspended successfully.'
          : 'Account reactivated successfully.',
      data: {
        user: serializeUser(targetUser),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listAuditLogs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const limit = Math.min(Number(req.query.limit || 50), 100);
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(limit);

    res.status(200).json({
      success: true,
      data: {
        auditLogs: logs.map((log) => ({
          id: log._id.toString(),
          actorRole: log.actorRole,
          actorEmail: log.actorEmail,
          action: log.action,
          targetUserId: log.targetUserId?.toString(),
          targetApplicationId: log.targetApplicationId?.toString(),
          details: log.details,
          ipAddress: log.ipAddress,
          createdAt: log.createdAt,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}
