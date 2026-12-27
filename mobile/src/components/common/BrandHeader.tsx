import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BrandColors } from '@/constants/theme';

interface BrandHeaderProps {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  rightAction?: {
    label: string;
    icon?: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    destructive?: boolean;
  };
}

export function BrandHeader({
  title,
  subtitle,
  onBack,
  rightAction,
}: BrandHeaderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        {onBack ? (
          <TouchableOpacity
            style={styles.backBtn}
            onPress={onBack}
            activeOpacity={0.75}
          >
            <Ionicons name="arrow-back" size={18} color={BrandColors.primaryNavy} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
        ) : (
          <Image
            source={require('@/assets/images/header-logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        )}

        {rightAction ? (
          <TouchableOpacity
            style={[
              styles.rightBtn,
              rightAction.destructive && styles.rightBtnDestructive,
            ]}
            onPress={rightAction.onPress}
            activeOpacity={0.75}
          >
            {rightAction.icon ? (
              <Ionicons
                name={rightAction.icon}
                size={16}
                color={rightAction.destructive ? '#DC2626' : BrandColors.primaryNavy}
              />
            ) : null}
            <Text
              style={[
                styles.rightText,
                rightAction.destructive && styles.rightTextDestructive,
              ]}
            >
              {rightAction.label}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {title ? (
        <View style={styles.titleBlock}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    marginBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: {
    width: 155,
    height: 36,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  backText: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  rightBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  rightBtnDestructive: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  rightText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  rightTextDestructive: {
    color: '#DC2626',
  },
  titleBlock: {
    marginTop: 12,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 18,
  },
});
