import { z } from 'zod';
import {
  ALERT_PUBLICATION_STATUSES,
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  ALERT_VERIFICATION_STATUSES,
  DISASTER_CATEGORIES,
} from '../models/DisasterAlert';

export const createDisasterAlertSchema = z.object({
  title: z.string().trim().min(4, 'Add a short title for this alert.').max(140),
  category: z.enum(DISASTER_CATEGORIES),
  severity: z.enum(ALERT_SEVERITIES),
  status: z.enum(ALERT_STATUSES).optional(),
  affectedLocation: z.string().trim().min(2).max(250),
  district: z.string().trim().min(2).max(80),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radiusKm: z.number().min(0).max(500).optional(),
  description: z.string().trim().min(8).max(2000),
  safetyInstructions: z.array(z.string().trim().min(1).max(300)).max(12).optional(),
  publicationStatus: z.enum(ALERT_PUBLICATION_STATUSES).optional(),
  verificationStatus: z.enum(ALERT_VERIFICATION_STATUSES).optional(),
});

export const updateDisasterAlertSchema = createDisasterAlertSchema.partial();
