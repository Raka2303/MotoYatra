import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { selectUser } from '@/features/auth/authSlice';
import {
  useMyOrganiser,
  useRenameOrganiserMutation,
} from '@/features/organiser/api';
import type { Profile, UserRole } from '@/lib/database.types';
import { toIndianE164 } from '@/lib/format';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import {
  useCompleteSignUpMutation,
  useMyProfile,
  useSaveProfileMutation,
  type ProfileInput,
} from './api';

/** First-time sign-up (choose a role, then the profile), and "Edit profile" later. */
export function ProfileFormScreen() {
  const user = useAppSelector(selectUser);
  const { data: existing } = useMyProfile(user?.id ?? '');
  const [role, setRole] = useState<UserRole | null>(null);

  if (existing) {
    return (
      <ProfileForm key={existing.id} existing={existing} role={existing.role} />
    );
  }
  if (!role) {
    return <RolePicker onPick={setRole} />;
  }
  return (
    <ProfileForm
      key={role}
      existing={null}
      role={role}
      onBack={() => setRole(null)}
    />
  );
}

const ROLES: {
  role: UserRole;
  icon: IconName;
  title: string;
  text: string;
  note: string;
}[] = [
  {
    role: 'rider',
    icon: 'motorcycle',
    title: 'I want to ride',
    text: 'Find group trips, book a seat and ride with others.',
    note: 'Organisers see your bike and city when you ask to join a trip.',
  },
  {
    role: 'organiser',
    icon: 'flag',
    title: 'I organise trips',
    text: 'List trips, approve riders, and get paid through MotoYatra.',
    note: 'Organisers verify PAN, bank account and GST (if registered) before their first trip goes live.',
  },
];

