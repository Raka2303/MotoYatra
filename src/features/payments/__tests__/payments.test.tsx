import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';
import RazorpayCheckout from 'react-native-razorpay';
import { confirmPayment, createOrder } from '../api';
import { CheckoutCancelled, openCheckout } from '../checkout';
import { PaymentScreen, WAIVER_TEXT } from '../PaymentScreen';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/store', () => ({
  useAppSelector: () => ({ id: 'rider-1', phone: '919999900003' }),
}));
jest.mock('@/features/trips/tripDetailsApi', () => ({
  useTripQuery: () => ({
    data: {
      id: 'trip-1',
      title: 'Spiti Valley Circuit',
      start_date: '2027-06-06',
      end_date: '2027-06-14',
      start_city: 'Manali',
      price_paise: 3_850_000,
      cancellation_policy: 'flexible',
    },
  }),
  useMyRegistration: () => ({
    data: {
      id: 'reg-1',
      status: 'approved',
      payment_due_at: '2027-01-11T10:00:00Z',
    },
  }),
}));
jest.mock('@/features/profile/api', () => ({
  useMyProfile: () => ({
    data: { name: 'Priya Nair', phone: '+919999900003' },
  }),
}));
jest.mock('../api', () => ({
  createOrder: jest.fn(),
  confirmPayment: jest.fn(),
  useRefreshBooking: () => jest.fn(),
}));

const order = {
  orderId: 'order_1',
  amount: 3_850_000,
  currency: 'INR',
  keyId: 'rzp_test_1',
  simulate: false,
  description: 'Spiti Valley Circuit',
};

const navigation = { replace: jest.fn() };
const route = {
  key: 'Payment',
  name: 'Payment' as const,
  params: { tripId: 'trip-1' },
};

beforeEach(() => jest.clearAllMocks());

describe('checkout', () => {
  it('skips Razorpay for simulated orders', async () => {
    const result = await openCheckout({ ...order, simulate: true }, {});
    expect(result.signature).toBe('simulated');
    expect(RazorpayCheckout.open).not.toHaveBeenCalled();
  });

  it('opens Razorpay with the order and returns the signed payment', async () => {
    (RazorpayCheckout.open as jest.Mock).mockResolvedValue({
      razorpay_payment_id: 'pay_1',
      razorpay_order_id: 'order_1',
      razorpay_signature: 'sig',
    });
    await expect(openCheckout(order, { name: 'Priya' })).resolves.toEqual({
      paymentId: 'pay_1',
      signature: 'sig',
    });
    expect(RazorpayCheckout.open).toHaveBeenCalledWith(
      expect.objectContaining({
        key: 'rzp_test_1',
        order_id: 'order_1',
        amount: 3_850_000,
        currency: 'INR',
      }),
    );
  });

  it('treats closing checkout as a cancel, not an error', async () => {
    (RazorpayCheckout.open as jest.Mock).mockRejectedValue({
      code: 2,
      description: 'Payment cancelled by user',
    });
    await expect(openCheckout(order, {})).rejects.toBeInstanceOf(
      CheckoutCancelled,
    );
  });
});

// The first render loads and transforms the whole screen tree (about 2.5 s
// locally, slower on CI runners), so allow more than Jest's 5 s default.
describe('pay screen', () => {
  jest.setTimeout(20_000);

  it('needs the waiver, then pays and shows the receipt', async () => {
    (createOrder as jest.Mock).mockResolvedValue(order);
    (RazorpayCheckout.open as jest.Mock).mockResolvedValue({
      razorpay_payment_id: 'pay_1',
      razorpay_order_id: 'order_1',
      razorpay_signature: 'sig',
    });
    (confirmPayment as jest.Mock).mockResolvedValue({
      status: 'paid',
      registrationId: 'reg-1',
    });

    await render(
      <PaymentScreen route={route} navigation={navigation as any} />,
    );
    expect(
      screen.getByText(
        'Free until 15 days before. If the organiser cancels the trip, you get a full refund.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText('Your seat is held until 11 Jan, 3:30 pm.'),
    ).toBeTruthy();

    await fireEvent.press(screen.getByText('Pay ₹38,500'));
    expect(createOrder).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText(WAIVER_TEXT));
    await fireEvent.press(screen.getByText('Pay ₹38,500'));
    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith('Receipt', {
        tripId: 'trip-1',
        registrationId: 'reg-1',
        notice: undefined,
      }),
    );
    expect(confirmPayment).toHaveBeenCalledWith('order_1', 'pay_1', 'sig');
  });

  it('keeps the seat held when the rider closes checkout', async () => {
    (createOrder as jest.Mock).mockResolvedValue(order);
    (RazorpayCheckout.open as jest.Mock).mockRejectedValue({ code: 0 });
    await render(
      <PaymentScreen route={route} navigation={navigation as any} />,
    );
    await fireEvent.press(screen.getByText(WAIVER_TEXT));
    await fireEvent.press(screen.getByText('Pay ₹38,500'));
    expect(
      await screen.findByText(
        'Payment cancelled. Your seat is still held until 11 Jan, 3:30 pm.',
      ),
    ).toBeTruthy();
    expect(confirmPayment).not.toHaveBeenCalled();
  });
});

describe('function errors', () => {
  const { functionErrorMessage } = jest.requireActual('../api');
  const res = (status: number, body: string) =>
    ({ status, text: () => Promise.resolve(body) } as unknown as Response);

  it('shows the server message', async () => {
    expect(
      await functionErrorMessage(res(400, '{"error":"Booking not found"}')),
    ).toBe('Booking not found');
    expect(
      await functionErrorMessage(
        res(500, '{"code":"BOOT_ERROR","message":"Function failed to start"}'),
      ),
    ).toBe('Function failed to start');
  });

  it('falls back to the status and raw text', async () => {
    expect(await functionErrorMessage(res(502, 'Bad gateway'))).toBe(
      'Server error 502: Bad gateway',
    );
    expect(await functionErrorMessage(res(500, ''))).toBe(
      'Server error 500. Try again.',
    );
  });
});
