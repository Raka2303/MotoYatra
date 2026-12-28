import { skipToken } from '@reduxjs/toolkit/query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import type { Payment } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { useAppDispatch } from '@/store';
import { api, run } from '@/store/api';

/** Calls a Supabase Edge Function and turns its { error } reply into a readable Error. */
export async function callFunction<T>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      throw new Error(await functionErrorMessage(error.context as Response));
    }
    throw new Error(
      'Could not reach MotoYatra. Check your connection and try again.',
    );
  }
  return data as T;
}

/** Pulls a readable message out of a failed function response. */
export async function functionErrorMessage(res: Response): Promise<string> {
  const text = await res.text().catch(() => '');
  try {
    const body = JSON.parse(text);
    const message = body?.error ?? body?.message ?? body?.msg;
    if (typeof message === 'string' && message) {
      return message;
    }
  } catch {
    // Not JSON: fall through to the raw text.
  }
  const detail = text.trim().slice(0, 200);
  return detail
    ? `Server error ${res.status}: ${detail}`
    : `Server error ${res.status}. Try again.`;
}

export type Order = {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  simulate: boolean;
  description: string;
};

export type ConfirmResult =
  | { status: 'paid'; registrationId: string }
  | { status: 'refunded'; registrationId: string; message: string };

export function createOrder(registrationId: string): Promise<Order> {
  return callFunction<Order>('create-order', {
    registrationId,
    acceptWaiver: true,
  });
}

export function confirmPayment(
  orderId: string,
  paymentId: string,
  signature: string,
): Promise<ConfirmResult> {
  return callFunction<ConfirmResult>('verify-payment', {
    orderId,
    paymentId,
    signature,
  });
}

/** Everything that changes when a seat is paid, cancelled or refunded. */
const bookingTags = (tripId: string) =>
  [
    { type: 'Registration', id: tripId },
    { type: 'PrivateDetails', id: tripId },
    { type: 'Trip', id: tripId },
    'Trips',
    'MyTrips',
    'Payment',
    'RefundQuote',
    'Unread',
  ] as const;

const paymentsApi = api.injectEndpoints({
  endpoints: build => ({
    /** The rider's latest payment for a registration (for the receipt). */
    payment: build.query<Payment | null, string>({
      queryFn: registrationId =>
        run(async () => {
          const { data, error } = await supabase
            .from('payments')
            .select('*')
            .eq('registration_id', registrationId)
            .neq('status', 'created')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (error) {
            throw error;
          }
          return data as Payment | null;
        }),
      providesTags: ['Payment'],
    }),

    /** What the rider would get back if they cancelled their paid seat today, in paise. */
    refundQuote: build.query<number, string>({
      queryFn: registrationId =>
        run(async () => {
          const { data, error } = await supabase.rpc('refund_quote', {
            p_registration_id: registrationId,
          });
          if (error) {
            throw error;
          }
          return Number(data ?? 0);
        }),
      providesTags: ['RefundQuote'],
    }),

    cancelBooking: build.mutation<
      { refundPaise: number },
      { tripId: string; registrationId: string }
    >({
      queryFn: ({ registrationId }) =>
        run(() =>
          callFunction<{ refundPaise: number }>('cancel-booking', {
            registrationId,
          }),
        ),
      invalidatesTags: (_r, _e, { tripId }) => [...bookingTags(tripId)],
    }),

    cancelTrip: build.mutation<{ refunded: number }, string>({
      queryFn: tripId =>
        run(() =>
          callFunction<{ refunded: number }>('cancel-trip', { tripId }),
        ),
      invalidatesTags: (_r, _e, tripId) => [
        { type: 'Trip', id: tripId },
        { type: 'TripEdit', id: tripId },
        { type: 'TripRequests', id: tripId },
        'OrganisedTrips',
        'Trips',
      ],
    }),
  }),
});

export const {
  usePaymentQuery,
  useRefundQuoteQuery,
  useCancelBookingMutation,
  useCancelTripMutation,
} = paymentsApi;

/** Refreshes everything that changes when a seat is paid, cancelled or refunded. */
export function useRefreshBooking(tripId: string) {
  const dispatch = useAppDispatch();
  return () => {
    dispatch(api.util.invalidateTags([...bookingTags(tripId)]));
  };
}

export function useRefundQuote(
  registrationId: string | undefined,
  enabled: boolean,
) {
  return useRefundQuoteQuery(
    enabled && registrationId ? registrationId : skipToken,
  );
}
