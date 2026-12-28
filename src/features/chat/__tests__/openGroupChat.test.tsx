import { renderHook } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { useOpenGroupChat } from '../useOpenGroupChat';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

type Button = { text: string; onPress?: () => void };
const buttons = () =>
  (jest.mocked(Alert.alert).mock.calls[0][2] ?? []) as Button[];

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

const trip = { tripId: 'trip-1', title: 'Spiti', isOrganiser: false };

describe('useOpenGroupChat', () => {
  it('opens the chat for paid riders', async () => {
    const { result } = await renderHook(() => useOpenGroupChat());
    result.current({ ...trip, registration: { status: 'paid' } });
    expect(mockNavigate).toHaveBeenCalledWith('Chat', {
      tripId: 'trip-1',
      title: 'Spiti',
    });
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('asks approved riders to pay, and takes them to payment', async () => {
    const { result } = await renderHook(() => useOpenGroupChat());
    result.current({ ...trip, registration: { status: 'approved' } });
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Group chat is for paid riders',
      expect.stringMatching(/Pay to confirm your seat/),
      expect.any(Array),
    );
    buttons()
      .find(b => b.text === 'Pay now')
      ?.onPress?.();
    expect(mockNavigate).toHaveBeenCalledWith('Payment', { tripId: 'trip-1' });
  });

  it('asks riders who are not on the trip to book a seat', async () => {
    const { result } = await renderHook(() => useOpenGroupChat());
    result.current({ ...trip, registration: null });
    buttons()
      .find(b => b.text === 'Book a seat')
      ?.onPress?.();
    expect(mockNavigate).toHaveBeenCalledWith('TripDetails', {
      tripId: 'trip-1',
    });
  });

  it('tells riders still waiting for approval', async () => {
    const { result } = await renderHook(() => useOpenGroupChat());
    result.current({ ...trip, registration: { status: 'requested' } });
    expect(buttons().map(b => b.text)).toEqual(['OK']);
  });
});
