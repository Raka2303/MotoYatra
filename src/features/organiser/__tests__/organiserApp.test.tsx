import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { RolePicker } from '@/features/profile/ProfileFormScreen';
import {
  organiserStats,
  payoutRows,
  tripTab,
  type OrganisedTrip,
} from '../api';
import {
  daysToGo,
  formatCompactRupees,
  statusActions,
} from '../ManageTripScreen';
import { OrganiserTripCard } from '../OrganiseScreen';
import {
  emptyTripForm,
  firstStepWithError,
  payoutPerRider,
  validateTrip,
  type TripFormValues,
} from '../tripForm';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const TODAY = '2027-01-10';

const trip = (over: Partial<OrganisedTrip>): OrganisedTrip =>
  ({
    id: 't1',
    title: 'Spiti Valley Circuit',
    start_date: '2027-06-06',
    end_date: '2027-06-14',
    status: 'published',
    seats: 14,
    seats_left: 12,
    price_paise: 3_850_000,
    registrations: [],
    ...over,
  } as OrganisedTrip);

const filled: TripFormValues = {
  ...emptyTripForm,
  title: 'Spiti Valley Circuit',
  startCity: 'Manali',
  endPoint: 'Shimla',
  startDate: '2027-06-06',
  endDate: '2027-06-14',
  difficulty: 'advanced',
  region: 'Himalaya',
  seats: 14,
  itinerary: [{ day: 'D1', title: 'Meet-up in Manali', note: '' }],
  priceRupees: '38,500',
  inclusions: ['Stays', 'Mechanic'],
};

describe('trip form', () => {
  it('saves a draft with just a name and dates', () => {
    const { errors, payload } = validateTrip(
      {
        ...emptyTripForm,
        title: 'Zanskar',
        startDate: '2027-08-10',
        endDate: '2027-08-20',
      },
      'draft',
      TODAY,
    );
    expect(errors).toEqual({});
    expect(payload?.trip.price_paise).toBe(0);
  });

  it('needs the full trip to publish, and points at the first step with a problem', () => {
    const { errors, payload } = validateTrip(
      { ...filled, priceRupees: '', itinerary: [] },
      'published',
      TODAY,
    );
    expect(payload).toBeNull();
    expect(errors.itinerary).toBeTruthy();
    expect(errors.priceRupees).toBeTruthy();
    expect(firstStepWithError(errors)).toBe(2);
  });

  it('builds the trip row in paise with the route and rental price', () => {
    const { payload } = validateTrip(
      { ...filled, rentalOffered: true, rentalPriceRupees: '12000' },
      'published',
      TODAY,
    );
    expect(payload?.trip).toMatchObject({
      price_paise: 3_850_000,
      rental_price_paise: 1_200_000,
      route_summary: 'Manali → Shimla',
      end_point: 'Shimla',
      inclusions: ['Stays', 'Mechanic'],
      cancellation_policy: 'standard',
    });
  });

  it('asks for a rental price when rentals are on', () => {
    const { errors } = validateTrip(
      { ...filled, rentalOffered: true },
      'published',
      TODAY,
    );
    expect(errors.rentalPriceRupees).toBeTruthy();
  });

  it("won't drop seats below riders already booked", () => {
    const { errors } = validateTrip(
      { ...filled, seats: 5 },
      'published',
      TODAY,
      8,
    );
    expect(errors.seats).toBe("Seats can't go below the 8 already booked");
  });

  it('works out the payout per rider after the fee', () => {
    expect(payoutPerRider('38500', 0.05)).toBe(36575);
    expect(payoutPerRider('', 0.05)).toBeNull();
  });
});