export function RolePicker({ onPick }: { onPick: (role: UserRole) => void }) {
  const [selected, setSelected] = useState<UserRole>('rider');
  const current = ROLES.find(r => r.role === selected)!;
  return (
    <Screen
      footer={
        <Button
          title={
            selected === 'rider' ? 'Continue as rider' : 'Continue as organiser'
          }
          onPress={() => onPick(selected)}
        />
      }
    >
      <Text style={styles.title} accessibilityRole="header">
        How will you use MotoYatra?
      </Text>
      <Text style={styles.subtitle}>
        You can switch later from your profile. Organisers can still join other
        trips as riders.
      </Text>
      <View style={styles.roles} accessibilityRole="radiogroup">
        {ROLES.map(r => {
          const on = r.role === selected;
          return (
            <Pressable
              key={r.role}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${r.title}. ${r.text}`}
              onPress={() => setSelected(r.role)}
              style={[styles.roleCard, on && styles.roleCardOn]}
            >
              <View style={styles.roleIcon}>
                <Icon
                  name={r.icon}
                  size={26}
                  color={colors.primaryDark}
                  strokeWidth={1.8}
                />
              </View>
              <View style={styles.roleText}>
                <Text style={styles.roleTitle}>{r.title}</Text>
                <Text style={typography.caption}>{r.text}</Text>
              </View>
              <View style={[styles.radio, on && styles.radioOn]}>
                {on ? <View style={styles.radioDot} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.note}>
        <Text style={typography.caption}>{current.note}</Text>
      </View>
    </Screen>
  );
}

function localNumber(e164: string | null | undefined): string {
  return e164 ? e164.replace(/^\+91/, '') : '';
}

type FormProps = {
  existing: Profile | null;
  role: UserRole;
  onBack?: () => void;
};

function ProfileForm({ existing, role, onBack }: FormProps) {
  const navigation = useNavigation();
  const user = useAppSelector(selectUser);
  const userId = user?.id ?? '';
  const phone = user?.phone ? `+${user.phone}` : undefined;
  const [saveProfile, save] = useSaveProfileMutation();
  const [completeSignUp, signUp] = useCompleteSignUpMutation();
  const editing = !!existing;
  const isRider = role === 'rider';
  const mutation = editing ? save : signUp;

  const [name, setName] = useState(existing?.name ?? '');
  const { data: organiser } = useMyOrganiser(!isRider && editing ? userId : '');
  const [renameOrganiser, rename] = useRenameOrganiserMutation();
  const [organiserName, setOrganiserName] = useState('');
  useEffect(() => {
    if (organiser) {
      setOrganiserName(organiser.display_name);
    }
  }, [organiser]);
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
      next.name = isRider ? 'Tell riders what to call you' : 'Enter your name';
    }
    if (
      !isRider &&
      (!editing || organiser) &&
      organiserName.trim().length < 2
    ) {
      next.organiserName = 'Enter the name riders will see';
    }
    const cc = isRider && bikeCc ? Number(bikeCc) : null;
    if (cc !== null && (!Number.isInteger(cc) || cc < 50 || cc > 3000)) {
      next.bikeCc = 'Engine size should be between 50 and 3000 cc';
    }
    const ePhone =
      isRider && emergencyPhone ? toIndianE164(emergencyPhone) : null;
    if (isRider && emergencyPhone && !ePhone) {
      next.emergencyPhone = 'Enter a 10-digit Indian mobile number';
    }
    setErrors(next);
    if (Object.keys(next).length) {
      return;
    }
    const riderFields = {
      bike_make: bikeMake.trim() || null,
      bike_model: bikeModel.trim() || null,
      bike_cc: cc,
      emergency_contact_name: emergencyName.trim() || null,
      emergency_contact_phone: ePhone,
    };
    // In organiser mode the rider fields aren't shown, so leave them as they are.
    const input: Partial<ProfileInput> = {
      name: name.trim(),
      city: city.trim() || null,
      ...(isRider ? riderFields : {}),
    };
    if (editing) {
      saveProfile({ userId, input })
        .unwrap()
        .then(async () => {
          if (organiser && organiserName.trim() !== organiser.display_name) {
            await renameOrganiser({
              userId,
              displayName: organiserName.trim(),
            }).unwrap();
          }
          if (navigation.canGoBack()) {
            navigation.goBack();
          }
        })
        .catch(() => undefined); // shown above the save button
    } else {
      completeSignUp({
        userId,
        phone,
        input: {
          name: input.name!,
          city: input.city ?? null,
          ...riderFields,
          role,
          organiserName: organiserName.trim(),
        },
      });
    }
  }

  return (
    <Screen edges={editing ? ['bottom'] : ['top', 'bottom']}>
      {!editing ? (
        <>
          {onBack ? (
            <Pressable
              accessibilityRole="button"
              onPress={onBack}
              style={styles.backLink}
            >
              <Text style={styles.backLinkText}>← Change account type</Text>
            </Pressable>
          ) : null}
          <Text style={styles.title} accessibilityRole="header">
            {isRider
              ? 'Set up your rider profile'
              : 'Set up your organiser account'}
          </Text>
          <Text style={styles.subtitle}>
            {isRider
              ? 'Organisers see this when you ask to join a trip.'
              : 'Riders see your organiser name on every trip you run.'}
          </Text>
        </>
      ) : null}
      <TextField
        label="Your name"
        value={name}
        onChangeText={setName}
        error={errors.name}
      />
      {!isRider && (!editing || organiser) ? (
        <TextField
          label="Organiser name"
          placeholder="Himalayan Riders Co."
          value={organiserName}
          onChangeText={setOrganiserName}
          error={errors.organiserName}
          maxLength={80}
        />
      ) : null}
      <TextField
        label="City"
        placeholder="Bengaluru"
        value={city}
        onChangeText={setCity}
      />
      {isRider ? (
        <>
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
        </>
      ) : null}
      {mutation.error ? (
        <Text style={styles.error}>{mutation.error.message}</Text>
      ) : null}
      {rename.error ? (
        <Text style={styles.error}>{rename.error.message}</Text>
      ) : null}
      <Button
        title={editing ? 'Save changes' : 'Save and continue'}
        onPress={onSave}
        loading={mutation.isLoading || rename.isLoading}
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
  roles: { gap: 14 },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.borderSoft,
  },
  roleCardOn: { borderColor: colors.primary, backgroundColor: '#FAF5FF' },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.textFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.primary },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  note: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    padding: 14,
    marginTop: spacing.md,
  },
  roleIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleText: { flex: 1, gap: 4 },
  roleTitle: {
    fontFamily: fonts.headingSemibold,
    fontSize: 18,
    color: colors.text,
  },
  backLink: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    marginBottom: spacing.sm,
  },
  backLinkText: {
    fontSize: 14,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
});
