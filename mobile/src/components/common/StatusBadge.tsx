import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AccountStatus, UserRole, VerificationStatus } from '@/types/auth';

export function VerificationBadge({
  status,
}: {
  status: VerificationStatus;
}) {
  const config: Record<
    VerificationStatus,
    { label: string; bg: string; fg: string; icon: keyof typeof Ionicons.glyphMap }
  > = {
    approved: {
      label: 'Verified',
      bg: '#DCFCE7',
      fg: '#15803D',
      icon: 'shield-checkmark',
    },
    pending: {
      label: 'Pending Review',
      bg: '#FEF3C7',
      fg: '#B45309',
      icon: 'time',
    },
    rejected: {
      label: 'Rejected',
      bg: '#FEE2E2',
      fg: '#B91C1C',
      icon: 'close-circle',
    },
    resubmission_required: {
      label: 'Resubmission Required',
      bg: '#FFEDD5',
      fg: '#C2410C',
      icon: 'refresh-circle',
    },
  };

  const item = config[status];
  return (
    <View style={[styles.badge, { backgroundColor: item.bg }]}>
      <Ionicons name={item.icon} size={13} color={item.fg} />
      <Text style={[styles.badgeText, { color: item.fg }]}>{item.label}</Text>
    </View>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const config: Record<UserRole, { label: string; bg: string; fg: string }> = {
    user: { label: 'Citizen User', bg: '#E0F2FE', fg: '#0369A1' },
    rescuer: { label: 'Rescuer', bg: '#FFF7ED', fg: '#C2410C' },
    admin: { label: 'Administrator', bg: '#EDE9FE', fg: '#6D28D9' },
  };
  const item = config[role];
  return (
    <View style={[styles.badge, { backgroundColor: item.bg }]}>
      <Text style={[styles.badgeText, { color: item.fg }]}>{item.label}</Text>
    </View>
  );
}

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  const active = status === 'active';
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: active ? '#DCFCE7' : '#FEE2E2' },
      ]}
    >
      <Text
        style={[
          styles.badgeText,
          { color: active ? '#15803D' : '#B91C1C' },
        ]}
      >
        {active ? 'Active' : 'Suspended'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
