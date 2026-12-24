import { Router } from 'express';
import {
  createAdminAlert,
  getPublishedAlert,
  listAdminAlerts,
  listPublishedAlerts,
  updateAdminAlert,
} from '../controllers/alertController';
import {
  authenticate,
  authorizeRoles,
  requireVerificationStatus,
} from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  createDisasterAlertSchema,
  updateDisasterAlertSchema,
} from '../validators/alertValidators';

const router = Router();

const verifiedUser = [
  authenticate,
  authorizeRoles('user'),
  requireVerificationStatus('approved'),
] as const;

const adminOnly = [authenticate, authorizeRoles('admin')] as const;

router.get('/user/alerts', ...verifiedUser, listPublishedAlerts);
router.get('/user/alerts/:id', ...verifiedUser, getPublishedAlert);

router.get('/admin/alerts', ...adminOnly, listAdminAlerts);
router.post(
  '/admin/alerts',
  ...adminOnly,
  validateBody(createDisasterAlertSchema),
  createAdminAlert
);
router.patch(
  '/admin/alerts/:id',
  ...adminOnly,
  validateBody(updateDisasterAlertSchema),
  updateAdminAlert
);

export default router;
