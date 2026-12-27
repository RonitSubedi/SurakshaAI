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
  resendEmailVerification,
  resetPassword,
  sendEmailOtp,
  verifyEmail,
  verifyEmailOtp,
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
  resetPasswordSchema,
  sendEmailOtpSchema,
  verifyEmailOtpSchema,
  verifyEmailSchema,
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
  '/send-email-otp',
  emailOtpRateLimiter,
  validateBody(sendEmailOtpSchema),
  sendEmailOtp
);
router.post(
  '/verify-email-otp',
  emailOtpRateLimiter,
  validateBody(verifyEmailOtpSchema),
  verifyEmailOtp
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
