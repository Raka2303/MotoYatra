import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Composer, ComposerNote } from './Composer';
import { selectUser } from '@/features/auth/authSlice';
import { ChatError, useOpenDirectChat } from '@/features/messages/api';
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

type Timed = { id: number; created_at: string };

export type Row<T extends Timed = ChatMessage> =
  | { type: 'day'; key: string; label: string }
  | { type: 'message'; key: string; message: T };

/** Rows for an inverted list: newest first, with a day label above each day. */
export function chatRows<T extends Timed>(
  messages: T[],
  now = new Date(),
): Row<T>[] {
  const rows: Row<T>[] = [];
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

export function ChatScreen({ route, navigation }: Props) {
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
  const openDirect = useOpenDirectChat();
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

  function messagePrivately(otherId: string, name: string) {
    openDirect.mutate(
      { tripId, otherId },
      {
        onSuccess: chatId =>
          navigation.navigate('DirectChat', {
            chatId,
            name,
            tripTitle: trip?.title ?? '',
          }),
        onError: e =>
          e instanceof ChatError && e.code === 'needs_request'
            ? navigation.navigate('TripRiders', {
                tripId,
                title: trip?.title ?? '',
              })
            : Alert.alert('Private message', e.message),
      },
    );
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
                onPressName={() =>
                  messagePrivately(
                    item.message.sender_id,
                    senderName(item.message),
                  )
                }
              />
            )
          }
        />

        {canPost ? (
          <Composer
            value={draft}
            onChange={setDraft}
            onSend={submit}
            sending={send.isPending}
            placeholder={
              asAnnouncement && isOrganiser
                ? 'Write an announcement'
                : 'Message the group'
            }
            sendLabel={
              asAnnouncement && isOrganiser ? 'Send announcement' : 'Send'
            }
            error={send.error?.message}
          >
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
                  Send as an announcement to all riders
                </Text>
              </Pressable>
            ) : null}
          </Composer>
        ) : (
          <ComposerNote>
            You'll join the group chat once you've paid for your seat. Until
            then you'll see the organiser's announcements here.
          </ComposerNote>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function MessageBubble({
  message,
  mine,
  name,
  fromOrganiser,
  onPressName,
}: {
  message: { body: string; created_at: string; kind?: ChatMessage['kind'] };
  mine: boolean;
  /** Shown on other people's messages; leave out in a one-to-one chat. */
  name?: string;
  fromOrganiser?: boolean;
  /** Tapping the sender's name, e.g. to message them privately. */
  onPressName?: () => void;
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
  const label = name ? `${name}${fromOrganiser ? ' · Organiser' : ''}` : null;
  return (
    <View style={[styles.bubbleRow, mine && styles.bubbleRowMine]}>
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
        {mine || !label ? null : onPressName ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Message ${name} privately`}
            onPress={onPressName}
            hitSlop={6}
          >
            <Text style={styles.sender}>{label}</Text>
          </Pressable>
        ) : (
          <Text style={styles.sender}>{label}</Text>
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
});
