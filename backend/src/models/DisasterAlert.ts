import mongoose, { Document, Schema } from 'mongoose';

export const DISASTER_CATEGORIES = [
  'Flood',
  'Earthquake',
  'Landslide',
  'Fire',
  'Heavy rainfall',
  'Storm',
  'Avalanche',
  'Other',
] as const;

export type DisasterCategory = (typeof DISASTER_CATEGORIES)[number];

export const ALERT_SEVERITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export const ALERT_STATUSES = ['Active', 'Monitoring', 'Resolved'] as const;
export const ALERT_PUBLICATION_STATUSES = ['draft', 'published'] as const;
export const ALERT_VERIFICATION_STATUSES = ['pending', 'verified', 'rejected'] as const;

export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];
export type AlertLifecycleStatus = (typeof ALERT_STATUSES)[number];
export type AlertPublicationStatus = (typeof ALERT_PUBLICATION_STATUSES)[number];
export type AlertVerificationStatus = (typeof ALERT_VERIFICATION_STATUSES)[number];

export interface IDisasterAlert extends Document {
  _id: mongoose.Types.ObjectId;
  title: string;
  category: DisasterCategory;
  severity: AlertSeverity;
  status: AlertLifecycleStatus;
  affectedLocation: string;
  district: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
  description: string;
  safetyInstructions: string[];
  publicationStatus: AlertPublicationStatus;
  verificationStatus: AlertVerificationStatus;
  approvedBy: string;
  publishedBy?: mongoose.Types.ObjectId;
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DisasterAlertSchema = new Schema<IDisasterAlert>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    category: {
      type: String,
      enum: DISASTER_CATEGORIES,
      required: true,
      index: true,
    },
    severity: {
      type: String,
      enum: ALERT_SEVERITIES,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ALERT_STATUSES,
      required: true,
      default: 'Active',
      index: true,
    },
    affectedLocation: {
      type: String,
      required: true,
      trim: true,
      maxlength: 250,
    },
    district: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    radiusKm: { type: Number, required: true, min: 0, max: 500, default: 5 },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    safetyInstructions: {
      type: [String],
      default: [],
    },
    publicationStatus: {
      type: String,
      enum: ALERT_PUBLICATION_STATUSES,
      required: true,
      default: 'draft',
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ALERT_VERIFICATION_STATUSES,
      required: true,
      default: 'pending',
      index: true,
    },
    approvedBy: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    publishedAt: { type: Date },
  },
  { timestamps: true }
);

DisasterAlertSchema.index({ publicationStatus: 1, publishedAt: -1 });
DisasterAlertSchema.index({ createdAt: -1 });

export const DisasterAlert = mongoose.model<IDisasterAlert>(
  'DisasterAlert',
  DisasterAlertSchema
);
