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
import { colors, fonts, spacing, typography } from '@/theme';
import {
  useDirectMessages,
  useInbox,
  useMarkDirectRead,
  useSendDirect,
  useSetBlocked,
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
  } = useDirectMessages(chatId);
  const list = useMemo(() => messages ?? [], [messages]);
  const { data: inbox } = useInbox(userId);
  const chat = inbox?.find(c => c.chat_id === chatId);
  useMarkDirectRead(chatId, userId, list.length);
  const send = useSendDirect(chatId, userId);
  const setBlocked = useSetBlocked(userId);
  const [draft, setDraft] = useState('');
  const rows = useMemo(() => chatRows(list), [list]);

  // Until the inbox loads, assume the chat is open; the database has the final say.
  const canSend = chat ? chat.can_send : true;
  const blockedByMe = chat?.blocked_by_me ?? false;

  function submit() {
    const body = draft.trim();
    if (!body || send.isPending) {
      return;
    }
    send.mutate(body, { onSuccess: () => setDraft('') });
  }

  function toggleBlock() {
    if (!chat) {
      return;
    }
    if (blockedByMe) {
      setBlocked.mutate({ otherId: chat.other_id, blocked: false });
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
          onPress: () =>
            setBlocked.mutate({ otherId: chat.other_id, blocked: true }),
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
              disabled={setBlocked.isPending}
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

        {canSend ? (
          <Composer
            value={draft}
            onChange={setDraft}
            onSend={submit}
            sending={send.isPending}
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
