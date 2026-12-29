import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Icon } from '@/components/Icon';
import { selectUser } from '@/features/auth/authSlice';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing } from '@/theme';
import {
  DEFAULT_PREFS,
  type NotificationPrefs,
  useNotificationPrefsQuery,
  useSetNotificationPrefMutation,
} from './api';
import { push } from './push';

type Setting = { key: keyof NotificationPrefs; label: string; note: string };

const GROUPS: { title: string; rows: Setting[] }[] = [
  {
    title: 'TRIPS & PAYMENTS',
    rows: [
      {
        key: 'trip_updates',
        label: 'Trip updates',
        note: 'Join requests, approvals, payments, cancellations and refunds',
      },
      {
        key: 'payment_reminders',
        label: 'Payment reminders',
        note: 'Reminds you before your 24-hour window to pay ends',
      },
      {
        key: 'announcements',
        label: 'Announcements',
        note: 'Messages the organiser sends to all riders',
      },
    ],
  },
  {
    title: 'CHAT',
    rows: [
      {
        key: 'group_messages',
        label: 'Group chat messages',
        note: 'New messages in your trips’ group chats',
      },
      {
        key: 'private_messages',
        label: 'Private messages & chat requests',
        note: 'Messages from organisers and riders, and new chat requests',
      },
    ],
  },
];

/** Whether the phone lets the app show notifications, checked again on return from settings. */
function usePhoneAllowsNotifications(): boolean | null {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const check = useCallback(() => {
    if (!push.isAvailable()) {
      setAllowed(null);
      return;
    }
    push
      .hasPermission()
      .then(setAllowed)
      .catch(() => setAllowed(null));
  }, []);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        check();
      }
    });
    return () => sub.remove();
  }, [check]);
  return allowed;
}

/** Profile → Notifications: which push notifications to get on this phone. */
export function NotificationSettingsScreen() {
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: prefs = DEFAULT_PREFS, error } =
    useNotificationPrefsQuery(userId);
  const [setPref, saving] = useSetNotificationPrefMutation();
  const phoneAllows = usePhoneAllowsNotifications();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {phoneAllows === false ? (
        <View style={styles.offCard} testID="phone-off-card">
          <View style={styles.offTop}>
            <Icon name="bell" color={colors.primaryTint} />
            <View style={styles.flex}>
              <Text style={styles.offTitle}>
                Notifications are off on this phone
              </Text>
              <Text style={styles.offText}>
                You won't hear about approvals or your 24-hour payment window.
                Turn them on in your phone's settings.
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openSettings()}
            style={({ pressed }) => [
              styles.offButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.offButtonText}>Open settings</Text>
          </Pressable>
        </View>
      ) : null}

      {GROUPS.map(group => (
        <View key={group.title} style={styles.group}>
          <Text style={styles.groupTitle}>{group.title}</Text>
          <View style={styles.card}>
            {group.rows.map((row, i) => (
              <Pressable
                key={row.key}
                accessibilityRole="switch"
                accessibilityLabel={row.label}
                accessibilityHint={row.note}
                accessibilityState={{ checked: prefs[row.key] }}
                onPress={() =>
                  setPref({ userId, key: row.key, value: !prefs[row.key] })
                }
                style={[
                  styles.row,
                  i < group.rows.length - 1 && styles.rowDivider,
                ]}
              >
                <View style={styles.flex}>
                  <Text style={styles.rowLabel}>{row.label}</Text>
                  <Text style={styles.rowNote}>{row.note}</Text>
                </View>
                <Switch
                  testID={`pref-${row.key}`}
                  value={prefs[row.key]}
                  onValueChange={value => {
                    setPref({ userId, key: row.key, value });
                  }}
                  trackColor={{
                    true: colors.primary,
                    false: colors.borderStrong,
                  }}
                  thumbColor={colors.surface}
                />
              </Pressable>
            ))}
          </View>
        </View>
      ))}

      {error || saving.error ? (
        <Text style={styles.error}>
          Couldn't {error ? 'load' : 'save'} your settings. Check your
          connection and try again.
        </Text>
      ) : null}

      <Text style={styles.footnote}>
        Muting a chat here stops phone alerts only. Messages still appear in the
        chat with an unread badge.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: 8 },
  flex: { flex: 1, gap: 3 },
  offCard: {
    backgroundColor: '#3B0764',
    borderRadius: radius.lg,
    padding: 16,
    gap: 12,
    marginBottom: 6,
  },
  offTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  offTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.surface },
  offText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: '#E9D5FF',
  },
  offButton: {
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  offButtonText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.primaryDark,
  },
  group: { gap: 8 },
  groupTitle: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 0.4,
    color: colors.textMuted,
    paddingTop: 8,
    paddingHorizontal: 4,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    borderRadius: 16,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  rowLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  rowNote: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textMuted,
  },
  error: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.danger,
    paddingHorizontal: 4,
  },
  footnote: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textMuted,
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
});
