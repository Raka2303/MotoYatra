import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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
import { useMyProfile } from '@/features/profile/api';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { filterTrips, regionsOf, useUpcomingTripsQuery } from './api';
import { TripCard } from './TripCard';

export function DiscoverScreen() {
  const insets = useSafeAreaInsets();
  const navigation =
    useNavigation<NativeStackNavigationProp<SignedInStackParamList>>();
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: profile } = useMyProfile(userId);
  const {
    data: trips = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useUpcomingTripsQuery();
  const pull = usePullToRefresh(refetch);

  const [query, setQuery] = useState('');
  const [region, setRegion] = useState('All');
  const regions = useMemo(() => regionsOf(trips), [trips]);
  const visible = useMemo(
    () => filterTrips(trips, query, region),
    [trips, query, region],
  );

  const countLabel = `${visible.length} ${
    visible.length === 1 ? 'trip' : 'trips'
  } open for booking`;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          {profile?.city ? (
            <Text style={typography.caption}>Riding from {profile.city}</Text>
          ) : null}
          <Text style={typography.title} accessibilityRole="header">
            Find your next ride
          </Text>
        </View>
        <View style={styles.search}>
          <Icon name="search" size={18} color={colors.textMuted} />
          <TextInput
            accessibilityLabel="Search trips"
            placeholder="Search destination, e.g. Spiti"
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {regions.map(label => {
            const selected = label === region;
            return (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setRegion(label)}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text
                  style={[
                    styles.chipLabel,
                    selected && styles.chipLabelSelected,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : isError ? (
        <View style={styles.center}>
          <Text style={styles.message}>
            Couldn't load trips. {error.message}
          </Text>
          <Button title="Try again" onPress={() => refetch()} />
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={trip => trip.id}
          renderItem={({ item }) => (
            <TripCard
              trip={item}
              onPress={() =>
                navigation.navigate('YourTrip', {
                  tripId: item.id,
                  title: item.title,
                })
              }
            />
          )}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={Separator}
          refreshControl={
            <RefreshControl
              refreshing={pull.refreshing}
              onRefresh={pull.onRefresh}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <View style={styles.listHeader}>
              <Text style={typography.heading}>{countLabel}</Text>
              <Text style={typography.caption}>Sorted by date</Text>
            </View>
          }
          ListEmptyComponent={
            <Text style={styles.message}>
              {trips.length
                ? 'No trips match your search. Try another destination or region.'
                : 'No upcoming trips yet. New rides are added every week.'}
            </Text>
          }
        />
      )}
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.lg, paddingBottom: 12, gap: 14 },
  titleBlock: { gap: 2 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: fonts.regular,
    color: colors.text,
    paddingVertical: 0,
  },
  chips: { gap: spacing.sm },
  chip: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipLabel: { fontSize: 14, fontFamily: fonts.medium, color: colors.text },
  chipLabelSelected: { color: colors.primaryText },
  list: {
    paddingHorizontal: spacing.lg,
    paddingTop: 4,
    paddingBottom: spacing.lg,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.md,
  },
  separator: { height: spacing.md },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  message: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
});
