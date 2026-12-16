import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { signOut } from '@/features/auth/api';
import { selectUser } from '@/features/auth/authSlice';
import { useAppSelector } from '@/store';
import { spacing, typography } from '@/theme';
import { useMyProfile } from './api';

export function ProfileScreen() {
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: profile } = useMyProfile(userId);

  const bike = [
    profile?.bike_make,
    profile?.bike_model,
    profile?.bike_cc && `${profile.bike_cc} cc`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen>
      <Text style={styles.title}>{profile?.name}</Text>
      <View style={styles.block}>
        {profile?.city ? (
          <Text style={typography.body}>{profile.city}</Text>
        ) : null}
        {bike ? <Text style={typography.caption}>{bike}</Text> : null}
        {profile?.phone ? (
          <Text style={typography.caption}>{profile.phone}</Text>
        ) : null}
      </View>
      <Button title="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, marginBottom: spacing.sm },
  block: { marginBottom: spacing.lg, gap: spacing.xs },
});
