import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useLayoutEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { selectUser } from '@/features/auth/authSlice';
import { useUnreadCounts } from '@/features/chat/api';
import { ChatIconButton } from '@/features/chat/ChatEntry';
import { MAX_MESSAGE } from '@/features/chat/Composer';
import { useTrip } from '@/features/trips/tripDetailsApi';
import { initials, timeAgo } from '@/lib/format';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import {
  useChatStatusLive,
  useInbox,
  useOpenDirectChat,
  useRespondChatRequest,
  useSendChatRequest,
  useTripRiders,
  type TripRider,
} from './api';

type Props = NativeStackScreenProps<SignedInStackParamList, 'TripRiders'>;

export function riderMeta(rider: Pick<TripRider, 'city' | 'bike'>): string {
  return [rider.city, rider.bike].filter(Boolean).join(' · ');
}

const STATE_TEXT: Partial<Record<TripRider['state'], string>> = {
  chat: 'Chatting',
  sent: 'Request sent, waiting for reply',
  locked: 'Payment pending: can chat once paid',
  blocked: 'Blocked',
};

/** "Riders on this trip": message requests, the organiser and fellow riders. */
export function TripRidersScreen({ route, navigation }: Props) {
  const { tripId, title } = route.params;
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: trip } = useTrip(tripId);
  const {
    data: riders = [],
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useTripRiders(tripId);
  const { data: unread } = useUnreadCounts(userId);
  const { data: inbox } = useInbox(userId);
  const refresh = useCallback(() => {
    refetch();
  }, [refetch]);
  useChatStatusLive(userId, refresh);
  const openDirect = useOpenDirectChat();
  const respond = useRespondChatRequest(userId);
  const [sheetFor, setSheetFor] = useState<TripRider | null>(null);

  const incoming = riders.filter(r => r.state === 'received');
  const fellow = riders.filter(r => r.state !== 'received');
  const organiserName = trip?.organiser?.display_name ?? 'Organiser';
  const tripTitle = trip?.title ?? title;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: tripId
        ? () => (
            <ChatIconButton
              label="Open group chat"
              unread={unread?.[tripId]}
              size={36}
              onPress={() => navigation.navigate('Chat', { tripId, title })}
            />
          )
        : undefined,
    });
  }, [navigation, tripId, title, unread]);

  function openChat(chatId: string, name: string) {
    navigation.navigate('DirectChat', { chatId, name, tripTitle });
  }

  function messageOrganiser() {
    if (!trip) {
      return;
    }
    openDirect.mutate(
      { tripId, otherId: trip.organiser_id },
      {
        onSuccess: chatId => openChat(chatId, organiserName),
        onError: e => Alert.alert('Message the organiser', e.message),
      },
    );
  }

  function answer(rider: TripRider, accept: boolean) {
    if (!rider.chat_id) {
      return;
    }
    const chatId = rider.chat_id;
    respond.mutate(
      { chatId, accept, tripId },
      {
        onSuccess: () => {
          if (accept) {
            openChat(chatId, rider.first_name);
          }
        },
        onError: e => Alert.alert('Message request', e.message),
      },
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
        <Text style={styles.empty}>Couldn't load the riders.</Text>
        <Button title="Try again" onPress={refresh} />
      </View>
    );
  }

  const organiserUnread =
    inbox?.find(c => c.trip_id === tripId && c.other_id === trip?.organiser_id)
      ?.unread ?? 0;

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refresh}
            tintColor={colors.primary}
          />
        }
      >
        <Text style={styles.subtitle}>
          {tripTitle} · {riders.length + 1} riders incl. you
        </Text>

        {incoming.length ? (
          <Text style={styles.section}>MESSAGE REQUESTS</Text>
        ) : null}
        {incoming.map(rider => (
          <View key={rider.rider_id} style={[styles.card, styles.requestCard]}>
            <View style={styles.row}>
              <Avatar name={rider.first_name} />
              <View style={styles.text}>
                <Text style={styles.name}>{rider.first_name}</Text>
                <Text style={typography.label}>
                  {[
                    riderMeta(rider),
                    rider.request_at ? timeAgo(rider.request_at) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              {rider.paid ? <Text style={styles.paid}>Paid</Text> : null}
            </View>
            {rider.request_body ? (
              <Text style={styles.requestBody}>{rider.request_body}</Text>
            ) : null}
            <Text style={typography.label}>
              {rider.first_name} can't message you again until you accept.
            </Text>
            <View style={styles.buttons}>
              <Button
                title="Decline"
                variant="secondary"
                style={styles.flex}
                disabled={respond.isPending}
                onPress={() => answer(rider, false)}
              />
              <Button
                title="Accept & reply"
                style={styles.flex}
                disabled={respond.isPending}
                onPress={() => answer(rider, true)}
              />
            </View>
          </View>
        ))}

        <Text style={styles.section}>ORGANISER</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Avatar name={organiserName} dark />
            <View style={styles.text}>
              <Text style={styles.name}>{organiserName}</Text>
              <Text style={typography.label}>
                You can always message the organiser
              </Text>
            </View>
            <ChatIconButton
              label="Message the organiser"
              size={52}
              unread={organiserUnread}
              disabled={!trip || openDirect.isPending}
              onPress={messageOrganiser}
            />
          </View>
        </View>

        <Text style={styles.section}>FELLOW RIDERS</Text>
        {!fellow.length ? (
          <Text style={styles.empty}>
            No other riders yet. They'll show up here once they're approved.
          </Text>
        ) : null}
        {fellow.map(rider => (
          <View key={rider.rider_id} style={styles.card}>
            <View style={styles.row}>
              <Avatar name={rider.first_name} />
              <View style={styles.text}>
                <Text style={styles.name}>{rider.first_name}</Text>
                {riderMeta(rider) ? (
                  <Text style={typography.label}>{riderMeta(rider)}</Text>
                ) : null}
                {STATE_TEXT[rider.state] ? (
                  <Text
                    style={[
                      styles.state,
                      rider.state === 'chat' && styles.stateChat,
                    ]}
                  >
                    {STATE_TEXT[rider.state]}
                  </Text>
                ) : null}
              </View>
              <RiderAction
                rider={rider}
                onChat={() =>
                  rider.chat_id && openChat(rider.chat_id, rider.first_name)
                }
                onAsk={() => setSheetFor(rider)}
              />
            </View>
          </View>
        ))}

        <View style={styles.note}>
          <Icon name="shield" size={18} color={colors.verified} />
          <Text style={[typography.label, styles.flex]}>
            The group chat is open to everyone on the trip. Private chats are
            only between riders who have both paid: your first message goes as a
            request, and you can chat freely once they accept. Riders see only
            your first name, city and bike.
          </Text>
        </View>
      </ScrollView>

      <RequestSheet
        tripId={tripId}
        userId={userId}
        rider={sheetFor}
        onClose={() => setSheetFor(null)}
      />
    </>
  );
}

