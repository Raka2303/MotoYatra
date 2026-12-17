import RNDateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, spacing, typography } from '@/theme';

type Props = {
  label: string;
  /** YYYY-MM-DD, or '' when not picked yet. */
  value: string;
  onChange: (iso: string) => void;
  minimumDate?: Date;
  error?: string | null;
};

const display = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function toIsoDate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function fromIsoDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return null;
  }
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  error,
}: Props) {
  const date = fromIsoDate(value);
  const shown = date ?? minimumDate ?? new Date();

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      {Platform.OS === 'ios' ? (
        <View style={[styles.field, !!error && styles.fieldError]}>
          <RNDateTimePicker
            accessibilityLabel={label}
            value={shown}
            mode="date"
            display="compact"
            minimumDate={minimumDate}
            accentColor={colors.primary}
            onChange={(_e, d) => d && onChange(toIsoDate(d))}
          />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${
            date ? display.format(date) : 'not set'
          }`}
          onPress={() =>
            DateTimePickerAndroid.open({
              value: shown,
              mode: 'date',
              minimumDate,
              onChange: (event, d) => {
                if (event.type === 'set' && d) {
                  onChange(toIsoDate(d));
                }
              },
            })
          }
          style={[styles.field, !!error && styles.fieldError]}
        >
          <Text style={[styles.value, !date && styles.placeholder]}>
            {date ? display.format(date) : 'Pick a date'}
          </Text>
        </Pressable>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, marginBottom: spacing.md },
  label: { ...typography.label, fontSize: 13, marginBottom: 6 },
  field: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
  },
  fieldError: { borderColor: colors.danger },
  value: { fontSize: 15, fontFamily: fonts.regular, color: colors.text },
  placeholder: { color: colors.textMuted },
  error: {
    color: colors.danger,
    fontSize: 13,
    fontFamily: fonts.regular,
    marginTop: spacing.xs,
  },
});
