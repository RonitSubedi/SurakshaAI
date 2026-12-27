import mongoose, { Document, Schema } from 'mongoose';

export interface IEmailVerificationOtp extends Document {
  _id: mongoose.Types.ObjectId;
  email: string;
  tokenHash: string;
  attempts: number;
  expiresAt: Date;
  lastSentAt: Date;
  verifiedAt?: Date;
  grantHash?: string;
  grantExpiresAt?: Date;
  usedAt?: Date;
  createdAt: Date;
}

const EmailVerificationOtpSchema = new Schema<IEmailVerificationOtp>(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      index: true,
    },
    attempts: {
      type: Number,
      required: true,
      default: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    lastSentAt: {
      type: Date,
      required: true,
    },
    verifiedAt: {
      type: Date,
    },
    grantHash: {
      type: String,
      index: true,
    },
    grantExpiresAt: {
      type: Date,
    },
    usedAt: {
      type: Date,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'emailVerificationOtps',
  }
);

export const EmailVerificationOtp = mongoose.model<IEmailVerificationOtp>(
  'EmailVerificationOtp',
  EmailVerificationOtpSchema
);
