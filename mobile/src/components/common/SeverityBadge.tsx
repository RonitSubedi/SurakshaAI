import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertSeverity } from '@/types/dashboard';

export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  const palette: Record<AlertSeverity, { bg: string; fg: string }> = {
    Low: { bg: '#DCFCE7', fg: '#15803D' },
    Medium: { bg: '#FEF3C7', fg: '#B45309' },
    High: { bg: '#FFEDD5', fg: '#C2410C' },
    Critical: { bg: '#FEE2E2', fg: '#DC2626' },
  };
  const style = palette[severity];
  return (
    <View style={[styles.badge, { backgroundColor: style.bg }]}>
      <Text style={[styles.text, { color: style.fg }]}>{severity}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  text: {
    fontSize: 11,
    fontWeight: '800',
  },
});
