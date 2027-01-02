// Keep these rules in sync with backend/src/validators/authValidators.ts.
const NAME_PATTERN = /^[A-Za-z]+(?: [A-Za-z]+)*$/;
const NAME_RULE_MESSAGE = 'Full name can contain letters and spaces only.';
const EMAIL_PATTERN =
  /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9-]*\.)+[A-Z]{2,}$/i;
const PHONE_PATTERN = /^9[678]\d{8}$/;
const ORG_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 &.,'()/-]*$/;

export interface FilteredInput {
  value: string;
  error: string;
}

export function sanitizeFullName(value: string): string {
  return value
    .replace(/[^A-Za-z ]/g, '')
    .replace(/ {2,}/g, ' ')
    .replace(/^ /, '')
    .slice(0, 120);
}

export function validateFullName(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 2) return 'Enter your full name using letters only.';
  if (trimmed.length > 120) return 'Full name is too long.';
  if (!NAME_PATTERN.test(trimmed)) return NAME_RULE_MESSAGE;
  return null;
}

export function filterFullNameInput(value: string): { name: string; error: string } {
  return {
    name: sanitizeFullName(value),
    error: /[^A-Za-z ]/.test(value) ? NAME_RULE_MESSAGE : '',
  };
}

export function sanitizeEmail(value: string): string {
  return value.replace(/[^A-Za-z0-9._+'@-]/g, '').slice(0, 254);
}

export function filterEmailInput(value: string): FilteredInput {
  return {
    value: sanitizeEmail(value),
    error: /[^A-Za-z0-9._+'@\-\s]/.test(value)
      ? 'That character is not allowed in an email address.'
      : '',
  };
}

export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter your email address.';
  if (trimmed.length > 254 || !EMAIL_PATTERN.test(trimmed)) {
    return 'Enter a valid email address (e.g. name@example.com).';
  }
  return null;
}

// Older accounts and pasted numbers may include the +977 country code.
export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits.length === 13 && digits.startsWith('977') ? digits.slice(3) : digits;
}

export function filterPhoneInput(value: string): FilteredInput {
  const digits = normalizePhone(value);
  let error = '';
  if (/[^\d\s-]/.test(value.replace(/^\+977/, ''))) {
    error = 'Phone number can contain numbers only.';
  } else if (digits.length > 10) {
    error = 'Phone number can have only 10 digits.';
  } else if (digits.length >= 2 && !/^9[678]/.test(digits)) {
    error = 'Phone number must start with 96, 97, or 98.';
  } else if (digits.length === 1 && digits !== '9') {
    error = 'Phone number must start with 96, 97, or 98.';
  }
  return { value: digits.slice(0, 10), error };
}

export function validatePhone(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter your 10-digit mobile number.';
  if (!/^\d+$/.test(trimmed)) return 'Phone number can contain numbers only.';
  if (!PHONE_PATTERN.test(trimmed)) {
    return 'Phone number must be 10 digits and start with 96, 97, or 98.';
  }
  return null;
}

export function validateDateOfBirth(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return 'Use YYYY-MM-DD format (e.g. 1999-05-14).';
  }
  const [year, month, day] = trimmed.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (year < 1900) return 'Enter a valid date of birth.';
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return 'Enter a real calendar date.';
  }
  if (date.getTime() > Date.now()) {
    return 'Date of birth cannot be in the future. Use the AD (English) date.';
  }
  return null;
}

export function filterDateOfBirthInput(value: string): FilteredInput {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  const formatted = [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6)]
    .filter(Boolean)
    .join('-');
  let error = '';
  if (/[^\d-]/.test(value)) error = 'Date of birth can contain numbers only.';
  else if (digits.length === 8) error = validateDateOfBirth(formatted) || '';
  return { value: formatted, error };
}

export function validateOrganizationName(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 2) return 'Organization name is required.';
  if (trimmed.length > 150) return 'Organization name is too long.';
  if (!ORG_PATTERN.test(trimmed)) return 'Organization name contains invalid characters.';
  if (!/[A-Za-z]/.test(trimmed)) return 'Organization name must include letters.';
  return null;
}

export function filterOrganizationNameInput(value: string): FilteredInput {
  const clean = value
    .replace(/[^A-Za-z0-9 &.,'()/-]/g, '')
    .replace(/ {2,}/g, ' ')
    .replace(/^[^A-Za-z0-9]+/, '')
    .slice(0, 150);
  return {
    value: clean,
    error: /[^A-Za-z0-9 &.,'()/-]/.test(value)
      ? "Organization name can contain letters, numbers, and & . , ' ( ) / - only."
      : '',
  };
}

export function sanitizeOtp(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

export function validatePassword(value: string, minLength = 8): string | null {
  if (!value) return 'Enter a password.';
  if (value.length > 100) return 'Password cannot be longer than 100 characters.';
  if (value.length < minLength || !/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return `Minimum ${minLength} characters with at least one letter and one number.`;
  }
  return null;
}

export function validateConfirmPassword(password: string, confirm: string): string | null {
  if (!confirm) return 'Re-enter your password.';
  return password === confirm ? null : 'Passwords do not match.';
}

export function validatePasswordChange(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!currentPassword) errors.currentPassword = 'Enter your current password.';
  const passwordError = validatePassword(newPassword);
  if (passwordError) errors.newPassword = passwordError;
  const confirmError = validateConfirmPassword(newPassword, confirmPassword);
  if (confirmError) errors.confirmPassword = confirmError;
  return errors;
}

export function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

// Sign-in stays lenient so accounts created before the stricter rules can still log in.
export function validateLoginIdentifier(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter your email address or phone number.';
  if (/^[+\d][\d\s-]*$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    return digits.length >= 7 && digits.length <= 15
      ? null
      : 'Enter a valid phone number.';
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
    ? null
    : 'Enter a valid email address or phone number.';
}
