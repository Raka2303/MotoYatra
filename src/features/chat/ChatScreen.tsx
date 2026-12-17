import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { selectUser } from '@/features/auth/authSlice';
import { useMyRegistration, useTrip } from '@/features/trips/tripDetailsApi';
import type { ChatMessage } from '@/lib/database.types';
import { chatDayLabel, formatTime, istDay } from '@/lib/format';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import {
  chatAccess,
  useChatMessages,
  useMarkChatRead,
  useSendMessage,
  useSenderNames,
} from './api';

type Props = NativeStackScreenProps<SignedInStackParamList, 'Chat'>;

export const MAX_MESSAGE = 2000;

type Row =
  | { type: 'day'; key: string; label: string }
  | { type: 'message'; key: string; message: ChatMessage };

/** Rows for an inverted list: newest first, with a day label above each day. */
export function chatRows(messages: ChatMessage[], now = new Date()): Row[] {
  const rows: Row[] = [];
  let day = '';
  for (const message of messages) {
    const d = istDay(message.created_at);
    if (d !== day) {
      day = d;
      rows.push({
        type: 'day',
        key: `day-${d}`,
        label: chatDayLabel(message.created_at, now),
      });
    }
    rows.push({ type: 'message', key: String(message.id), message });
  }
  return rows.reverse();
}

