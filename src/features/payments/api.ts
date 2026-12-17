import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { organisedTripsKey } from '@/features/organiser/api';
import { tripsKey } from '@/features/trips/api';
import { myTripsKey } from '@/features/trips/myTripsApi';
import {
  myRegistrationKey,
  privateDetailsKey,
  tripKey,
} from '@/features/trips/tripDetailsApi';
import type { Payment } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

/** Calls a Supabase Edge Function and turns its { error } reply into a readable Error. */
export async function callFunction<T>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const reply = await error.context.json().catch(() => null);
      throw new Error(reply?.error ?? 'Something went wrong. Try again.');
    }
    throw new Error(
      'Could not reach MotoYatra. Check your connection and try again.',
    );
  }
  return data as T;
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

/** Refreshes everything that changes when a seat is paid, cancelled or refunded. */
export function useRefreshBooking(tripId: string, userId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({
      queryKey: myRegistrationKey(tripId, userId),
    });
    queryClient.invalidateQueries({ queryKey: privateDetailsKey(tripId) });
    queryClient.invalidateQueries({ queryKey: tripKey(tripId) });
    queryClient.invalidateQueries({ queryKey: tripsKey });
    queryClient.invalidateQueries({ queryKey: myTripsKey(userId) });
    queryClient.invalidateQueries({ queryKey: ['payment'] });
  };
}

/** The rider's latest payment for a registration (for the receipt). */
export function usePayment(registrationId: string) {
  return useQuery({
    queryKey: ['payment', registrationId],
    queryFn: async () => {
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
    },
  });
}

/** What the rider would get back if they cancelled their paid seat today, in paise. */
export function useRefundQuote(
  registrationId: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['refund-quote', registrationId],
    enabled: enabled && !!registrationId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('refund_quote', {
        p_registration_id: registrationId,
      });
      if (error) {
        throw error;
      }
      return Number(data ?? 0);
    },
  });
}

export function useCancelBooking(tripId: string, userId: string) {
  const refresh = useRefreshBooking(tripId, userId);
  return useMutation({
    mutationFn: (registrationId: string) =>
      callFunction<{ refundPaise: number }>('cancel-booking', {
        registrationId,
      }),
    onSuccess: refresh,
  });
}

export function useCancelTrip(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tripId: string) =>
      callFunction<{ refunded: number }>('cancel-trip', { tripId }),
    onSettled: (_data, _error, tripId) => {
      queryClient.invalidateQueries({ queryKey: organisedTripsKey(userId) });
      queryClient.invalidateQueries({ queryKey: tripKey(tripId) });
      queryClient.invalidateQueries({ queryKey: ['trip-edit', tripId] });
      queryClient.invalidateQueries({ queryKey: tripsKey });
    },
  });
}
