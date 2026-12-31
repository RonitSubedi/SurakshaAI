import { IDisasterAlert } from '../models/DisasterAlert';

export interface DisasterAlertDTO {
  id: string;
  title: string;
  type: IDisasterAlert['category'];
  category: IDisasterAlert['category'];
  severity: IDisasterAlert['severity'];
  status: IDisasterAlert['status'];
  affectedLocation: string;
  district: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
  issuedAt: string;
  publishedAt: string | null;
  approvedBy: string;
  description: string;
  safetyInstructions: string[];
  publicationStatus: IDisasterAlert['publicationStatus'];
  verificationStatus: IDisasterAlert['verificationStatus'];
}

export function serializeAlert(alert: IDisasterAlert): DisasterAlertDTO {
  const issued = alert.publishedAt || alert.createdAt;
  return {
    id: alert._id.toString(),
    title: alert.title,
    type: alert.category,
    category: alert.category,
    severity: alert.severity,
    status: alert.status,
    affectedLocation: alert.affectedLocation,
    district: alert.district,
    latitude: alert.latitude,
    longitude: alert.longitude,
    radiusKm: alert.radiusKm,
    issuedAt: issued.toISOString(),
    publishedAt: alert.publishedAt ? alert.publishedAt.toISOString() : null,
    approvedBy: alert.approvedBy,
    description: alert.description,
    safetyInstructions: alert.safetyInstructions || [],
    publicationStatus: alert.publicationStatus,
    verificationStatus: alert.verificationStatus,
  };
}

export function isUserVisibleAlert(alert: IDisasterAlert): boolean {
  return (
    alert.publicationStatus === 'published' && alert.verificationStatus === 'verified'
  );
}
