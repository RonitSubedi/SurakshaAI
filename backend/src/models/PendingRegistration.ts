import mongoose, { Document, Schema } from 'mongoose';
import { DocumentType, IDocumentMetadata } from './VerificationApplication';

export type PendingRegistrationStatus = 'pending' | 'completed' | 'expired';
export type PendingApplicantRole = 'user' | 'rescuer';

export interface IPendingRegistration extends Document {
  _id: mongoose.Types.ObjectId;
  email: string;
  role: PendingApplicantRole;
  passwordHash: string;
  fullName: string;
  phone: string;
  phoneNormalized?: string;
  dateOfBirth: string;
  province: string;
  district: string;
  municipality: string;
  organizationName?: string;
  organizationType?: string;
  designation?: string;
  employeeId?: string;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  identityConsentAccepted: boolean;
  documents: IDocumentMetadata[];
  otpHash: string;
  otpExpiresAt: Date;
  otpAttempts: number;
  resendCount: number;
  lastSentAt: Date;
  status: PendingRegistrationStatus;
  expiresAt: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PendingDocumentSchema = new Schema<IDocumentMetadata>(
  {
    documentType: {
      type: String,
      enum: [
        'citizenship_front',
        'citizenship_back',
        'employee_id_card',
        'professional_certificate',
      ] satisfies DocumentType[],
      required: true,
    },
    storageKey: { type: String, required: true },
    originalFileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    sha256: { type: String, required: true },
    uploadedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: true }
);

const PendingRegistrationSchema = new Schema<IPendingRegistration>(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ['user', 'rescuer'],
      required: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    phoneNormalized: { type: String, trim: true },
    dateOfBirth: { type: String, required: true, trim: true },
    province: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    municipality: { type: String, required: true, trim: true },
    organizationName: { type: String, trim: true },
    organizationType: { type: String, trim: true },
    designation: { type: String, trim: true },
    employeeId: { type: String, trim: true },
    termsAccepted: { type: Boolean, required: true },
    privacyAccepted: { type: Boolean, required: true },
    identityConsentAccepted: { type: Boolean, required: true },
    documents: { type: [PendingDocumentSchema], default: [] },
    otpHash: { type: String, required: true, select: false },
    otpExpiresAt: { type: Date, required: true },
    otpAttempts: { type: Number, required: true, default: 0 },
    resendCount: { type: Number, required: true, default: 0 },
    lastSentAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['pending', 'completed', 'expired'],
      required: true,
      default: 'pending',
      index: true,
    },
    expiresAt: { type: Date, required: true },
    completedAt: { type: Date },
  },
  {
    timestamps: true,
    collection: 'pendingRegistrations',
  }
);

PendingRegistrationSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);
PendingRegistrationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
PendingRegistrationSchema.index({ otpExpiresAt: 1 });

export const PendingRegistration = mongoose.model<IPendingRegistration>(
  'PendingRegistration',
  PendingRegistrationSchema
);