function Avatar({ name, dark }: { name: string; dark?: boolean }) {
  return (
    <View style={[styles.avatar, dark && styles.avatarDark]}>
      <Text style={[styles.avatarText, dark && styles.avatarTextDark]}>
        {initials(name)}
      </Text>
    </View>
  );
}

/** The 52 px control on the right of a rider card. */
export function RiderAction({
  rider,
  onChat,
  onAsk,
}: {
  rider: TripRider;
  onChat: () => void;
  onAsk: () => void;
}) {
  switch (rider.state) {
    case 'chat':
    case 'blocked':
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Chat with ${rider.first_name}`}
          onPress={onChat}
          style={({ pressed }) => [
            styles.action,
            styles.actionFilled,
            pressed && styles.pressed,
          ]}
        >
          <Icon name="chat" size={26} color={colors.onDark} />
        </Pressable>
      );
    case 'none':
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Send chat request to ${rider.first_name}`}
          onPress={onAsk}
          style={({ pressed }) => [
            styles.action,
            styles.actionTint,
            pressed && styles.pressed,
          ]}
        >
          <Icon name="chat-plus" size={26} color={colors.primary} />
        </Pressable>
      );
    case 'sent':
      return (
        <View
          accessibilityLabel="Request sent"
          style={[styles.action, styles.actionDashed]}
        >
          <Icon name="clock" size={18} color={colors.textMuted} />
          <Text style={styles.actionText}>Sent</Text>
        </View>
      );
    default:
      return (
        <View
          accessibilityLabel="Can't message until payment"
          style={[styles.action, styles.actionLocked]}
        >
          <Icon name="lock" size={18} color={colors.textMuted} />
          <Text style={styles.actionText}>Unpaid</Text>
        </View>
      );
  }
}

