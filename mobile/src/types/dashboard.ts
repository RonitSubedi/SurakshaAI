import { PickedDocumentAsset } from './auth';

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

export interface SafeShelter {
  id: string;
  name: string;
  address: string;
  district: string;
  latitude: number;
  longitude: number;
  capacity: number;
  facilities: string[];
  confirmedBy: string;
  contactNote: string;
}

export interface EmergencyServicePin {
  id: string;
  name: string;
  category: 'Police' | 'Hospital' | 'Fire' | 'Rescue Hub';
  district: string;
  latitude: number;
  longitude: number;
}

export type ReportReviewStatus = 'Pending' | 'Under Review' | 'Verified' | 'Rejected';

export interface DisasterReportItem {
  id: string;
  type: DisasterCategory;
  title: string;
  description: string;
  location: string;
  latitude?: number;
  longitude?: number;
  /** gps = device location; area = profile district used because GPS was unavailable */
  locationSource: 'gps' | 'area';
  reportedAt: string;
  image?: PickedDocumentAsset | null;
  reviewStatus: ReportReviewStatus;
  /** True until a reports API exists. Never present this as delivered to responders. */
  savedLocally: boolean;
}

export type SosLifecycleStatus =
  | 'Pending'
  | 'Received'
  | 'Responder Assigned'
  | 'Resolved';

export interface SosRequest {
  id: string;
  emergencyType: DisasterCategory;
  description: string;
  locationText: string;
  latitude?: number;
  longitude?: number;
  status: SosLifecycleStatus;
  createdAt: string;
  assignedRescuer?: {
    name: string;
    organization: string;
    designation: string;
    badgeVerified: boolean;
  };
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'rescuer' | 'system';
  text: string;
  timestamp: string;
  status: 'Sent' | 'Delivered' | 'Read';
}

export interface AppNotification {
  id: string;
  category: 'Alert' | 'SOS' | 'Rescuer' | 'Report' | 'Safety';
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
  targetRoute?: string;
}

export interface WeatherSnapshot {
  available: boolean;
  temperatureC?: number;
  windKmh?: number;
  conditionLabel: string;
  locationLabel: string;
}

export interface UserLocationSnapshot {
  latitude: number;
  longitude: number;
  label: string;
  source: 'gps' | 'district_fallback';
}
