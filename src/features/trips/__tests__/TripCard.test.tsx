import { render, screen } from '@testing-library/react-native';
import React from 'react';
import type { Trip } from '@/lib/database.types';
import { TripCard } from '../TripCard';

const trip: Trip = {
  id: 't1',
  organiser_id: 'o1',
  title: 'Spiti loop',
  start_date: '2027-06-10',
  end_date: '2027-06-18',
  start_city: 'Chandigarh',
  price_paise: 2500000,
  seats: 12,
  min_cc: 350,
  status: 'published',
  cover_url: null,
  public_summary: null,
  auto_approve: false,
  created_at: '',
  updated_at: '',
};

it('shows the trip summary', async () => {
  await render(<TripCard trip={trip} />);
  expect(screen.getByText('Spiti loop')).toBeTruthy();
  expect(screen.getByText('₹25,000')).toBeTruthy();
  expect(screen.getByText('350 cc and above')).toBeTruthy();
});

it('marks a full trip', async () => {
  await render(<TripCard trip={{ ...trip, status: 'full' }} />);
  expect(screen.getByText('Full')).toBeTruthy();
});
