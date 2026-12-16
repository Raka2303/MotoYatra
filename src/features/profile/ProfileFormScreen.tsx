import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { selectUser } from '@/features/auth/authSlice';
import type { Profile } from '@/lib/database.types';
import { toIndianE164 } from '@/lib/format';
import { useAppSelector } from '@/store';
import { colors, fonts, spacing, typography } from '@/theme';
import { useMyProfile, useSaveProfile } from './api';

/** First-time profile setup, and "Edit profile" once a profile exists. */
export function ProfileFormScreen() {
  const user = useAppSelector(selectUser);
  const { data: existing } = useMyProfile(user?.id ?? '');
  return (
    <ProfileForm key={existing?.id ?? 'new'} existing={existing ?? null} />
  );
}

function localNumber(e164: string | null | undefined): string {
  return e164 ? e164.replace(/^\+91/, '') : '';
}

function ProfileForm({ existing }: { existing: Profile | null }) {
  const navigation = useNavigation();
  const user = useAppSelector(selectUser);
  const save = useSaveProfile(
    user?.id ?? '',
    user?.phone ? `+${user.phone}` : undefined,
  );
  const editing = !!existing;

  const [name, setName] = useState(existing?.name ?? '');
  const [city, setCity] = useState(existing?.city ?? '');
  const [bikeMake, setBikeMake] = useState(existing?.bike_make ?? '');
  const [bikeModel, setBikeModel] = useState(existing?.bike_model ?? '');
  const [bikeCc, setBikeCc] = useState(
    existing?.bike_cc ? String(existing.bike_cc) : '',
  );
  const [emergencyName, setEmergencyName] = useState(
    existing?.emergency_contact_name ?? '',
  );
  const [emergencyPhone, setEmergencyPhone] = useState(
    localNumber(existing?.emergency_contact_phone),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  function onSave() {
    const next: Record<string, string> = {};
    if (!name.trim()) {
      next.name = 'Tell riders what to call you';
    }
    const cc = bikeCc ? Number(bikeCc) : null;
    if (cc !== null && (!Number.isInteger(cc) || cc < 50 || cc > 3000)) {
      next.bikeCc = 'Engine size should be between 50 and 3000 cc';
    }
    const ePhone = emergencyPhone ? toIndianE164(emergencyPhone) : null;
    if (emergencyPhone && !ePhone) {
      next.emergencyPhone = 'Enter a 10-digit Indian mobile number';
    }
    setErrors(next);
    if (Object.keys(next).length) {
      return;
    }
    save.mutate(
      {
        name: name.trim(),
        city: city.trim() || null,
        bike_make: bikeMake.trim() || null,
        bike_model: bikeModel.trim() || null,
        bike_cc: cc,
        emergency_contact_name: emergencyName.trim() || null,
        emergency_contact_phone: ePhone,
      },
      {
        onSuccess: () => {
          if (editing && navigation.canGoBack()) {
            navigation.goBack();
          }
        },
      },
    );
  }

  return (
    <Screen edges={editing ? ['bottom'] : ['top', 'bottom']}>
      {!editing ? (
        <>
          <Text style={styles.title} accessibilityRole="header">
            Set up your rider profile
          </Text>
          <Text style={styles.subtitle}>
            Organisers see this when you ask to join a trip.
          </Text>
        </>
      ) : null}
      <TextField
        label="Your name"
        value={name}
        onChangeText={setName}
        error={errors.name}
      />
      <TextField
        label="City"
        placeholder="Bengaluru"
        value={city}
        onChangeText={setCity}
      />
      <Text style={styles.section}>My motorcycle</Text>
      <TextField
        label="Make"
        placeholder="Royal Enfield"
        value={bikeMake}
        onChangeText={setBikeMake}
      />
      <TextField
        label="Model"
        placeholder="Himalayan 450"
        value={bikeModel}
        onChangeText={setBikeModel}
      />
      <TextField
        label="Engine (cc)"
        keyboardType="number-pad"
        value={bikeCc}
        onChangeText={setBikeCc}
        error={errors.bikeCc}
        maxLength={4}
      />
      <Text style={styles.section}>Emergency contact</Text>
      <TextField
        label="Name"
        value={emergencyName}
        onChangeText={setEmergencyName}
      />
      <TextField
        label="Mobile number"
        keyboardType="phone-pad"
        value={emergencyPhone}
        onChangeText={setEmergencyPhone}
        error={errors.emergencyPhone}
      />
      {save.error ? (
        <Text style={styles.error}>{save.error.message}</Text>
      ) : null}
      <Button
        title={editing ? 'Save changes' : 'Save and continue'}
        onPress={onSave}
        loading={save.isPending}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, marginBottom: spacing.sm },
  subtitle: { ...typography.caption, marginBottom: spacing.lg },
  section: {
    ...typography.heading,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  error: {
    color: colors.danger,
    fontFamily: fonts.regular,
    marginBottom: spacing.md,
  },
});
