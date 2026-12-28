import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback } from 'react';
import { Alert } from 'react-native';
import type { Registration } from '@/lib/database.types';
import type { SignedInStackParamList } from '@/navigation/types';
import { chatAccess, groupChatPrompt } from './api';

type Args = {
  tripId: string;
  title: string;
  isOrganiser: boolean;
  registration: Pick<Registration, 'status'> | null;
};

/**
 * Opens a trip's group chat, or, for a rider who hasn't paid, a pop-up that
 * explains why and offers the next step (book a seat or pay).
 */
export function useOpenGroupChat() {
  const navigation =
    useNavigation<NativeStackNavigationProp<SignedInStackParamList>>();
  return useCallback(
    ({ tripId, title, isOrganiser, registration }: Args) => {
      if (chatAccess(isOrganiser, registration) === 'full') {
        navigation.navigate('Chat', { tripId, title });
        return;
      }
      const prompt = groupChatPrompt(registration);
      const { action } = prompt;
      Alert.alert(
        prompt.title,
        prompt.message,
        action
          ? [
              { text: 'Not now', style: 'cancel' },
              {
                text: action.label,
                onPress: () =>
                  action.to === 'payment'
                    ? navigation.navigate('Payment', { tripId })
                    : navigation.navigate('TripDetails', { tripId }),
              },
            ]
          : [{ text: 'OK' }],
      );
    },
    [navigation],
  );
}
