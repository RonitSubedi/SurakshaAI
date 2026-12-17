import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BrandColors } from '@/constants/theme';

interface FormFieldProps extends TextInputProps {
  label: string;
  required?: boolean;
  error?: string;
  rightElement?: React.ReactNode;
  iconName?: keyof typeof Ionicons.glyphMap;
}

export function FormField({
  label,
  required,
  error,
  rightElement,
  iconName,
  style,
  ...inputProps
}: FormFieldProps) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.requiredMark}> *</Text> : null}
        </Text>
      </View>

      <View style={[styles.inputBox, error ? styles.inputBoxError : null]}>
        {iconName ? (
          <Ionicons
            name={iconName}
            size={18}
            color="#64748B"
            style={styles.leftIcon}
          />
        ) : null}
        <TextInput
          style={[styles.input, style]}
          placeholderTextColor="#94A3B8"
          {...inputProps}
        />
        {rightElement}
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

interface PasswordFieldProps extends Omit<FormFieldProps, 'secureTextEntry' | 'rightElement'> {
  visible: boolean;
  onToggleVisible: () => void;
}

export function PasswordField({
  visible,
  onToggleVisible,
  ...props
}: PasswordFieldProps) {
  return (
    <FormField
      {...props}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      rightElement={
        <TouchableOpacity
          onPress={onToggleVisible}
          style={styles.toggleBtn}
          accessibilityLabel={visible ? 'Hide password' : 'Show password'}
        >
          <Ionicons
            name={visible ? 'eye-off-outline' : 'eye-outline'}
            size={19}
            color={BrandColors.sensorTeal}
          />
          <Text style={styles.toggleText}>{visible ? 'Hide' : 'Show'}</Text>
        </TouchableOpacity>
      }
    />
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 12,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  requiredMark: {
    color: BrandColors.alertOrange,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  inputBoxError: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
  },
  leftIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    color: BrandColors.primaryNavy,
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 10,
    paddingVertical: 8,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.sensorTeal,
  },
  errorText: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '600',
    color: '#DC2626',
  },
});
