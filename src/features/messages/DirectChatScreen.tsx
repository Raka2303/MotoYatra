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
import { selectUser } from '@/features/auth/authSlice';
import { chatRows, MessageBubble } from '@/features/chat/ChatScreen';
import { Composer, ComposerNote } from '@/features/chat/Composer';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import type { ApiError } from '@/store/api';
import { colors, fonts, spacing, typography } from '@/theme';
import {
  useChatStatusLive,
  useDirectMessagesQuery,
  useInbox,
  useMarkDirectRead,
  useRespondChatRequestMutation,
  useSendDirectMutation,
  useSetBlockedMutation,
  type InboxChat,
} from './api';

type Props = NativeStackScreenProps<SignedInStackParamList, 'DirectChat'>;

export function DirectChatScreen({ route }: Props) {
  const { chatId, name, tripTitle } = route.params;
  const insets = useSafeAreaInsets();
  const userId = useAppSelector(selectUser)?.id ?? '';
  const {
    data: messages,
    isLoading,
    isError,
    refetch,
  } = useDirectMessagesQuery(chatId);
  const list = useMemo(() => messages ?? [], [messages]);
  const { data: inbox } = useInbox(userId);
  const chat = inbox?.find(c => c.chat_id === chatId);
  useMarkDirectRead(chatId, userId, list.length);
  const [sendDirect, send] = useSendDirectMutation();
  const [setBlocked, blocking] = useSetBlockedMutation();
  useChatStatusLive(userId);
  const [draft, setDraft] = useState('');
  const rows = useMemo(() => chatRows(list), [list]);

  // Until the inbox loads, assume the chat is open; the database has the final say.
  const canSend = chat ? chat.can_send : true;
  const request = chat?.request ?? 'none';
  const blockedByMe = chat?.blocked_by_me ?? false;

  function submit() {
    const body = draft.trim();
    if (!body || send.isLoading) {
      return;
    }
    sendDirect({ chatId, body })
      .unwrap()
      .then(() => setDraft(''))
      .catch(() => undefined); // shown under the message box
  }

  function toggleBlock() {
    if (!chat) {
      return;
    }
    if (blockedByMe) {
      setBlocked({ otherId: chat.other_id, blocked: false });
      return;
    }
    Alert.alert(
      `Block ${name}?`,
      "Neither of you will be able to send private messages. They won't be told.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: () => setBlocked({ otherId: chat.other_id, blocked: true }),
        },
      ],
    );
  }

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (isError) {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>Couldn't load this chat.</Text>
        <Button title="Try again" onPress={() => refetch()} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={insets.top + 44}
      >
        <View style={styles.info}>
          <Text style={styles.trip} numberOfLines={1}>
            {tripTitle}
          </Text>
          {chat ? (
            <Pressable
              accessibilityRole="button"
              onPress={toggleBlock}
              disabled={blocking.isLoading}
              hitSlop={8}
            >
              <Text style={styles.block}>
                {blockedByMe ? 'Unblock' : 'Block'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <FlatList
          inverted
          data={rows}
          keyExtractor={row => row.key}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={[styles.empty, styles.flipped]}>
              Start a private conversation with {name}.
            </Text>
          }
          renderItem={({ item }) =>
            item.type === 'day' ? (
              <Text style={styles.day}>{item.label}</Text>
            ) : (
              <MessageBubble
                message={item.message}
                mine={item.message.sender_id === userId}
              />
            )
          }
        />

        {chat && request !== 'none' ? (
          <RequestBar chat={chat} name={name} />
        ) : canSend ? (
          <Composer
            value={draft}
            onChange={setDraft}
            onSend={submit}
            sending={send.isLoading}
            placeholder={`Message ${name}`}
            error={send.error?.message}
          />
        ) : (
          <ComposerNote>
            {blockedByMe
              ? `You blocked ${name}. Unblock to send messages again.`
              : "This chat is closed. One of you is no longer on the trip, or messages aren't allowed any more."}
          </ComposerNote>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Replaces the composer while a message request is waiting. */
export function RequestBar({ chat, name }: { chat: InboxChat; name: string }) {
  const [respondChatRequest, respond] = useRespondChatRequestMutation();
  if (chat.request === 'sent') {
    return (
      <ComposerNote>
        Request sent. You can chat freely once {name} accepts. Until then you
        can't send more messages.
      </ComposerNote>
    );
  }
  const answer = (accept: boolean) =>
    respondChatRequest({ chatId: chat.chat_id, accept, tripId: chat.trip_id })
      .unwrap()
      .catch((e: ApiError) => Alert.alert('Message request', e.message));
  return (
    <View style={styles.requestBar}>
      <Text style={styles.requestText}>
        {chat.request === 'received'
          ? `${name} wants to chat with you. Accept to reply; they can't message you again until you do.`
          : `You declined ${name}'s request. You can still accept it.`}
      </Text>
      <View style={styles.requestButtons}>
        {chat.request === 'received' ? (
          <Button
            title="Decline"
            variant="secondary"
            style={styles.flex}
            disabled={respond.isLoading}
            onPress={() => answer(false)}
          />
        ) : null}
        <Button
          title="Accept"
          style={styles.flex}
          loading={respond.isLoading}
          onPress={() => answer(true)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  requestBar: {
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  requestText: { ...typography.caption, textAlign: 'center' },
  requestButtons: { flexDirection: 'row', gap: spacing.sm },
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
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSoft,
  },
  trip: { ...typography.caption, flex: 1 },
  block: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger },
  day: { ...typography.label, alignSelf: 'center', marginVertical: spacing.sm },
});
