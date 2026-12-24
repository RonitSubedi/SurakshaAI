import { apiClient } from '@/config/api';
import {
  AlertSeverity,
  AlertStatus,
  DisasterAlert,
  DisasterCategory,
} from '@/types/dashboard';

export interface DisasterAlertDTO {
  id: string;
  title: string;
  type: DisasterCategory;
  category?: DisasterCategory;
  severity: AlertSeverity;
  status: AlertStatus;
  affectedLocation: string;
  district: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
  issuedAt: string;
  publishedAt?: string | null;
  approvedBy: string;
  description: string;
  safetyInstructions: string[];
  publicationStatus?: 'draft' | 'published';
  verificationStatus?: 'pending' | 'verified' | 'rejected';
}

function formatIssuedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

export function mapDisasterAlert(alert: DisasterAlertDTO): DisasterAlert {
  return {
    id: alert.id,
    title: alert.title,
    type: alert.type || alert.category || 'Other',
    severity: alert.severity,
    status: alert.status,
    affectedLocation: alert.affectedLocation,
    district: alert.district,
    latitude: alert.latitude,
    longitude: alert.longitude,
    radiusKm: alert.radiusKm,
    issuedAt: formatIssuedAt(alert.issuedAt || alert.publishedAt || ''),
    approvedBy: alert.approvedBy,
    description: alert.description,
    safetyInstructions: alert.safetyInstructions || [],
    verificationStatus: alert.verificationStatus,
  };
}

export const userAlertsApi = {
  async listAlerts(): Promise<DisasterAlert[]> {
    const res = await apiClient.get('/api/user/alerts');
    const alerts = (res.data?.data?.alerts || []) as DisasterAlertDTO[];
    return alerts.map(mapDisasterAlert);
  },

  async getAlert(id: string): Promise<DisasterAlert> {
    const res = await apiClient.get(`/api/user/alerts/${id}`);
    return mapDisasterAlert(res.data.data.alert as DisasterAlertDTO);
  },
};
