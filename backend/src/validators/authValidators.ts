import { z } from 'zod';

const booleanFromForm = z.union([
  z.boolean(),
  z.enum(['true', 'false']).transform((val) => val === 'true'),
]);

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(100, 'Password is too long.')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
  .regex(/[0-9]/, 'Password must contain at least one number.');

const nepaliPhoneRegex = /^(\+977[-\s]?)?(9[678]\d{8}|0\d{1,2}[-\s]?\d{6,7})$/;
const generalPhoneRegex = /^[+\d][\d\s-]{7,18}$/;

const baseRegistrationFields = {
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(120, 'Full name is too long.'),
  email: z
    .string()
    .trim()
    .email('Please provide a valid email address.')
    .toLowerCase(),
  phone: z
    .string()
    .trim()
    .refine(
      (val) => nepaliPhoneRegex.test(val) || generalPhoneRegex.test(val),
      'Please enter a valid phone number.'
    ),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be in YYYY-MM-DD format.'),
  province: z.string().trim().min(2, 'Province is required.'),
  district: z.string().trim().min(2, 'District is required.'),
  municipality: z.string().trim().min(2, 'Municipality is required.'),
  password: passwordSchema,
  confirmPassword: z.string(),
  termsAccepted: booleanFromForm.refine((val) => val === true, {
    message: 'You must accept the Terms and Conditions.',
  }),
  privacyAccepted: booleanFromForm.refine((val) => val === true, {
    message: 'You must accept the Privacy Notice.',
  }),
  identityConsentAccepted: booleanFromForm.refine((val) => val === true, {
    message: 'You must provide Identity Verification Consent.',
  }),
};

export const userRegistrationSchema = z
  .object(baseRegistrationFields)
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const rescuerRegistrationSchema = z
  .object({
    ...baseRegistrationFields,
    organizationName: z
      .string()
      .trim()
      .min(2, 'Organization name is required.')
      .max(150),
    organizationType: z
      .string()
      .trim()
      .min(2, 'Organization type is required.')
      .max(100),
    designation: z
      .string()
      .trim()
      .min(2, 'Designation is required.')
      .max(100),
    employeeId: z
      .string()
      .trim()
      .max(60)
      .optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(3, 'Please enter your email address or phone number.'),
  password: z.string().min(1, 'Password is required.'),
  deviceInfo: z.string().trim().max(150).optional(),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(10, 'Refresh token is required.'),
});

export const logoutSchema = z.object({
  refreshToken: z.string().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
});

const resetPasswordStrength = z
  .string()
  .min(12, 'Password must be at least 12 characters long.')
  .max(100, 'Password is too long.')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
  .regex(/[0-9]/, 'Password must contain at least one number.');

export const verifyResetOtpSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
});

export const resetPasswordSchema = z
  .object({
    email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
    resetToken: z.string().trim().min(20, 'Reset session is missing. Verify the code again.'),
    newPassword: resetPasswordStrength,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const verifyEmailSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
  code: z.string().trim().min(6, '6-digit verification code is required.'),
});

export const adminDecisionReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Please provide a clear reason (at least 5 characters).')
    .max(500, 'Reason cannot exceed 500 characters.'),
});

export const adminAccountStatusSchema = z.object({
  accountStatus: z.enum(['active', 'suspended']),
  reason: z.string().trim().max(300).optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  });

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(120, 'Full name is too long.')
    .optional(),
  phone: z
    .string()
    .trim()
    .refine(
      (val) => nepaliPhoneRegex.test(val) || generalPhoneRegex.test(val),
      'Please enter a valid phone number.'
    )
    .optional(),
  address: z
    .object({
      province: z.string().trim().min(2),
      district: z.string().trim().min(2),
      municipality: z.string().trim().min(2),
    })
    .optional(),
  avatarDataUrl: z
    .string()
    .max(600000, 'Profile image is too large.')
    .refine(
      (val) =>
        val === '' ||
        /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val),
      'Invalid profile image format.'
    )
    .optional(),
});

export const updateSafetyStatusSchema = z.object({
  safetyStatus: z.enum(['safe', 'not_safe', 'unknown']),
  locationNote: z.string().trim().max(250).optional(),
});

export const updatePreferencesSchema = z.object({
  disasterAlertsEnabled: z.boolean().optional(),
  sosUpdatesEnabled: z.boolean().optional(),
  rescuerMessagesEnabled: z.boolean().optional(),
  shareSafetyWithRescuers: z.boolean().optional(),
  shareLocationOnSos: z.boolean().optional(),
});
