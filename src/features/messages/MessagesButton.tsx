import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { selectUser } from '@/features/auth/authSlice';
import { UnreadBadge } from '@/features/chat/ChatEntry';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors } from '@/theme';
import { totalUnread, useInbox } from './api';

/** Chat icon that opens the Messages inbox, with the unread count. */
export function MessagesButton() {
  const navigation =
    useNavigation<NativeStackNavigationProp<SignedInStackParamList>>();
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data } = useInbox(userId);
  const unread = totalUnread(data);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `Messages, ${unread} unread` : 'Messages'}
      onPress={() => navigation.navigate('Messages')}
      hitSlop={8}
      style={styles.button}
    >
      <Icon name="chat" size={24} color={colors.text} />
      {unread ? (
        <View style={styles.badge}>
          <UnreadBadge count={unread} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: { position: 'absolute', top: -4, right: -6 },
});
