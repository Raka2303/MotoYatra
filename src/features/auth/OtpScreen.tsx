import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import type { AuthStackParamList } from '@/navigation/types';
import { spacing, typography } from '@/theme';
import { sendOtp, verifyOtp } from './api';

type Props = NativeStackScreenProps<AuthStackParamList, 'Otp'>;

export function OtpScreen({ route }: Props) {
  const { phone } = route.params;
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resent, setResent] = useState(false);

  async function onVerify() {
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      // On success the auth listener switches the app to the signed-in screens.
      await verifyOtp(phone, code);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That code did not work');
      setLoading(false);
    }
  }

  async function onResend() {
    setError(null);
    try {
      await sendOtp(phone);
      setResent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not resend the code');
    }
  }

  return (
    <Screen edges={['bottom']}>
      <Text style={styles.title}>Enter the code</Text>
      <Text style={styles.subtitle}>Sent to {phone}</Text>
      <TextField
        label="6-digit code"
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        value={code}
        onChangeText={setCode}
        maxLength={6}
        error={error}
      />
      <Button title="Verify" onPress={onVerify} loading={loading} />
      <Button
        title={resent ? 'Code sent again' : 'Resend code'}
        variant="secondary"
        onPress={onResend}
        disabled={resent}
        style={styles.resend}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, marginBottom: spacing.sm },
  subtitle: { ...typography.caption, marginBottom: spacing.lg },
  resend: { marginTop: spacing.sm },
});
