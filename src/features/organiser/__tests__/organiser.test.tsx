import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { groupRequests, pendingCount, type TripRequest } from '../api';
import { RequestCard } from '../ManageTripScreen';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const rider = {
  id: 'r1',
  name: 'Priya Nair',
  city: 'Bengaluru',
  phone: '+919999900003',
  bike_make: 'KTM',
  bike_model: 'Adventure 390',
  bike_cc: 399,
  emergency_contact_name: null,
  emergency_contact_phone: null,
};

const req = (id: string, status: TripRequest['status']): TripRequest => ({
  id,
  status,
  requested_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  decided_at: null,
  paid_at: null,
  rider,
});

it('groups requests by what the organiser needs to do', () => {
  const g = groupRequests([
    req('a', 'requested'),
    req('b', 'approved'),
    req('c', 'paid'),
    req('d', 'waitlisted'),
    req('e', 'cancelled'),
    req('f', 'requested'),
  ]);
  expect(g.waiting.map(r => r.id)).toEqual(['a', 'f']);
  expect(g.approved.map(r => r.id)).toEqual(['b']);
  expect(g.paid.map(r => r.id)).toEqual(['c']);
  expect(g.waitlisted.map(r => r.id)).toEqual(['d']);
  expect(g.closed.map(r => r.id)).toEqual(['e']);
});

it('counts pending requests on a trip', () => {
  expect(
    pendingCount({
      registrations: [
        { status: 'requested' },
        { status: 'paid' },
        { status: 'requested' },
      ],
    }),
  ).toBe(2);
});

it('shows the rider and calls the chosen action', async () => {
  const onAction = jest.fn();
  await render(
    <RequestCard
      request={req('a', 'requested')}
      minCc={null}
      actions={[
        { decision: 'approved', label: 'Approve', kind: 'primary' },
        { decision: 'rejected', label: 'Decline', kind: 'danger' },
      ]}
      onAction={onAction}
      busy={false}
    />,
  );
  expect(screen.getByText('Priya Nair')).toBeTruthy();
  expect(screen.getByText('Bengaluru · asked 2 h ago')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Approve Priya Nair'));
  expect(onAction).toHaveBeenCalledWith(
    expect.objectContaining({ decision: 'approved' }),
  );
});

it("warns when the rider's bike is below the trip minimum", async () => {
  await render(
    <RequestCard
      request={req('a', 'requested')}
      minCc={450}
      actions={[]}
      onAction={() => {}}
      busy={false}
    />,
  );
  expect(screen.getByText("Below this trip's minimum of 450 cc")).toBeTruthy();
});