describe('organiser trips', () => {
  it('sorts trips into Live, Drafts and Past', () => {
    expect(tripTab({ status: 'draft', end_date: '2027-06-14' }, TODAY)).toBe(
      'drafts',
    );
    expect(
      tripTab({ status: 'published', end_date: '2027-06-14' }, TODAY),
    ).toBe('live');
    expect(tripTab({ status: 'full', end_date: '2027-06-14' }, TODAY)).toBe(
      'live',
    );
    expect(
      tripTab({ status: 'published', end_date: '2026-02-21' }, TODAY),
    ).toBe('past');
    expect(
      tripTab({ status: 'cancelled', end_date: '2027-06-14' }, TODAY),
    ).toBe('past');
  });

  it('adds up live trips, booked seats and new requests', () => {
    const stats = organiserStats(
      [
        trip({
          registrations: [
            { status: 'paid' },
            { status: 'approved' },
            { status: 'requested' },
          ],
        }),
        trip({ id: 't2', status: 'draft', registrations: [] }),
        trip({
          id: 't3',
          registrations: [{ status: 'requested' }, { status: 'rejected' }],
        }),
      ],
      TODAY,
    );
    expect(stats).toEqual({ liveTrips: 2, seatsBooked: 2, newRequests: 2 });
  });

  it('holds payouts until 3 days after the trip ends', () => {
    const rows = payoutRows(
      [
        trip({
          registrations: [
            { status: 'paid' },
            { status: 'paid' },
            { status: 'approved' },
          ],
        }),
        trip({
          id: 'past',
          title: 'Spiti Winter Run',
          start_date: '2026-02-14',
          end_date: '2026-02-21',
          status: 'completed',
          price_paise: 3_200_000,
          registrations: [{ status: 'paid' }],
        }),
      ],
      0.05,
      TODAY,
    );
    expect(
      rows.map(r => [
        r.title,
        r.riders,
        r.amountPaise,
        r.released,
        r.releaseDate,
      ]),
    ).toEqual([
      ['Spiti Valley Circuit', 2, 7_315_000, false, '2027-06-17'],
      ['Spiti Winter Run', 1, 3_040_000, true, '2026-02-24'],
    ]);
  });

  it('shows a trip card with seats and requests', async () => {
    const onPress = jest.fn();
    await render(
      <OrganiserTripCard
        trip={trip({
          registrations: [
            { status: 'paid' },
            { status: 'requested' },
            { status: 'requested' },
          ],
        })}
        tab="live"
        onPress={onPress}
      />,
    );
    expect(screen.getByText('1 of 14 seats filled')).toBeTruthy();
    expect(screen.getByText('2 requests')).toBeTruthy();
    expect(screen.getByText('Live')).toBeTruthy();
    await fireEvent.press(screen.getByText('Spiti Valley Circuit'));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('manage trip', () => {
  it('offers publish only to verified organisers, and unpublish only before anyone pays', () => {
    expect(statusActions('draft', true, 0).map(a => a.status)).toEqual([
      'published',
    ]);
    expect(statusActions('draft', false, 0)).toEqual([]);
    expect(statusActions('published', true, 0).map(a => a.status)).toEqual([
      'draft',
    ]);
    expect(statusActions('published', true, 2)).toEqual([]);
  });

  it('counts days to go and shortens money', () => {
    expect(daysToGo('2027-01-15', new Date(2027, 0, 10))).toBe(5);
    expect(daysToGo('2027-01-01', new Date(2027, 0, 10))).toBe(0);
    expect(formatCompactRupees(32_000_000)).toBe('₹3.2L');
    expect(formatCompactRupees(4_500_000)).toBe('₹45K');
  });
});

describe('role choice', () => {
  it('lets a new user pick organiser and continue', async () => {
    const onPick = jest.fn();
    await render(<RolePicker onPick={onPick} />);
    expect(screen.getByText('Continue as rider')).toBeTruthy();
    await fireEvent.press(screen.getByText('I organise trips'));
    expect(screen.getByText(/verify PAN, bank account and GST/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Continue as organiser'));
    expect(onPick).toHaveBeenCalledWith('organiser');
  });
});
