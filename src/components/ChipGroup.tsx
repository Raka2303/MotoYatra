import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, spacing, typography } from '@/theme';

type Props<T extends string> = {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  error?: string | null;
};

/** A single-choice row of chips, styled like the Discover filters. */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
}: Props<T>) {
  return (
    <View
      style={styles.wrapper}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {options.map(o => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChange(o.value)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text
                style={[styles.chipLabel, selected && styles.chipLabelSelected]}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: spacing.md },
  label: { ...typography.label, fontSize: 13, marginBottom: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipLabel: { fontSize: 14, fontFamily: fonts.medium, color: colors.text },
  chipLabelSelected: { color: colors.primaryText },
  error: {
    color: colors.danger,
    fontSize: 13,
    fontFamily: fonts.regular,
    marginTop: spacing.xs,
  },
});

type MultiProps = {
  label: string;
  options: string[];
  value: string[];
  onChange: (value: string[]) => void;
};

/** Toggle chips: each one is on or off (the "What's included" list). */
export function MultiChipGroup({
  label,
  options,
  value,
  onChange,
}: MultiProps) {
  return (
    <View style={styles.wrapper} accessibilityLabel={label}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {options.map(o => {
          const on = value.includes(o);
          return (
            <Pressable
              key={o}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() =>
                onChange(on ? value.filter(v => v !== o) : [...value, o])
              }
              style={[styles.chip, on && multiStyles.chipOn]}
            >
              <Text style={[styles.chipLabel, on && multiStyles.labelOn]}>
                {o}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const multiStyles = StyleSheet.create({
  chipOn: { backgroundColor: colors.primaryTint, borderColor: colors.primary },
  labelOn: { color: colors.primaryDark, fontFamily: fonts.semibold },
});
