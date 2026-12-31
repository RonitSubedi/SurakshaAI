import { Router } from 'express';
import {
  changePassword,
  forgotPassword,
  getCurrentUser,
  login,
  logout,
  refreshSession,
  registerRescuer,
  registerUser,
  resendAccountVerification,
  resendEmailVerification,
  resendRegistrationOtp,
  resetPassword,
  verifyEmail,
  verifyRegistrationOtp,
  verifyResetOtp,
} from '../controllers/authController';
import { authenticate } from '../middleware/auth';
import {
  authRateLimiter,
  emailOtpRateLimiter,
  passwordResetRateLimiter,
  uploadRateLimiter,
} from '../middleware/rateLimiter';
import { documentUpload } from '../middleware/upload';
import { validateBody } from '../middleware/validate';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  logoutSchema,
  refreshTokenSchema,
  resendRegistrationOtpSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyRegistrationOtpSchema,
  verifyResetOtpSchema,
} from '../validators/authValidators';

const router = Router();

router.post(
  '/register/user',
  uploadRateLimiter,
  documentUpload.fields([
    { name: 'citizenshipFront', maxCount: 1 },
    { name: 'citizenshipBack', maxCount: 1 },
  ]),
  registerUser
);

router.post(
  '/register/rescuer',
  uploadRateLimiter,
  documentUpload.fields([
    { name: 'citizenshipFront', maxCount: 1 },
    { name: 'citizenshipBack', maxCount: 1 },
    { name: 'employeeIdCard', maxCount: 1 },
    { name: 'professionalCertificate', maxCount: 1 },
  ]),
  registerRescuer
);

router.post(
  '/verify-registration-otp',
  emailOtpRateLimiter,
  validateBody(verifyRegistrationOtpSchema),
  verifyRegistrationOtp
);
router.post(
  '/resend-registration-otp',
  emailOtpRateLimiter,
  validateBody(resendRegistrationOtpSchema),
  resendRegistrationOtp
);

router.post('/login', authRateLimiter, validateBody(loginSchema), login);
router.post('/refresh', authRateLimiter, validateBody(refreshTokenSchema), refreshSession);
router.post('/logout', authenticate, validateBody(logoutSchema), logout);
router.get('/me', authenticate, getCurrentUser);

router.post(
  '/forgot-password',
  passwordResetRateLimiter,
  validateBody(forgotPasswordSchema),
  forgotPassword
);
router.post(
  '/verify-reset-otp',
  passwordResetRateLimiter,
  validateBody(verifyResetOtpSchema),
  verifyResetOtp
);
router.post(
  '/reset-password',
  passwordResetRateLimiter,
  validateBody(resetPasswordSchema),
  resetPassword
);
router.post(
  '/verify-email',
  authRateLimiter,
  validateBody(verifyEmailSchema),
  verifyEmail
);
router.post(
  '/resend-account-verification',
  emailOtpRateLimiter,
  validateBody(resendRegistrationOtpSchema),
  resendAccountVerification
);
router.post(
  '/resend-verification',
  authRateLimiter,
  authenticate,
  resendEmailVerification
);
router.post(
  '/change-password',
  authRateLimiter,
  authenticate,
  validateBody(changePasswordSchema),
  changePassword
);

export default router;
