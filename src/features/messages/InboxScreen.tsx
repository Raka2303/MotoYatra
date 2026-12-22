import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { selectUser } from '@/features/auth/authSlice';
import { UnreadBadge } from '@/features/chat/ChatEntry';
import { initials, timeAgo } from '@/lib/format';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import {
  useChatStatusLive,
  useInbox,
  useInboxLive,
  type InboxChat,
} from './api';

type Props = NativeStackScreenProps<SignedInStackParamList, 'Messages'>;

export function inboxPreview(chat: InboxChat, userId: string): string {
  if (chat.request === 'received') {
    return `Message request: ${chat.last_body ?? ''}`;
  }
  if (chat.request === 'sent') {
    return 'Request sent, waiting for reply';
  }
  if (!chat.last_body) {
    return 'No messages yet';
  }
  return chat.last_sender_id === userId
    ? `You: ${chat.last_body}`
    : chat.last_body;
}

export function InboxScreen({ navigation }: Props) {
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data = [], isLoading, refetch } = useInbox(userId);
  const pull = usePullToRefresh(refetch);
  useInboxLive(userId);
  useChatStatusLive(userId);

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.list}
      data={data}
      keyExtractor={c => c.chat_id}
      refreshControl={
        <RefreshControl
          refreshing={pull.refreshing}
          onRefresh={pull.onRefresh}
          tintColor={colors.primary}
        />
      }
      ListEmptyComponent={
        <Text style={styles.empty}>
          No private messages yet. Open Riders on this trip from My trips to
          send a fellow rider a message request.
        </Text>
      }
      renderItem={({ item }) => (
        <InboxRow
          chat={item}
          userId={userId}
          onPress={() =>
            navigation.navigate('DirectChat', {
              chatId: item.chat_id,
              name: item.other_name,
              tripTitle: item.trip_title,
            })
          }
        />
      )}
    />
  );
}

/** One private chat in a list: who, which trip, last message, unread. */
export function InboxRow({
  chat: item,
  userId,
  onPress,
  showTrip = true,
}: {
  chat: InboxChat;
  userId: string;
  onPress: () => void;
  showTrip?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.other_name}, ${item.trip_title}${
        item.unread ? `, ${item.unread} unread` : ''
      }`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials(item.other_name)}</Text>
      </View>
      <View style={styles.text}>
        <View style={styles.top}>
          <Text style={styles.name} numberOfLines={1}>
            {item.other_name}
          </Text>
          <Text style={typography.label}>{timeAgo(item.last_at)}</Text>
        </View>
        {showTrip ? (
          <Text style={typography.label} numberOfLines={1}>
            {item.trip_title}
          </Text>
        ) : null}
        <View style={styles.top}>
          <Text
            style={[styles.preview, item.unread > 0 && styles.unread]}
            numberOfLines={1}
          >
            {inboxPreview(item, userId)}
          </Text>
          <UnreadBadge count={item.unread} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  list: { padding: spacing.md, gap: spacing.sm, flexGrow: 1 },
  empty: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: 14,
  },
  pressed: { opacity: 0.85 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.primaryDark,
  },
  text: { flex: 1, gap: 2 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: { ...typography.bodyStrong, flex: 1 },
  preview: { ...typography.caption, flex: 1 },
  unread: { color: colors.text, fontFamily: fonts.semibold },
});
