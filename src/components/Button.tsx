import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
} from 'react-native';
import { colors, fonts, radius, spacing } from '@/theme';

type Props = Omit<PressableProps, 'children'> & {
  title: string;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
};

export function Button({
  title,
  loading,
  disabled,
  variant = 'primary',
  style,
  ...rest
}: Props) {
  const isDisabled = disabled || loading;
  const primary = variant === 'primary';
  const danger = variant === 'danger';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      style={state => [
        styles.base,
        primary ? styles.primary : styles.secondary,
        (isDisabled || state.pressed) && styles.dimmed,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator
          color={primary ? colors.primaryText : colors.primary}
        />
      ) : (
        <Text
          style={[
            styles.label,
            !primary && styles.secondaryLabel,
            danger && styles.dangerLabel,
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  primary: { backgroundColor: colors.primary },
  secondary: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  dimmed: { opacity: 0.6 },
  label: {
    color: colors.primaryText,
    fontSize: 16,
    fontFamily: fonts.semibold,
  },
  secondaryLabel: { color: colors.text },
  dangerLabel: { color: colors.danger },
});
