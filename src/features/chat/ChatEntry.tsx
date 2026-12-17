import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { colors, fonts, radius, typography } from '@/theme';

/** Purple pill with an unread count. Renders nothing for 0. */
export function UnreadBadge({ count }: { count: number | undefined }) {
  if (!count) {
    return null;
  }
  return (
    <View style={styles.badge} accessibilityLabel={`${count} unread`}>
      <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

/** Round chat icon button with an unread count, for headers and cards. */
export function ChatIconButton({
  label,
  unread,
  onPress,
  disabled,
  size = 40,
}: {
  label: string;
  unread?: number;
  onPress: () => void;
  disabled?: boolean;
  size?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `${label}, ${unread} unread` : label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: size, borderRadius: size / 2 },
        (pressed || disabled) && styles.pressed,
      ]}
    >
      <Icon name="chat" size={Math.round(size * 0.5)} color={colors.primary} />
      {unread ? (
        <View style={styles.iconBadge}>
          <UnreadBadge count={unread} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** Card that opens a trip's chat (or its announcements). */
export function ChatEntry({
  title,
  note,
  unread,
  onPress,
}: {
  title: string;
  note: string;
  unread?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `${title}, ${unread} unread` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Icon name="chat" size={20} color={colors.primary} />
      </View>
      <View style={styles.text}>
        <Text style={typography.bodyStrong}>{title}</Text>
        <Text style={typography.caption}>{note}</Text>
      </View>
      <UnreadBadge count={unread} />
      <Icon name="chevron-right" size={18} color={colors.textFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: 14,
  },
  pressed: { opacity: 0.85 },
  iconButton: {
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadge: { position: 'absolute', top: -4, right: -6 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.onDark },
});