/** Bottom sheet: write the first message of a chat request. */
export function RequestSheet({
  tripId,
  userId,
  rider,
  onClose,
}: {
  tripId: string;
  userId: string;
  rider: TripRider | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const send = useSendChatRequest(tripId, userId);
  const [body, setBody] = useState('');

  function close() {
    setBody('');
    send.reset();
    onClose();
  }

  function submit() {
    if (!rider || !body.trim()) {
      return;
    }
    send.mutate({ otherId: rider.rider_id, body }, { onSuccess: close });
  }

  return (
    <Modal
      visible={!!rider}
      transparent
      animationType="slide"
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.flex}
          onPress={close}
        />
        {rider ? (
          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, spacing.md) + 8 },
            ]}
          >
            <View style={styles.grabber} />
            <View style={styles.row}>
              <Avatar name={rider.first_name} />
              <View style={styles.text}>
                <Text style={styles.sheetTitle}>
                  Message {rider.first_name}
                </Text>
                {riderMeta(rider) ? (
                  <Text style={typography.caption}>{riderMeta(rider)}</Text>
                ) : null}
              </View>
            </View>
            <Text style={styles.fieldLabel}>Your first message</Text>
            <TextInput
              style={styles.input}
              value={body}
              onChangeText={setBody}
              placeholder="Say hi, and why you'd like to chat"
              placeholderTextColor={colors.textFaint}
              multiline
              maxLength={MAX_MESSAGE}
              accessibilityLabel="Your first message"
            />
            <Text style={typography.label}>
              {rider.first_name} gets this as a message request. Once they
              accept, you can both chat freely. Until then you can't send more
              messages.
            </Text>
            {send.error ? (
              <Text style={styles.error}>{send.error.message}</Text>
            ) : null}
            <Button
              title="Send request"
              loading={send.isPending}
              disabled={!body.trim()}
              onPress={submit}
            />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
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
  list: { padding: spacing.md, gap: spacing.sm },
  subtitle: { ...typography.caption, paddingHorizontal: 4 },
  empty: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  section: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 0.4,
    color: colors.textMuted,
    paddingHorizontal: 4,
    paddingTop: 10,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: 12,
    paddingLeft: 14,
    gap: 12,
  },
  requestCard: { borderWidth: 1.5, borderColor: '#D8B4FE', padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, gap: 2 },
  name: { ...typography.bodyStrong },
  paid: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#DDF3EF',
    color: colors.verified,
    fontFamily: fonts.semibold,
    fontSize: 11,
  },
  requestBody: {
    ...typography.body,
    fontSize: 14,
    lineHeight: 20,
    backgroundColor: colors.background,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  buttons: { flexDirection: 'row', gap: 8 },
  state: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted },
  stateChat: { color: colors.verified },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarDark: { backgroundColor: colors.text },
  avatarText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.primaryDark,
  },
  avatarTextDark: { color: colors.onDark },
  action: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  actionFilled: { backgroundColor: colors.primary },
  actionTint: { backgroundColor: colors.primaryTint },
  actionDashed: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#C9C3D6',
  },
  actionLocked: { backgroundColor: '#EEEAF3' },
  actionText: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    color: colors.textMuted,
  },
  pressed: { opacity: 0.85 },
  note: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    paddingHorizontal: 4,
    paddingTop: 12,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(22, 24, 29, 0.45)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingHorizontal: 20,
    gap: 14,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D7D1E2',
  },
  sheetTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 18,
    color: colors.text,
  },
  fieldLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  input: {
    minHeight: 76,
    maxHeight: 160,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D7D1E2',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
    textAlignVertical: 'top',
  },
  error: { ...typography.caption, color: colors.danger },
});
