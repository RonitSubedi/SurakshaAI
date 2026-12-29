import { NextFunction, Request, Response } from 'express';
import {
  DocumentType,
  IDocumentMetadata,
  VerificationApplication,
} from '../models/VerificationApplication';
import { recordAuditLog } from '../services/auditService';
import {
  cleanupStoredFiles,
  deletePrivateDocument,
  readPrivateDocumentBuffer,
  storePrivateDocument,
} from '../services/storageService';
import { serializeUser } from '../services/userSerializer';
import { addressPartSchema, fullNameSchema, phoneSchema } from '../validators/authValidators';

type UploadedFileMap = Record<string, Express.Multer.File[]>;

function serializeApplicationForOwner(app: InstanceType<typeof VerificationApplication>) {
  return {
    id: app._id.toString(),
    applicationReferenceNumber: app.applicationReferenceNumber,
    applicantRole: app.applicantRole,
    status: app.status,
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

export async function getApplicationStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = req.authUser!;
    const application = await VerificationApplication.findOne({ userId: user._id });

    res.status(200).json({
      success: true,
      data: {
        user: serializeUser(user),
        application: application ? serializeApplicationForOwner(application) : null,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function uploadDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const newlyStoredKeys: string[] = [];

  try {
    const user = req.authUser!;
    if (user.role === 'admin') {
      res.status(400).json({
        success: false,
        message: 'Administrator accounts do not require verification documents.',
      });
      return;
    }

    if (!user.emailVerified) {
      res.status(403).json({
        success: false,
        message: 'Verify your email before submitting documents for administrator review.',
      });
      return;
    }

    const application = await VerificationApplication.findOne({ userId: user._id });
    if (!application) {
      res.status(404).json({
        success: false,
        message: 'Verification application not found.',
      });
      return;
    }

    if (application.status === 'approved') {
      res.status(400).json({
        success: false,
        message: 'Approved accounts cannot modify verification documents.',
      });
      return;
    }

    const documentType = req.body?.documentType as DocumentType | undefined;
    const validTypes: DocumentType[] =
      user.role === 'rescuer'
        ? [
            'citizenship_front',
            'citizenship_back',
            'employee_id_card',
            'professional_certificate',
          ]
        : ['citizenship_front', 'citizenship_back'];

    if (!documentType || !validTypes.includes(documentType)) {
      res.status(400).json({
        success: false,
        message: `Invalid documentType. Allowed: ${validTypes.join(', ')}`,
      });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({
        success: false,
        message: 'Please attach a document file.',
      });
      return;
    }

    const stored = await storePrivateDocument(user._id.toString(), file, {
      allowPdf: documentType === 'professional_certificate',
    });
    newlyStoredKeys.push(stored.storageKey);

    const existingIndex = application.documents.findIndex(
      (d) => d.documentType === documentType
    );
    const oldStorageKey =
      existingIndex >= 0 ? application.documents[existingIndex].storageKey : null;

    if (existingIndex >= 0) {
      application.documents.splice(existingIndex, 1, {
        documentType,
        ...stored,
      } as IDocumentMetadata);
    } else {
      application.documents.push({
        documentType,
        ...stored,
      } as IDocumentMetadata);
    }

    await application.save();

    if (oldStorageKey) {
      await deletePrivateDocument(oldStorageKey).catch(() => undefined);
    }

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: 'DOCUMENT_UPLOADED',
      targetUserId: user._id,
      targetApplicationId: application._id,
      details: { documentType },
      req,
    });

    res.status(200).json({
      success: true,
      message: 'Document uploaded securely.',
      data: {
        application: serializeApplicationForOwner(application),
      },
    });
  } catch (err) {
    await cleanupStoredFiles(newlyStoredKeys);
    next(err);
  }
}

export async function resubmitApplication(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const newlyStoredKeys: string[] = [];

  try {
    const user = req.authUser!;
    if (user.role === 'admin') {
      res.status(400).json({
        success: false,
        message: 'Administrator accounts do not have verification applications.',
      });
      return;
    }

    if (!user.emailVerified) {
      res.status(403).json({
        success: false,
        message: 'Verify your email before submitting documents for administrator review.',
      });
      return;
    }

    const application = await VerificationApplication.findOne({ userId: user._id });
    if (!application) {
      res.status(404).json({
        success: false,
        message: 'Verification application not found.',
      });
      return;
    }

    if (application.status === 'approved') {
      res.status(400).json({
        success: false,
        message: 'Your application is already approved.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, string | undefined>;
    let correctedName: string | undefined;
    if (body.fullName) {
      const parsedName = fullNameSchema.safeParse(body.fullName);
      if (!parsedName.success) {
        res.status(400).json({
          success: false,
          message: parsedName.error.issues[0]?.message || 'Invalid full name.',
        });
        return;
      }
      correctedName = parsedName.data;
    }

    let correctedPhone: string | undefined;
    if (body.phone) {
      const parsedPhone = phoneSchema.safeParse(body.phone);
      if (!parsedPhone.success) {
        res.status(400).json({
          success: false,
          message: parsedPhone.error.issues[0]?.message || 'Invalid phone number.',
        });
        return;
      }
      correctedPhone = parsedPhone.data;
    }

    for (const [field, label] of [
      ['province', 'Province'],
      ['district', 'District'],
      ['municipality', 'Municipality'],
    ] as const) {
      if (!body[field]) continue;
      const parsedPlace = addressPartSchema(label).safeParse(body[field]);
      if (!parsedPlace.success) {
        res.status(400).json({
          success: false,
          message: parsedPlace.error.issues[0]?.message || `Invalid ${field}.`,
        });
        return;
      }
    }

    const files = (req.files || {}) as UploadedFileMap;
    const fieldMapping: Array<{
      fieldName: string;
      docType: DocumentType;
      allowPdf?: boolean;
    }> = [
      { fieldName: 'citizenshipFront', docType: 'citizenship_front' },
      { fieldName: 'citizenshipBack', docType: 'citizenship_back' },
      ...(user.role === 'rescuer'
        ? [
            { fieldName: 'employeeIdCard', docType: 'employee_id_card' as DocumentType },
            {
              fieldName: 'professionalCertificate',
              docType: 'professional_certificate' as DocumentType,
              allowPdf: true,
            },
          ]
        : []),
    ];

    const oldKeysToDelete: string[] = [];
    let replacedAny = false;

    for (const item of fieldMapping) {
      const file = files[item.fieldName]?.[0];
      if (!file) continue;

      replacedAny = true;
      const stored = await storePrivateDocument(user._id.toString(), file, {
        allowPdf: item.allowPdf,
      });
      newlyStoredKeys.push(stored.storageKey);

      const idx = application.documents.findIndex(
        (d) => d.documentType === item.docType
      );
      if (idx >= 0) {
        oldKeysToDelete.push(application.documents[idx].storageKey);
        application.documents.splice(idx, 1, {
          documentType: item.docType,
          ...stored,
        } as IDocumentMetadata);
      } else {
        application.documents.push({
          documentType: item.docType,
          ...stored,
        } as IDocumentMetadata);
      }
    }

    if (!replacedAny && application.documents.length === 0) {
      res.status(400).json({
        success: false,
        message: 'Please upload at least one updated verification document.',
      });
      return;
    }

    // Allow optional text corrections on resubmission
    if (correctedName) {
      user.fullName = correctedName;
      application.personalSnapshot.fullName = correctedName;
    }
    if (correctedPhone) {
      user.phone = correctedPhone;
      application.personalSnapshot.phone = correctedPhone;
    }
    if (body.province && body.district && body.municipality) {
      user.address = {
        province: body.province.trim(),
        district: body.district.trim(),
        municipality: body.municipality.trim(),
      };
      application.personalSnapshot.province = body.province.trim();
      application.personalSnapshot.district = body.district.trim();
      application.personalSnapshot.municipality = body.municipality.trim();
    }

    application.status = 'pending';
    application.resubmittedAt = new Date();
    application.submissionCount += 1;
    application.decisionReason = undefined;

    user.verificationStatus = 'pending';
    user.rejectionReason = undefined;
    user.resubmissionNote = undefined;

    await application.save();
    await user.save();

    await cleanupStoredFiles(oldKeysToDelete);

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: 'DOCUMENT_RESUBMITTED',
      targetUserId: user._id,
      targetApplicationId: application._id,
      details: { submissionCount: application.submissionCount },
      req,
    });

    res.status(200).json({
      success: true,
      message:
        'Updated documents resubmitted successfully. Your application is back under review.',
      data: {
        user: serializeUser(user),
        application: serializeApplicationForOwner(application),
      },
    });
  } catch (err) {
    await cleanupStoredFiles(newlyStoredKeys);
    next(err);
  }
}

export async function viewOwnDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = req.authUser!;
    const documentId = Array.isArray(req.params.documentId)
      ? req.params.documentId[0]
      : req.params.documentId;

    const application = await VerificationApplication.findOne({ userId: user._id });
    if (!application) {
      res.status(404).json({
        success: false,
        message: 'Verification application not found.',
      });
      return;
    }

    // Resource ownership is guaranteed because application.userId === user._id
    const doc = application.documents.find((d) => d._id.toString() === documentId);
    if (!doc) {
      res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
      return;
    }

    const buffer = await readPrivateDocumentBuffer(doc.storageKey);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}
