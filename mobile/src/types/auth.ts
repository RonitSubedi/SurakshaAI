export type UserRole = 'user' | 'rescuer' | 'admin';

export type VerificationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'resubmission_required';

export type AccountStatus = 'active' | 'suspended';

export type SafetyStatus = 'safe' | 'not_safe' | 'unknown';

export interface UserPreferences {
  disasterAlertsEnabled: boolean;
  sosUpdatesEnabled: boolean;
  rescuerMessagesEnabled: boolean;
  shareSafetyWithRescuers: boolean;
  shareLocationOnSos: boolean;
}

export type DocumentType =
  | 'citizenship_front'
  | 'citizenship_back'
  | 'employee_id_card'
  | 'professional_certificate';

export interface UserAddress {
  province: string;
  district: string;
  municipality: string;
}

export interface RescuerProfile {
  organizationName: string;
  organizationType: string;
  designation: string;
  employeeId?: string;
}

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  avatarDataUrl?: string;
  hasAvatar?: boolean;
  role: UserRole;
  accountStatus: AccountStatus;
  verificationStatus: VerificationStatus;
  safetyStatus?: SafetyStatus;
  safetyUpdatedAt?: string;
  safetyLocationNote?: string;
  preferences?: UserPreferences;
  emailVerified: boolean;
  dateOfBirth?: string;
  address?: UserAddress;
  rescuerProfile?: RescuerProfile;
  applicationReferenceNumber?: string;
  rejectionReason?: string;
  resubmissionNote?: string;
  reviewedAt?: string;
  lastLoginAt?: string;
  createdAt: string;
}

export interface DocumentMetadata {
  id: string;
  documentType: DocumentType;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface VerificationApplicationDTO {
  id: string;
  userId?: string;
  applicationReferenceNumber: string;
  applicantRole: 'user' | 'rescuer';
  status: VerificationStatus;
  accountStatus?: AccountStatus;
  personalSnapshot: {
    fullName: string;
    email: string;
    phone: string;
    dateOfBirth: string;
    province: string;
    district: string;
    municipality: string;
  };
  rescuerSnapshot?: RescuerProfile;
  documents: DocumentMetadata[];
  submissionCount: number;
  submittedAt: string;
  resubmittedAt?: string;
  reviewedAt?: string;
  decisionReason?: string;
  retentionPolicy?: {
    retainUntil: string;
    purpose: string;
  };
}

export interface AdminStatsDTO {
  totalUsers: number;
  totalRescuers: number;
  pendingUsers: number;
  pendingRescuers: number;
  approvedUsers: number;
  approvedRescuers: number;
  rejectedApplications: number;
  resubmissionApplications: number;
  suspendedAccounts: number;
}

export interface AuditLogDTO {
  id: string;
  actorRole: string;
  actorEmail?: string;
  action: string;
  targetUserId?: string;
  targetApplicationId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
}

export interface PublicEmergencyInfoDTO {
  notice: string;
  emergencyContacts: {
    id: string;
    service: string;
    number: string;
    description: string;
  }[];
  safetyGuidance: {
    id: string;
    title: string;
    summary: string;
  }[];
  plannedPlaceholders: string[];
}

export interface PickedDocumentAsset {
  uri: string;
  name: string;
  mimeType: string;
  fileSize?: number;
}
