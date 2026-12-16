import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { colors, fonts, radius, spacing, typography } from '@/theme';

/** − 14 + counter, as on the Create trip screen. */
export function Stepper({
  label,
  hint,
  value,
  min,
  max,
  onChange,
  error,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  error?: string | null;
}) {
  return (
    <View style={styles.block}>
      <View style={styles.stepperRow}>
        <View style={styles.flex}>
          <Text style={typography.bodyStrong}>{label}</Text>
          {hint ? <Text style={typography.caption}>{hint}</Text> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Fewer ${label.toLowerCase()}`}
          disabled={value <= min}
          onPress={() => onChange(value - 1)}
          style={[styles.stepButton, value <= min && styles.disabled]}
        >
          <Text style={styles.stepSign}>−</Text>
        </Pressable>
        <Text
          style={styles.stepValue}
          accessibilityLabel={`${label}: ${value}`}
        >
          {value}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`More ${label.toLowerCase()}`}
          disabled={value >= max}
          onPress={() => onChange(value + 1)}
          style={[styles.stepButton, value >= max && styles.disabled]}
        >
          <Text style={styles.stepSign}>+</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** A card row with a title, a note and a switch. */
export function SwitchRow({
  label,
  note,
  value,
  onChange,
  disabled,
}: {
  label: string;
  note?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.card, styles.switchRow]}>
      <View style={styles.flex}>
        <Text style={typography.bodyStrong}>{label}</Text>
        {note ? <Text style={typography.caption}>{note}</Text> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.primary, false: colors.borderStrong }}
        thumbColor={colors.surface}
      />
    </View>
  );
}

/** Segmented tabs (Live / Drafts / Past, Requests / Riders). */
export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segments} accessibilityRole="tablist">
      {tabs.map(t => {
        const on = t.value === value;
        return (
          <Pressable
            key={t.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(t.value)}
            style={[styles.segment, on && styles.segmentOn]}
          >
            <Text style={[styles.segmentLabel, on && styles.segmentLabelOn]}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A tappable row: label on the left, value and chevron on the right. */
export function ListRow({
  label,
  value,
  onPress,
  tone,
}: {
  label: string;
  value?: string;
  onPress?: () => void;
  tone?: string;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}
    >
      <Text style={[typography.body, styles.flex]}>{label}</Text>
      {value ? (
        <Text style={[styles.listValue, tone ? { color: tone } : null]}>
          {value}
        </Text>
      ) : null}
      {onPress ? (
        <Icon name="chevron-right" size={18} color={colors.textFaint} />
      ) : null}
    </Pressable>
  );
}

/** Small number + label tile used on the organiser screens. */
export function StatTile({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={typography.label}>{label}</Text>
    </View>
  );
}

/** Coloured status badge (Live, Draft, Paid…). */
export function Badge({
  label,
  tone,
}: {
  label: string;
  tone: 'live' | 'muted' | 'accent';
}) {
  return <Text style={[styles.badge, badgeTones[tone]]}>{label}</Text>;
}

const badgeTones = StyleSheet.create({
  live: { backgroundColor: '#DDF3EF', color: colors.verified },
  muted: { backgroundColor: colors.divider, color: colors.textBody },
  accent: { backgroundColor: colors.primaryTint, color: colors.primaryDark },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { marginBottom: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
  },
  stepButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepSign: { fontSize: 20, fontFamily: fonts.semibold, color: colors.text },
  stepValue: {
    minWidth: 28,
    textAlign: 'center',
    fontFamily: fonts.headingBold,
    fontSize: 20,
    color: colors.text,
  },
  disabled: { opacity: 0.4 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  segments: {
    flexDirection: 'row',
    backgroundColor: colors.divider,
    borderRadius: 12,
    padding: 4,
  },
  segment: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOn: { backgroundColor: colors.surface },
  segmentLabel: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textMuted,
  },
  segmentLabelOn: { fontFamily: fonts.semibold, color: colors.text },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  listValue: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textMuted,
  },
  pressed: { opacity: 0.7 },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 12,
    gap: 2,
  },
  statValue: {
    fontFamily: fonts.headingBold,
    fontSize: 22,
    color: colors.text,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    overflow: 'hidden',
    fontSize: 12,
    fontFamily: fonts.semibold,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    fontFamily: fonts.regular,
    marginTop: spacing.xs,
  },
});
