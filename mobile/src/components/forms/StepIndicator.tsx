import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BrandColors } from '@/constants/theme';

interface StepIndicatorProps {
  steps: string[];
  currentStep: number; // 0-indexed
}

export function StepIndicator({ steps, currentStep }: StepIndicatorProps) {
  return (
    <View style={styles.container}>
      <View style={styles.barRow}>
        {steps.map((label, idx) => {
          const active = idx === currentStep;
          const completed = idx < currentStep;
          return (
            <View key={label} style={styles.stepItem}>
              <View
                style={[
                  styles.circle,
                  completed && styles.circleCompleted,
                  active && styles.circleActive,
                ]}
              >
                <Text
                  style={[
                    styles.circleText,
                    (active || completed) && styles.circleTextLight,
                  ]}
                >
                  {completed ? '✓' : String(idx + 1)}
                </Text>
              </View>
              <Text
                style={[styles.stepLabel, active && styles.stepLabelActive]}
                numberOfLines={1}
              >
                {label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 18,
  },
  barRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  stepItem: {
    flex: 1,
    alignItems: 'center',
  },
  circle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  circleActive: {
    backgroundColor: BrandColors.primaryNavy,
  },
  circleCompleted: {
    backgroundColor: BrandColors.sensorTeal,
  },
  circleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  circleTextLight: {
    color: '#FFFFFF',
  },
  stepLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  stepLabelActive: {
    color: BrandColors.primaryNavy,
    fontWeight: '800',
  },
});
