/**
 * Suraksha AI Design System Theme & Colors
 * Brand Color Palette extracted from official emblem:
 * - Primary Navy: #0B2D48 (Headers, Title, Primary Text)
 * - Alert Orange: #F36F21 (AI Highlights, Critical Badges, Call To Action)
 * - Sensor Teal: #0097B2 (Verified Status, Sensors, Accents)
 * - Clean Surface: #FFFFFF & #F8FAFC
 */

import '@/global.css';
import { Platform } from 'react-native';

export const BrandColors = {
  primaryNavy: '#0B2D48',
  alertOrange: '#F36F21',
  sensorTeal: '#0097B2',
  surfaceLight: '#FFFFFF',
  surfaceCard: '#F8FAFC',
  borderLight: '#E2E8F0',
  textPrimary: '#0B2D48',
  textSecondary: '#64748B',
  emergencyRed: '#DC2626',
} as const;

/** Shared look for the citizen dashboard. Quiet paper background, plain type, emergency red only for SOS. */
export const Dash = {
  bg: '#F6F5F2',
  surface: '#FFFFFF',
  text: '#1C1917',
  muted: '#57534E',
  faint: '#A8A29E',
  line: '#E7E5E4',
  red: '#B42318',
  redSoft: '#FEF2F2',
  green: '#166534',
  greenSoft: '#F0FDF4',
  orange: '#C2410C',
  orangeSoft: '#FFF7ED',
} as const;

export const Colors = {
  light: {
    text: '#0B2D48',
    background: '#FFFFFF',
    backgroundElement: '#F8FAFC',
    backgroundSelected: '#E2E8F0',
    textSecondary: '#64748B',
    primary: '#0B2D48',
    tint: '#0097B2',
    accent: '#F36F21',
  },
  dark: {
    text: '#F8FAFC',
    background: '#0B2D48',
    backgroundElement: '#133B5C',
    backgroundSelected: '#1C4A70',
    textSecondary: '#94A3B8',
    primary: '#0097B2',
    tint: '#0097B2',
    accent: '#F36F21',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
