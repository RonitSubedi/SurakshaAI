import { IUser } from '../models/User';

export interface SafeUserDTO {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  avatarDataUrl?: string;
  hasAvatar: boolean;
  role: IUser['role'];
  accountStatus: IUser['accountStatus'];
  verificationStatus: IUser['verificationStatus'];
  safetyStatus: IUser['safetyStatus'];
  safetyUpdatedAt?: Date;
  safetyLocationNote?: string;
  preferences?: IUser['preferences'];
  emailVerified: boolean;
  dateOfBirth?: string;
  address?: IUser['address'];
  rescuerProfile?: IUser['rescuerProfile'];
  applicationReferenceNumber?: string;
  rejectionReason?: string;
  resubmissionNote?: string;
  reviewedAt?: Date;
  lastLoginAt?: Date;
  createdAt: Date;
}

export function serializeUser(user: IUser): SafeUserDTO {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    avatarDataUrl: user.avatarDataUrl,
    hasAvatar: Boolean(user.avatarStorageKey || user.avatarDataUrl),
    role: user.role,
    accountStatus: user.accountStatus,
    verificationStatus: user.verificationStatus,
    safetyStatus: user.safetyStatus || 'unknown',
    safetyUpdatedAt: user.safetyUpdatedAt,
    safetyLocationNote: user.safetyLocationNote,
    preferences: user.preferences,
    emailVerified: user.emailVerified,
    dateOfBirth: user.dateOfBirth,
    address: user.address,
    rescuerProfile: user.rescuerProfile,
    applicationReferenceNumber: user.applicationReferenceNumber,
    rejectionReason: user.rejectionReason,
    resubmissionNote: user.resubmissionNote,
    reviewedAt: user.reviewedAt,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}