export function ChatScreen({ route }: Props) {
  const { tripId, announce } = route.params;
  const insets = useSafeAreaInsets();
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: trip } = useTrip(tripId);
  const { data: registration, isLoading: registrationLoading } =
    useMyRegistration(tripId, userId);
  const isOrganiser = !!trip && trip.organiser_id === userId;
  const access = chatAccess(isOrganiser, registration ?? null);
  const {
    data: messages,
    isLoading,
    isError,
    refetch,
  } = useChatMessages(tripId);
  const list = useMemo(() => messages ?? [], [messages]);
  const { data: names } = useSenderNames(
    tripId,
    list.map(m => m.sender_id),
  );
  useMarkChatRead(tripId, userId, list.length, access !== 'none');
  const send = useSendMessage(tripId);
  const [draft, setDraft] = useState('');
  const [asAnnouncement, setAsAnnouncement] = useState(!!announce);

  const rows = useMemo(() => chatRows(list), [list]);
  const pinned = useMemo(
    () => [...list].reverse().find(m => m.kind === 'announcement'),
    [list],
  );
  const organiserName = trip?.organiser?.display_name ?? 'Organiser';

  function senderName(message: ChatMessage) {
    if (message.sender_id === trip?.organiser_id) {
      return organiserName;
    }
    return names?.[message.sender_id] ?? 'Rider';
  }

  function submit() {
    const body = draft.trim();
    if (!body || send.isPending) {
      return;
    }
    send.mutate(
      { body, kind: isOrganiser && asAnnouncement ? 'announcement' : 'chat' },
      {
        onSuccess: () => {
          setDraft('');
          setAsAnnouncement(false);
        },
      },
    );
  }

  if (isLoading || registrationLoading || !trip) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (isError) {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>Couldn't load the chat.</Text>
        <Button title="Try again" onPress={() => refetch()} />
      </View>
    );
  }
  if (access === 'none') {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>
          The trip chat is for the organiser and riders with a seat.
        </Text>
      </View>
    );
  }

  const canPost = access === 'full';

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={insets.top + 44}
      >
        {pinned ? (
          <View style={styles.pinned} accessibilityLabel="Pinned announcement">
            <Icon name="megaphone" size={18} color={colors.primaryDark} />
            <Text style={styles.pinnedText} numberOfLines={2}>
              {pinned.body}
            </Text>
          </View>
        ) : null}

        <FlatList
          inverted
          data={rows}
          keyExtractor={row => row.key}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={[styles.empty, styles.flipped]}>
              {canPost
                ? 'No messages yet. Say hello to your group.'
                : 'No announcements yet.'}
            </Text>
          }
          renderItem={({ item }) =>
            item.type === 'day' ? (
              <Text style={styles.day}>{item.label}</Text>
            ) : (
              <MessageBubble
                message={item.message}
                mine={item.message.sender_id === userId}
                name={senderName(item.message)}
                fromOrganiser={item.message.sender_id === trip.organiser_id}
              />
            )
          }
        />

        {canPost ? (
          <View style={styles.composer}>
            {isOrganiser ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: asAnnouncement }}
                onPress={() => setAsAnnouncement(v => !v)}
                style={styles.announceToggle}
                hitSlop={6}
              >
                <View style={[styles.check, asAnnouncement && styles.checkOn]}>
                  {asAnnouncement ? <Text style={styles.tick}>✓</Text> : null}
                </View>
                <Text style={styles.announceLabel}>
                  Send to all riders as an announcement
                </Text>
              </Pressable>
            ) : null}
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={draft}
                onChangeText={setDraft}
                placeholder={
                  asAnnouncement && isOrganiser
                    ? 'Message all riders'
                    : 'Message the group'
                }
                placeholderTextColor={colors.textFaint}
                multiline
                maxLength={MAX_MESSAGE}
                accessibilityLabel="Message"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  asAnnouncement && isOrganiser ? 'Send to all' : 'Send'
                }
                onPress={submit}
                disabled={!draft.trim() || send.isPending}
                style={[
                  styles.send,
                  (!draft.trim() || send.isPending) && styles.sendDisabled,
                ]}
              >
                {send.isPending ? (
                  <ActivityIndicator color={colors.onDark} size="small" />
                ) : (
                  <Icon name="send" size={20} color={colors.onDark} />
                )}
              </Pressable>
            </View>
            {send.error ? (
              <Text style={styles.error}>
                Couldn't send: {send.error.message}
              </Text>
            ) : null}
          </View>
        ) : (
          <View style={styles.readOnly}>
            <Text style={typography.caption}>
              You'll join the group chat once you've paid for your seat. Until
              then you'll see the organiser's announcements here.
            </Text>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function MessageBubble({
  message,
  mine,
  name,
  fromOrganiser,
}: {
  message: ChatMessage;
  mine: boolean;
  name: string;
  fromOrganiser: boolean;
}) {
  const time = formatTime(message.created_at);
  if (message.kind === 'announcement') {
    return (
      <View style={styles.announcement}>
        <View style={styles.announcementHead}>
          <Icon name="megaphone" size={16} color={colors.primaryDark} />
          <Text style={styles.announcementTag}>Announcement</Text>
          <Text style={styles.meta}>
            {name} · {time}
          </Text>
        </View>
        <Text style={styles.bodyText}>{message.body}</Text>
      </View>
    );
  }
  return (
    <View style={[styles.bubbleRow, mine && styles.bubbleRowMine]}>
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
        {mine ? null : (
          <Text style={styles.sender}>
            {name}
            {fromOrganiser ? ' · Organiser' : ''}
          </Text>
        )}
        <Text style={[styles.bodyText, mine && styles.mineText]}>
          {message.body}
        </Text>
        <Text style={[styles.time, mine && styles.mineTime]}>{time}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  empty: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  flipped: { transform: [{ scaleY: -1 }], paddingVertical: spacing.xl },
  list: { padding: spacing.md, gap: spacing.sm, flexGrow: 1 },
  pinned: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primaryTint,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  pinnedText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.primaryDark,
  },
  day: {
    ...typography.label,
    alignSelf: 'center',
    marginVertical: spacing.sm,
  },
  bubbleRow: { flexDirection: 'row' },
  bubbleRowMine: { justifyContent: 'flex-end' },
  bubble: {
    maxWidth: '80%',
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 2,
  },
  theirs: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 6,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  mine: { backgroundColor: colors.primary, borderTopRightRadius: 6 },
  sender: { fontFamily: fonts.semibold, fontSize: 12, color: colors.primary },
  bodyText: { ...typography.body, lineHeight: 21 },
  mineText: { color: colors.primaryText },
  time: { fontSize: 11, fontFamily: fonts.regular, color: colors.textFaint },
  mineTime: { color: colors.primaryTint, alignSelf: 'flex-end' },
  announcement: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
    padding: 12,
    gap: 6,
  },
  announcementHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  announcementTag: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.primaryDark,
  },
  meta: { ...typography.label, flex: 1, textAlign: 'right' },
  composer: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  announceToggle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  check: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tick: { color: colors.onDark, fontSize: 13, fontFamily: fonts.semibold },
  announceLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: {
    ...typography.body,
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 11,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
  error: { ...typography.caption, color: colors.danger },
  readOnly: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
    padding: spacing.md,
  },
});
