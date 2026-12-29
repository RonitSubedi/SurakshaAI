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

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, 'Full name must be at least 2 characters.')
  .max(120, 'Full name is too long.')
  .regex(/^[A-Za-z]+(?: [A-Za-z]+)*$/, 'Full name can contain letters and spaces only.');

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, 'Phone number can contain numbers only.')
  .regex(/^9[678]\d{8}$/, 'Enter a valid 10-digit Nepalese mobile number.');

export const addressPartSchema = (label: string) =>
  z
    .string()
    .trim()
    .min(2, `${label} is required.`)
    .max(120, `${label} is too long.`)
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9\s,./#()-]{1,118}$/,
      `${label} contains invalid characters.`
    )
    .regex(/[A-Za-z]/, `${label} must include letters.`);

const organizationSchema = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(2, `${label} is required.`)
    .max(max, `${label} is too long.`)
    .regex(/^[A-Za-z0-9][A-Za-z0-9 &.,'()/-]*$/, `${label} contains invalid characters.`)
    .regex(/[A-Za-z]/, `${label} must include letters.`);

function isValidDateOfBirth(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return false;
  }
  if (year < 1900) return false;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return date.getTime() <= todayUtc;
}

const dateOfBirthSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be in YYYY-MM-DD format.')
  .refine(isValidDateOfBirth, 'Enter a valid date of birth that is not in the future.');

const baseRegistrationFields = {
  fullName: fullNameSchema,
  email: z
    .string()
    .trim()
    .max(254, 'Email address is too long.')
    .email('Please provide a valid email address.')
    .toLowerCase(),
  phone: phoneSchema,
  dateOfBirth: dateOfBirthSchema,
  province: addressPartSchema('Province'),
  district: addressPartSchema('District'),
  municipality: addressPartSchema('Municipality'),
  password: passwordSchema,
  confirmPassword: z.string(),
  emailVerificationToken: z
    .string({ required_error: 'Verify your email before completing registration.' })
    .trim()
    .min(20, 'Verify your email before completing registration.'),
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
    organizationName: organizationSchema('Organization name', 150),
    organizationType: organizationSchema('Organization type', 100),
    designation: organizationSchema('Designation', 100),
    employeeId: z
      .string()
      .trim()
      .max(60)
      .regex(
        /^[A-Za-z0-9][A-Za-z0-9/-]{1,59}$/,
        'Employee ID can contain letters, numbers, hyphens, and slashes only.'
      )
      .optional()
      .or(z.literal('')),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(3, 'Please enter your email address or phone number.')
    .max(254, 'Email address or phone number is too long.'),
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

export const sendEmailOtpSchema = z.object({
  email: z.string().trim().max(254, 'Email address is too long.').email('Please enter a valid email address.').toLowerCase(),
});

export const verifyEmailOtpSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
});

export const verifyEmailSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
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
  fullName: fullNameSchema.optional(),
  phone: phoneSchema.optional(),
  address: z
    .object({
      province: addressPartSchema('Province'),
      district: addressPartSchema('District'),
      municipality: addressPartSchema('Municipality'),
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
