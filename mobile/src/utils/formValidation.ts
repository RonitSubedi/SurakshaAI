const NAME_PATTERN = /^[A-Za-z]+(?: [A-Za-z]+)*$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^9[678]\d{8}$/;
const ADDRESS_PATTERN = /^[A-Za-z0-9][A-Za-z0-9\s,./#()-]{1,118}$/;
const ORG_PATTERN = /^[A-Za-z0-9][A-Za-z0-9\s&.,'()-]{1,148}$/;
const EMPLOYEE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9/-]{1,59}$/;

export function sanitizeFullName(value: string): string {
  return value.replace(/[^A-Za-z ]/g, '').replace(/ {2,}/g, ' ');
}

export function sanitizePhone(value: string): string {
  return value.replace(/\D/g, '').slice(0, 10);
}

export function sanitizeEmail(value: string): string {
  return value.replace(/\s/g, '');
}

export function sanitizeOtp(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

export function sanitizeAddress(value: string): string {
  return value.replace(/[^A-Za-z0-9\s,./#()-]/g, '');
}

export function sanitizeOrganizationName(value: string): string {
  return value.replace(/[^A-Za-z0-9\s&.,'()-]/g, '');
}

export function sanitizeEmployeeId(value: string): string {
  return value.replace(/[^A-Za-z0-9/-]/g, '').slice(0, 60);
}

export function sanitizeDateOfBirth(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function validateFullName(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 2) return 'Enter your full name using letters only.';
  if (!NAME_PATTERN.test(trimmed)) {
    return 'Full name can contain letters and spaces only.';
  }
  return null;
}

export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter your email address.';
  if (!EMAIL_PATTERN.test(trimmed)) return 'Enter a valid email address.';
  return null;
}

export function validatePhone(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter your 10-digit mobile number.';
  if (!PHONE_PATTERN.test(trimmed)) {
    return 'Phone number must be 10 digits and start with 96, 97, or 98.';
  }
  return null;
}

export function validateDateOfBirth(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return 'Select a valid date of birth.';
  }
  const [year, month, day] = trimmed.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return 'Enter a real calendar date.';
  }
  if (year < 1900) return 'Enter a valid date of birth.';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (date.getTime() > today.getTime()) {
    return 'Date of birth cannot be in the future.';
  }
  return null;
}

export function validateAddressPart(value: string, label: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 2) return `${label} is required.`;
  if (!ADDRESS_PATTERN.test(trimmed)) {
    return `${label} contains invalid characters.`;
  }
  return null;
}

export function validateOrganizationName(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 2) return 'Organization name is required.';
  if (!ORG_PATTERN.test(trimmed)) {
    return 'Organization name contains invalid characters.';
  }
  return null;
}

export function validateEmployeeId(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!EMPLOYEE_ID_PATTERN.test(trimmed)) {
    return 'Employee ID can contain letters, numbers, hyphens, and slashes only.';
  }
  return null;
}

export function liveNameError(value: string): string | undefined {
  if (!value) return undefined;
  return validateFullName(value) || undefined;
}

export function liveEmailError(value: string): string | undefined {
  if (!value) return undefined;
  if (value.includes('@') || value.length > 5) {
    return validateEmail(value) || undefined;
  }
  return undefined;
}

export function livePhoneError(value: string): string | undefined {
  if (!value) return undefined;
  if (value.length < 10) return 'Phone number must be 10 digits.';
  return validatePhone(value) || undefined;
}

export function liveDateOfBirthError(value: string): string | undefined {
  if (!value) return undefined;
  if (value.length < 10) return 'Select a valid date of birth.';
  return validateDateOfBirth(value) || undefined;
}
