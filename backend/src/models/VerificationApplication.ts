import mongoose, { Document, Schema } from 'mongoose';
import { VerificationStatus } from './User';

export type DocumentType =
  | 'citizenship_front'
  | 'citizenship_back'
  | 'employee_id_card'
  | 'professional_certificate';

export interface IDocumentMetadata {
  _id: mongoose.Types.ObjectId;
  documentType: DocumentType;
  storageKey: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: Date;
}

export interface IVerificationApplication extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  applicationReferenceNumber: string;
  applicantRole: 'user' | 'rescuer';
  status: VerificationStatus;
  personalSnapshot: {
    fullName: string;
    email: string;
    phone: string;
    dateOfBirth: string;
    province: string;
    district: string;
    municipality: string;
  };
  rescuerSnapshot?: {
    organizationName: string;
    organizationType: string;
    designation: string;
    employeeId?: string;
  };
  documents: IDocumentMetadata[];
  submissionCount: number;
  submittedAt: Date;
  resubmittedAt?: Date;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  decisionReason?: string;
  retentionPolicy: {
    retainUntil: Date;
    purpose: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const DocumentMetadataSchema = new Schema<IDocumentMetadata>(
  {
    documentType: {
      type: String,
      enum: [
        'citizenship_front',
        'citizenship_back',
        'employee_id_card',
        'professional_certificate',
      ],
      required: true,
    },
    storageKey: {
      type: String,
      required: true,
    },
    originalFileName: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
    },
    sha256: {
      type: String,
      required: true,
    },
    uploadedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: true }
);

const VerificationApplicationSchema = new Schema<IVerificationApplication>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    applicationReferenceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    applicantRole: {
      type: String,
      enum: ['user', 'rescuer'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'resubmission_required'],
      required: true,
      default: 'pending',
      index: true,
    },
    personalSnapshot: {
      fullName: { type: String, required: true },
      email: { type: String, required: true },
      phone: { type: String, required: true },
      dateOfBirth: { type: String, required: true },
      province: { type: String, required: true },
      district: { type: String, required: true },
      municipality: { type: String, required: true },
    },
    rescuerSnapshot: {
      organizationName: { type: String },
      organizationType: { type: String },
      designation: { type: String },
      employeeId: { type: String },
    },
    documents: {
      type: [DocumentMetadataSchema],
      default: [],
    },
    submissionCount: {
      type: Number,
      required: true,
      default: 1,
    },
    submittedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    resubmittedAt: {
      type: Date,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: {
      type: Date,
    },
    decisionReason: {
      type: String,
      trim: true,
    },
    retentionPolicy: {
      retainUntil: { type: Date, required: true },
      purpose: {
        type: String,
        required: true,
        default: 'Identity verification and regulatory compliance',
      },
    },
  },
  {
    timestamps: true,
    collection: 'verificationApplications',
  }
);

export const VerificationApplication = mongoose.model<IVerificationApplication>(
  'VerificationApplication',
  VerificationApplicationSchema
);
