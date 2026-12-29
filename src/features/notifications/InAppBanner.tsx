import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/components/Icon';
import { useAppDispatch, useAppSelector } from '@/store';
import { colors, fonts, radius } from '@/theme';
import { bannerHidden, selectBanner } from './notificationsSlice';
import { openNotification } from './usePushNotifications';

const SHOW_FOR_MS = 5000;

function iconFor(type: string | undefined): IconName {
  switch (type) {
    case 'group_message':
      return 'chat';
    case 'announcement':
      return 'megaphone';
    case 'direct_message':
    case 'chat_request':
    case 'chat_accepted':
      return 'chat-plus';
    case 'join_request':
    case 'rider_paid':
    case 'seat_cancelled':
      return 'users';
    case 'payment_reminder':
      return 'clock';
    case 'request_approved':
    case 'booking_confirmed':
    case 'refund':
      return 'wallet';
    default:
      return 'bell';
  }
}

/** A notification that arrived while the app is open, shown at the top for a few seconds. */
export function InAppBanner() {
  const banner = useAppSelector(selectBanner);
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!banner) {
      return;
    }
    slide.setValue(0);
    Animated.timing(slide, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();
    const timer = setTimeout(
      () => dispatch(bannerHidden(banner.id)),
      SHOW_FOR_MS,
    );
    return () => clearTimeout(timer);
  }, [banner, dispatch, slide]);

  if (!banner) {
    return null;
  }

  const open = () => {
    dispatch(bannerHidden(banner.id));
    openNotification(banner.data);
  };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          paddingTop: insets.top + 8,
          opacity: slide,
          transform: [
            {
              translateY: slide.interpolate({
                inputRange: [0, 1],
                outputRange: [-24, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${banner.title}. ${banner.body}`}
        onPress={open}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        testID="in-app-banner"
      >
        <View style={styles.icon}>
          <Icon name={iconFor(banner.data.type)} color={colors.primaryText} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>
            {banner.title}
          </Text>
          <Text style={styles.body} numberOfLines={2}>
            {banner.body}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          hitSlop={12}
          onPress={() => dispatch(bannerHidden(banner.id))}
          style={styles.close}
        >
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    zIndex: 1000,
    elevation: 1000,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    shadowColor: '#16181D',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  pressed: { backgroundColor: colors.primaryDark },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.primaryText,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.primaryText,
    opacity: 0.9,
    marginTop: 2,
  },
  close: { padding: 4 },
  closeText: { fontSize: 14, color: colors.primaryText },
});
