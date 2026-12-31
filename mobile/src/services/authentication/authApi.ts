import { API_BASE_URL, apiClient, tokenStorage } from '@/config/api';
import {
  AdminStatsDTO,
  AuditLogDTO,
  AuthUser,
  PickedDocumentAsset,
  PublicEmergencyInfoDTO,
  SafetyStatus,
  UserAddress,
  UserPreferences,
  VerificationApplicationDTO,
} from '@/types/auth';

export interface AuthResponsePayload {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  applicationReferenceNumber?: string;
  emailCodeSent?: boolean;
}

export interface PendingRegistrationPayload {
  email: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

export interface UserRegistrationInput {
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  province: string;
  district: string;
  municipality: string;
  password: string;
  confirmPassword: string;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  identityConsentAccepted: boolean;
  citizenshipFront: PickedDocumentAsset;
  citizenshipBack: PickedDocumentAsset;
}

export interface RescuerRegistrationInput extends UserRegistrationInput {
  organizationName: string;
  organizationType: string;
  designation: string;
  employeeId?: string;
  employeeIdCard: PickedDocumentAsset;
  professionalCertificate: PickedDocumentAsset;
}

function appendFileToForm(
  formData: FormData,
  fieldName: string,
  asset: PickedDocumentAsset
) {
  formData.append(fieldName, {
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType || 'image/jpeg',
  } as unknown as Blob);
}

export const authApi = {
  async login(email: string, password: string): Promise<AuthResponsePayload> {
    const res = await apiClient.post('/api/auth/login', {
      email,
      password,
    });
    return res.data.data;
  },

  async registerUser(
    input: UserRegistrationInput
  ): Promise<PendingRegistrationPayload> {
    const form = new FormData();
    form.append('fullName', input.fullName);
    form.append('email', input.email);
    form.append('phone', input.phone);
    form.append('dateOfBirth', input.dateOfBirth);
    form.append('province', input.province);
    form.append('district', input.district);
    form.append('municipality', input.municipality);
    form.append('password', input.password);
    form.append('confirmPassword', input.confirmPassword);
    form.append('termsAccepted', String(input.termsAccepted));
    form.append('privacyAccepted', String(input.privacyAccepted));
    form.append('identityConsentAccepted', String(input.identityConsentAccepted));

    appendFileToForm(form, 'citizenshipFront', input.citizenshipFront);
    appendFileToForm(form, 'citizenshipBack', input.citizenshipBack);

    const res = await apiClient.post('/api/auth/register/user', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },

  async registerRescuer(
    input: RescuerRegistrationInput
  ): Promise<PendingRegistrationPayload> {
    const form = new FormData();
    form.append('fullName', input.fullName);
    form.append('email', input.email);
    form.append('phone', input.phone);
    form.append('dateOfBirth', input.dateOfBirth);
    form.append('province', input.province);
    form.append('district', input.district);
    form.append('municipality', input.municipality);
    form.append('organizationName', input.organizationName);
    form.append('organizationType', input.organizationType);
    form.append('designation', input.designation);
    if (input.employeeId) {
      form.append('employeeId', input.employeeId);
    }
    form.append('password', input.password);
    form.append('confirmPassword', input.confirmPassword);
    form.append('termsAccepted', String(input.termsAccepted));
    form.append('privacyAccepted', String(input.privacyAccepted));
    form.append('identityConsentAccepted', String(input.identityConsentAccepted));

    appendFileToForm(form, 'citizenshipFront', input.citizenshipFront);
    appendFileToForm(form, 'citizenshipBack', input.citizenshipBack);
    appendFileToForm(form, 'employeeIdCard', input.employeeIdCard);
    appendFileToForm(form, 'professionalCertificate', input.professionalCertificate);

    const res = await apiClient.post('/api/auth/register/rescuer', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },

  async getMe(): Promise<AuthUser> {
    const res = await apiClient.get('/api/auth/me');
    return res.data.data.user;
  },

  async logout(refreshToken?: string | null): Promise<void> {
    await apiClient.post('/api/auth/logout', { refreshToken });
  },

  async forgotPassword(email: string): Promise<{ message: string }> {
    const res = await apiClient.post('/api/auth/forgot-password', { email });
    return { message: res.data.message };
  },

  async verifyResetOtp(email: string, code: string): Promise<string> {
    const res = await apiClient.post('/api/auth/verify-reset-otp', { email, code });
    return res.data.data.resetToken as string;
  },

  async resetPassword(payload: {
    email: string;
    resetToken: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<string> {
    const res = await apiClient.post('/api/auth/reset-password', payload);
    return res.data.message;
  },

  async uploadAvatar(uri: string, name: string, mimeType: string): Promise<AuthUser> {
    const form = new FormData();
    form.append('photo', {
      uri,
      name,
      type: mimeType,
    } as unknown as Blob);
    const res = await apiClient.post('/api/user/avatar', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data.user;
  },

  async deleteAvatar(): Promise<AuthUser> {
    const res = await apiClient.delete('/api/user/avatar');
    return res.data.data.user;
  },

  async fetchAvatarDataUrl(): Promise<string | null> {
    try {
      const res = await apiClient.get('/api/user/avatar', { responseType: 'arraybuffer' });
      const mime = String(res.headers['content-type'] || 'image/jpeg').split(';')[0];
      const bytes = new Uint8Array(res.data as ArrayBuffer);
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      return `data:${mime};base64,${btoa(binary)}`;
    } catch {
      return null;
    }
  },

  async verifyRegistrationOtp(
    email: string,
    code: string
  ): Promise<AuthResponsePayload> {
    const res = await apiClient.post('/api/auth/verify-registration-otp', { email, code });
    return res.data.data;
  },

  async resendRegistrationOtp(email: string): Promise<{
    message: string;
    expiresInSeconds: number;
    resendAfterSeconds: number;
  }> {
    const res = await apiClient.post('/api/auth/resend-registration-otp', { email });
    return {
      message: res.data.message,
      expiresInSeconds: res.data.data?.expiresInSeconds || 600,
      resendAfterSeconds: res.data.data?.resendAfterSeconds || 60,
    };
  },

  async verifyEmail(email: string, code: string): Promise<AuthUser> {
    const res = await apiClient.post('/api/auth/verify-email', { email, code });
    return res.data.data.user;
  },

  async resendAccountVerification(email: string): Promise<string> {
    const res = await apiClient.post('/api/auth/resend-account-verification', { email });
    return res.data.message;
  },

  async resendEmailVerification(): Promise<{ message: string }> {
    const res = await apiClient.post('/api/auth/resend-verification');
    return { message: res.data.message };
  },

  async getVerificationStatus(): Promise<{
    user: AuthUser;
    application: VerificationApplicationDTO | null;
  }> {
    const res = await apiClient.get('/api/verification/status');
    return res.data.data;
  },

  async resubmitDocuments(payload: {
    citizenshipFront?: PickedDocumentAsset | null;
    citizenshipBack?: PickedDocumentAsset | null;
    employeeIdCard?: PickedDocumentAsset | null;
    professionalCertificate?: PickedDocumentAsset | null;
    fullName?: string;
    phone?: string;
  }): Promise<{ user: AuthUser; application: VerificationApplicationDTO }> {
    const form = new FormData();
    if (payload.fullName) form.append('fullName', payload.fullName);
    if (payload.phone) form.append('phone', payload.phone);
    if (payload.citizenshipFront) {
      appendFileToForm(form, 'citizenshipFront', payload.citizenshipFront);
    }
    if (payload.citizenshipBack) {
      appendFileToForm(form, 'citizenshipBack', payload.citizenshipBack);
    }
    if (payload.employeeIdCard) {
      appendFileToForm(form, 'employeeIdCard', payload.employeeIdCard);
    }
    if (payload.professionalCertificate) {
      appendFileToForm(
        form,
        'professionalCertificate',
        payload.professionalCertificate
      );
    }

    const res = await apiClient.post('/api/verification/resubmit', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },

  async getPublicEmergencyInfo(): Promise<PublicEmergencyInfoDTO> {
    const res = await apiClient.get('/api/public/emergency-info');
    return res.data.data;
  },

  getOwnDocumentUrl(documentId: string): string {
    return `${API_BASE_URL}/api/verification/documents/${documentId}`;
  },

  getAdminDocumentUrl(applicationId: string, documentId: string): string {
    return `${API_BASE_URL}/api/admin/documents/${applicationId}/${documentId}`;
  },

  async getAdminStats(): Promise<AdminStatsDTO> {
    const res = await apiClient.get('/api/admin/stats');
    return res.data.data.stats;
  },

  async getAdminUsers(params?: {
    status?: string;
    search?: string;
  }): Promise<AuthUser[]> {
    const res = await apiClient.get('/api/admin/users', { params });
    return res.data.data.users;
  },

  async getAdminRescuers(params?: {
    status?: string;
    search?: string;
  }): Promise<AuthUser[]> {
    const res = await apiClient.get('/api/admin/rescuers', { params });
    return res.data.data.rescuers;
  },

  async getAdminApplications(params?: {
    status?: string;
    role?: string;
    search?: string;
  }): Promise<VerificationApplicationDTO[]> {
    const res = await apiClient.get('/api/admin/applications', { params });
    return res.data.data.applications;
  },

  async getAdminApplicationDetail(id: string): Promise<{
    application: VerificationApplicationDTO;
    user: AuthUser | null;
  }> {
    const res = await apiClient.get(`/api/admin/applications/${id}`);
    return res.data.data;
  },

  async approveApplication(id: string): Promise<void> {
    await apiClient.patch(`/api/admin/applications/${id}/approve`);
  },

  async rejectApplication(id: string, reason: string): Promise<void> {
    await apiClient.patch(`/api/admin/applications/${id}/reject`, { reason });
  },

  async requestResubmission(id: string, reason: string): Promise<void> {
    await apiClient.patch(`/api/admin/applications/${id}/request-resubmission`, {
      reason,
    });
  },

  async updateAccountStatus(
    userId: string,
    accountStatus: 'active' | 'suspended',
    reason?: string
  ): Promise<AuthUser> {
    const res = await apiClient.patch(`/api/admin/accounts/${userId}/status`, {
      accountStatus,
      reason,
    });
    return res.data.data.user;
  },

  async getAuditLogs(limit = 50): Promise<AuditLogDTO[]> {
    const res = await apiClient.get('/api/admin/audit-logs', {
      params: { limit },
    });
    return res.data.data.auditLogs;
  },

  async updateProfile(payload: {
    fullName?: string;
    phone?: string;
    address?: UserAddress;
    avatarDataUrl?: string;
  }): Promise<AuthUser> {
    const res = await apiClient.patch('/api/user/profile', payload);
    return res.data.data.user;
  },

  async updateSafetyStatus(
    safetyStatus: SafetyStatus,
    locationNote?: string
  ): Promise<AuthUser> {
    const res = await apiClient.patch('/api/user/safety-status', {
      safetyStatus,
      locationNote,
    });
    return res.data.data.user;
  },

  async updatePreferences(
    preferences: Partial<UserPreferences>
  ): Promise<AuthUser> {
    const res = await apiClient.patch('/api/user/preferences', preferences);
    return res.data.data.user;
  },

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<AuthUser> {
    const res = await apiClient.post('/api/auth/change-password', payload);
    const { user, accessToken, refreshToken } = res.data.data;
    if (accessToken && refreshToken) {
      await tokenStorage.saveTokens(accessToken, refreshToken);
    }
    return user;
  },
};
