import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { toIndianE164 } from '@/lib/format';
import type { AuthStackParamList } from '@/navigation/types';
import { spacing, typography } from '@/theme';
import { sendOtp } from './api';

type Props = NativeStackScreenProps<AuthStackParamList, 'Phone'>;

export function PhoneScreen({ navigation }: Props) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onContinue() {
    const phone = toIndianE164(input);
    if (!phone) {
      setError('Enter a 10-digit Indian mobile number');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await sendOtp(phone);
      navigation.navigate('Otp', { phone });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the code');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Text style={styles.title}>Ride together with MotoYatra</Text>
      <Text style={styles.subtitle}>
        Sign in with your mobile number. We'll text you a 6-digit code.
      </Text>
      <TextField
        label="Mobile number"
        placeholder="98765 43210"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        value={input}
        onChangeText={setInput}
        error={error}
        maxLength={14}
      />
      <Button title="Send code" onPress={onContinue} loading={loading} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, marginBottom: spacing.sm },
  subtitle: { ...typography.caption, marginBottom: spacing.lg },
});
