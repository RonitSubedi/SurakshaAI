export type DisasterCategory =
  | 'Flood'
  | 'Earthquake'
  | 'Landslide'
  | 'Fire'
  | 'Heavy rainfall'
  | 'Storm'
  | 'Avalanche'
  | 'Other';

export type AlertSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type AlertStatus = 'Active' | 'Monitoring' | 'Resolved';

export interface DisasterAlert {
  id: string;
  title: string;
  type: DisasterCategory;
  severity: AlertSeverity;
  status: AlertStatus;
  affectedLocation: string;
  district: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
  issuedAt: string;
  approvedBy: string;
  description: string;
  safetyInstructions: string[];
  verificationStatus?: 'pending' | 'verified' | 'rejected';
}

export interface UserLocationSnapshot {
  latitude: number;
  longitude: number;
  label: string;
  source: 'gps' | 'district_fallback';
}
