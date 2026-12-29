import { isViewing, screenForNotification, staleTags } from '../routes';

const rider = [
  'Tabs',
  'TripDetails',
  'Payment',
  'Chat',
  'DirectChat',
  'YourTrip',
];
const organiser = [...rider, 'ManageTrip', 'TripChats'];
const trip = { tripId: 't1', tripTitle: 'Spiti loop' };

describe('screenForNotification', () => {
  it('takes organisers to Manage trip for join requests', () => {
    expect(
      screenForNotification({ type: 'join_request', ...trip }, organiser),
    ).toEqual({
      name: 'ManageTrip',
      params: { tripId: 't1', title: 'Spiti loop' },
    });
  });

  it('falls back to Your trip in rider mode', () => {
    expect(
      screenForNotification({ type: 'rider_paid', ...trip }, rider),
    ).toEqual({
      name: 'YourTrip',
      params: { tripId: 't1', title: 'Spiti loop' },
    });
  });

  it('takes approved riders and reminders to payment', () => {
    for (const type of ['request_approved', 'payment_reminder']) {
      expect(screenForNotification({ type, ...trip }, rider)).toEqual({
        name: 'Payment',
        params: { tripId: 't1' },
      });
    }
  });

  it('opens booking news on Your trip', () => {
    for (const type of ['request_declined', 'trip_cancelled', 'refund']) {
      expect(screenForNotification({ type, ...trip }, rider)?.name).toBe(
        'YourTrip',
      );
    }
  });

  it('opens the group chat and private chats', () => {
    expect(
      screenForNotification({ type: 'group_message', ...trip }, rider),
    ).toEqual({ name: 'Chat', params: { tripId: 't1', title: 'Spiti loop' } });
    expect(
      screenForNotification(
        { type: 'chat_request', chatId: 'c1', name: 'Priya', ...trip },
        rider,
      ),
    ).toEqual({
      name: 'DirectChat',
      params: { chatId: 'c1', name: 'Priya', tripTitle: 'Spiti loop' },
    });
  });

  it('opens announcements in the group chat', () => {
    expect(
      screenForNotification({ type: 'announcement', ...trip }, rider)?.name,
    ).toBe('Chat');
    expect(
      isViewing(
        { type: 'announcement', tripId: 't1' },
        { name: 'Chat', params: { tripId: 't1' } },
      ),
    ).toBe(true);
  });

  it('ignores unknown or incomplete notifications', () => {
    expect(screenForNotification({ type: 'something_new' }, rider)).toBeNull();
    expect(screenForNotification({ type: 'group_message' }, rider)).toBeNull();
  });
});

describe('isViewing', () => {
  it('knows when that chat is already open', () => {
    const chat = { name: 'Chat', params: { tripId: 't1', title: 'x' } };
    expect(isViewing({ type: 'group_message', tripId: 't1' }, chat)).toBe(true);
    expect(isViewing({ type: 'group_message', tripId: 't2' }, chat)).toBe(
      false,
    );
    const dm = { name: 'DirectChat', params: { chatId: 'c1' } };
    expect(isViewing({ type: 'direct_message', chatId: 'c1' }, dm)).toBe(true);
    expect(isViewing({ type: 'refund', tripId: 't1' }, chat)).toBe(false);
    expect(isViewing({ type: 'group_message' }, undefined)).toBe(false);
  });
});

describe('staleTags', () => {
  it('refreshes bookings and requests', () => {
    expect(staleTags({ type: 'request_approved' })).toContain('MyTrips');
    expect(staleTags({ type: 'join_request' })).toContain('TripRequests');
    expect(staleTags({ type: 'nope' })).toEqual([]);
  });
});
