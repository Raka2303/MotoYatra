import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import type { TripCardData } from '@/lib/database.types';
import { TripCard } from '../TripCard';

const trip: TripCardData = {
  id: 't1',
  organiser_id: 'o1',
  title: 'Spiti Valley Circuit',
  start_date: '2027-06-06',
  end_date: '2027-06-14',
  start_city: 'Manali',
  price_paise: 3850000,
  seats: 14,
  seats_left: 6,
  min_cc: 350,
  status: 'published',
  cover_url: null,
  public_summary: null,
  auto_approve: false,
  region: 'Himalaya',
  route_summary: 'Manali → Kaza → Chandratal → Shimla',
  difficulty: 'advanced',
  distance_km: 1250,
  inclusions: [],
  itinerary_outline: [],
  end_point: null,
  rental_price_paise: null,
  cancellation_policy: 'standard',
  created_at: '',
  updated_at: '',
};

it('shows the trip summary like the mockup card', async () => {
  await render(<TripCard trip={trip} />);
  expect(screen.getByText('Spiti Valley Circuit')).toBeTruthy();
  expect(screen.getByText('₹38,500')).toBeTruthy();
  expect(screen.getByText('9 days')).toBeTruthy();
  expect(screen.getByText('6 of 14 seats left')).toBeTruthy();
  expect(screen.getByText('Manali → Kaza → Chandratal → Shimla')).toBeTruthy();
  expect(screen.getByText('6–14 Jun')).toBeTruthy();
  expect(screen.getByText('Advanced')).toBeTruthy();
});

it('marks a full trip', async () => {
  await render(<TripCard trip={{ ...trip, seats_left: 0 }} />);
  expect(screen.getByText('Full')).toBeTruthy();
});

it('opens the trip when tapped', async () => {
  const onPress = jest.fn();
  await render(<TripCard trip={trip} onPress={onPress} />);
  await fireEvent.press(screen.getByRole('button'));
  expect(onPress).toHaveBeenCalled();
});
