import mongoose, { Document, Schema } from 'mongoose';

export type UserRole = 'user' | 'rescuer' | 'admin';
export type VerificationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'resubmission_required';
export type AccountStatus = 'active' | 'suspended';

export interface IAddress {
  province: string;
  district: string;
  municipality: string;
}

export interface IRescuerProfile {
  organizationName: string;
  organizationType: string;
  designation: string;
  employeeId?: string;
}

export type SafetyStatus = 'safe' | 'not_safe' | 'unknown';

export interface IUserPreferences {
  disasterAlertsEnabled: boolean;
  sosUpdatesEnabled: boolean;
  rescuerMessagesEnabled: boolean;
  shareSafetyWithRescuers: boolean;
  shareLocationOnSos: boolean;
}

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  fullName: string;
  email: string;
  phone?: string;
  phoneNormalized?: string;
  avatarDataUrl?: string;
  avatarStorageKey?: string;
  passwordHash: string;
  role: UserRole;
  accountStatus: AccountStatus;
  verificationStatus: VerificationStatus;
  safetyStatus: SafetyStatus;
  safetyUpdatedAt?: Date;
  safetyLocationNote?: string;
  preferences: IUserPreferences;
  emailVerified: boolean;
  emailVerificationTokenHash?: string;
  emailVerificationExpiresAt?: Date;
  emailVerificationAttempts?: number;
  dateOfBirth?: string;
  address?: IAddress;
  rescuerProfile?: IRescuerProfile;
  applicationReferenceNumber?: string;
  rejectionReason?: string;
  resubmissionNote?: string;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  identityConsentAccepted: boolean;
  consentAcceptedAt?: Date;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AddressSchema = new Schema<IAddress>(
  {
    province: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    municipality: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const RescuerProfileSchema = new Schema<IRescuerProfile>(
  {
    organizationName: { type: String, required: true, trim: true },
    organizationType: { type: String, required: true, trim: true },
    designation: { type: String, required: true, trim: true },
    employeeId: { type: String, trim: true },
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    phoneNormalized: {
      type: String,
      trim: true,
      index: true,
    },
    avatarDataUrl: {
      type: String,
    },
    avatarStorageKey: {
      type: String,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['user', 'rescuer', 'admin'],
      required: true,
      default: 'user',
      index: true,
    },
    accountStatus: {
      type: String,
      enum: ['active', 'suspended'],
      required: true,
      default: 'active',
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'resubmission_required'],
      required: true,
      default: 'pending',
      index: true,
    },
    emailVerified: {
      type: Boolean,
      required: true,
      default: false,
    },
    emailVerificationTokenHash: {
      type: String,
      select: false,
    },
    emailVerificationExpiresAt: {
      type: Date,
      select: false,
    },
    emailVerificationAttempts: {
      type: Number,
      select: false,
    },
    dateOfBirth: {
      type: String,
      trim: true,
    },
    address: {
      type: AddressSchema,
    },
    rescuerProfile: {
      type: RescuerProfileSchema,
    },
    applicationReferenceNumber: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    resubmissionNote: {
      type: String,
      trim: true,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: {
      type: Date,
    },
    termsAccepted: {
      type: Boolean,
      default: false,
    },
    privacyAccepted: {
      type: Boolean,
      default: false,
    },
    identityConsentAccepted: {
      type: Boolean,
      default: false,
    },
    consentAcceptedAt: {
      type: Date,
    },
    lastLoginAt: {
      type: Date,
    },
    safetyStatus: {
      type: String,
      enum: ['safe', 'not_safe', 'unknown'],
      required: true,
      default: 'unknown',
    },
    safetyUpdatedAt: {
      type: Date,
    },
    safetyLocationNote: {
      type: String,
      trim: true,
      maxlength: 250,
    },
    preferences: {
      disasterAlertsEnabled: { type: Boolean, default: true },
      sosUpdatesEnabled: { type: Boolean, default: true },
      rescuerMessagesEnabled: { type: Boolean, default: true },
      shareSafetyWithRescuers: { type: Boolean, default: true },
      shareLocationOnSos: { type: Boolean, default: true },
    },
  },
  {
    timestamps: true,
    collection: 'users',
  }
);

export const User = mongoose.model<IUser>('User', UserSchema);
