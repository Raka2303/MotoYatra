import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/components/Button';
import { colors, spacing, typography } from '@/theme';
import { useUpcomingTrips } from './api';
import { TripCard } from './TripCard';

export function TripListScreen() {
  const { data, isLoading, isError, error, refetch, isRefetching } =
    useUpcomingTrips();

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError) {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>Couldn't load trips. {error.message}</Text>
        <Button title="Try again" onPress={() => refetch()} />
      </View>
    );
  }

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.content}
      data={data}
      keyExtractor={trip => trip.id}
      renderItem={({ item }) => <TripCard trip={item} />}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => {
            refetch();
          }}
        />
      }
      ListEmptyComponent={
        <Text style={styles.message}>
          No upcoming trips yet. Check back soon, new rides are added every
          week.
        </Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: colors.background },
  content: { padding: spacing.md },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  message: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
});
