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
import { Icon } from '@/components/Icon';
import { selectUser } from '@/features/auth/authSlice';
import { useUnreadCounts } from '@/features/chat/api';
import { UnreadBadge } from '@/features/chat/ChatEntry';
import { useInbox, useInboxLive } from '@/features/messages/api';
import { InboxRow } from '@/features/messages/InboxScreen';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';

type Props = NativeStackScreenProps<SignedInStackParamList, 'TripChats'>;

/**
 * Organiser's chats for one trip: the group chat always on top, then the
 * private chats with riders on this trip, newest first.
 */
export function TripChatsScreen({ route, navigation }: Props) {
  const { tripId, title } = route.params;
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: inbox, isLoading, refetch } = useInbox(userId);
  const pull = usePullToRefresh(refetch);
  const { data: unread } = useUnreadCounts(userId);
  useInboxLive(userId);
  const chats = (inbox ?? []).filter(c => c.trip_id === tripId);
  const groupUnread = unread?.[tripId] ?? 0;

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.list}
      data={chats}
      keyExtractor={c => c.chat_id}
      refreshControl={
        <RefreshControl
          refreshing={pull.refreshing}
          onRefresh={pull.onRefresh}
          tintColor={colors.primary}
        />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              groupUnread ? `Group chat, ${groupUnread} unread` : 'Group chat'
            }
            onPress={() => navigation.navigate('Chat', { tripId, title })}
            style={({ pressed }) => [styles.group, pressed && styles.pressed]}
          >
            <View style={styles.groupIcon}>
              <Icon name="chat" size={22} color={colors.onDark} />
            </View>
            <View style={styles.groupText}>
              <Text style={typography.bodyStrong}>Group chat</Text>
              <Text style={typography.caption}>
                Everyone on this trip, and your announcements
              </Text>
            </View>
            <UnreadBadge count={groupUnread} />
          </Pressable>
          <Text style={styles.section}>Private chats</Text>
          {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
        </View>
      }
      ListEmptyComponent={
        isLoading ? undefined : (
          <Text style={styles.empty}>
            No private chats on this trip yet. Tap the chat icon on a rider's
            card to start one.
          </Text>
        )
      }
      renderItem={({ item }) => (
        <InboxRow
          chat={item}
          userId={userId}
          showTrip={false}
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.md, gap: spacing.sm, flexGrow: 1 },
  header: { gap: spacing.sm },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    padding: 14,
  },
  pressed: { opacity: 0.85 },
  groupIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupText: { flex: 1, gap: 2 },
  section: {
    ...typography.label,
    fontFamily: fonts.semibold,
    marginTop: spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  empty: {
    ...typography.caption,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
});
