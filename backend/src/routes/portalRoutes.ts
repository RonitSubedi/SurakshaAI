import { Router } from 'express';
import { getPublicEmergencyInfo } from '../controllers/publicController';
import {
  deleteMyAvatar,
  getMyAvatar,
  updateMyPreferences,
  updateMyProfile,
  updateMySafetyStatus,
  uploadMyAvatar,
} from '../controllers/userController';
import { authenticate, authorizeRoles, requireVerificationStatus } from '../middleware/auth';
import { documentUpload } from '../middleware/upload';
import { validateBody } from '../middleware/validate';
import { serializeUser } from '../services/userSerializer';
import {
  updatePreferencesSchema,
  updateProfileSchema,
  updateSafetyStatusSchema,
} from '../validators/authValidators';

const router = Router();

// Open public emergency reference endpoint (accessible by Guests and unverified users)
router.get('/public/emergency-info', getPublicEmergencyInfo);

// Authenticated user profile, safety status, and preferences endpoints
router.get('/user/avatar', authenticate, authorizeRoles('user'), getMyAvatar);
router.post(
  '/user/avatar',
  authenticate,
  authorizeRoles('user'),
  documentUpload.single('photo'),
  uploadMyAvatar
);
router.delete('/user/avatar', authenticate, authorizeRoles('user'), deleteMyAvatar);
router.patch(
  '/user/profile',
  authenticate,
  authorizeRoles('user'),
  validateBody(updateProfileSchema),
  updateMyProfile
);
router.patch(
  '/user/safety-status',
  authenticate,
  authorizeRoles('user'),
  validateBody(updateSafetyStatusSchema),
  updateMySafetyStatus
);
router.patch(
  '/user/preferences',
  authenticate,
  authorizeRoles('user'),
  validateBody(updatePreferencesSchema),
  updateMyPreferences
);

// Role-gated & verification-gated capability check endpoints (demonstrates server-side RBAC)
router.get(
  '/user/verified-profile',
  authenticate,
  authorizeRoles('user'),
  requireVerificationStatus('approved'),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: 'Verified User Portal access confirmed.',
      data: { user: serializeUser(req.authUser!) },
    });
  }
);

router.get(
  '/rescuer/verified-portal',
  authenticate,
  authorizeRoles('rescuer'),
  requireVerificationStatus('approved'),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: 'Verified Rescuer Portal access confirmed.',
      data: { user: serializeUser(req.authUser!) },
    });
  }
);

export default router;
