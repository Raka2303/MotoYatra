import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { selectUser } from '@/features/auth/authSlice';
import { useAppSelector } from '@/store';
import { colors, fonts, spacing, typography } from '@/theme';
import { useBecomeOrganiserMutation, useSwitchModeMutation } from './api';

const STEPS = [
  'Tell us the name riders will see, like your club or company.',
  'We verify organisers (PAN, bank account and GST if registered) before their first trip goes live.',
  'Once verified, you can publish trips and approve riders.',
];

export function BecomeOrganiserScreen() {
  const userId = useAppSelector(selectUser)?.id ?? '';
  const [becomeOrganiser, become] = useBecomeOrganiserMutation();
  const [switchMode, switching] = useSwitchModeMutation();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  function onSubmit() {
    if (name.trim().length < 2) {
      setError('Enter the name riders will see');
      return;
    }
    setError(null);
    // Once saved, the app switches to the organiser screens by itself.
    becomeOrganiser({ userId, displayName: name.trim() });
  }

  return (
    <Screen edges={['bottom']}>
      <Text style={styles.lead}>
        Run group rides on MotoYatra. Riders request a seat, you approve who
        joins.
      </Text>
      <View style={styles.steps}>
        {STEPS.map((step, i) => (
          <View key={step} style={styles.step}>
            <Text style={styles.stepNumber}>{i + 1}</Text>
            <Text style={[typography.body, styles.stepText]}>{step}</Text>
          </View>
        ))}
      </View>
      <TextField
        label="Organiser name"
        placeholder="Himalayan Riders Co."
        value={name}
        onChangeText={setName}
        error={error ?? become.error?.message}
        maxLength={80}
      />
      <Button
        title="Continue as organiser"
        onPress={onSubmit}
        loading={become.isLoading}
      />
      <Button
        title="Back to rider mode"
        variant="secondary"
        style={styles.back}
        onPress={() => switchMode({ userId, role: 'rider' })}
        loading={switching.isLoading}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  lead: {
    ...typography.body,
    color: colors.textBody,
    marginBottom: spacing.lg,
    lineHeight: 22,
  },
  steps: { gap: 12, marginBottom: spacing.lg },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.primaryTint,
    color: colors.primaryDark,
    textAlign: 'center',
    lineHeight: 28,
    fontFamily: fonts.semibold,
    fontSize: 13,
  },
  stepText: { flex: 1 },
  back: { marginTop: 12 },
});
