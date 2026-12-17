import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { ensureCaptured, type PaymentsConfig, refundPayment } from './razorpay.ts';

export type CaptureResult =
  | { status: 'paid'; registrationId: string }
  | { status: 'refunded'; registrationId: string; message: string };

/**
 * Marks the order's registration paid. If the seat was given away meanwhile
 * (the rider paid after their 24 hours ran out and the trip filled up, or
 * after cancelling), refunds the payment in full instead.
 */
export async function capturePayment(
  admin: SupabaseClient,
  config: PaymentsConfig,
  orderId: string,
  paymentId: string,
): Promise<CaptureResult> {
  const { data: order } = await admin
    .from('payments')
    .select('amount_paise')
    .eq('provider_order_id', orderId)
    .maybeSingle();
  if (!order) {
    throw new Error(`Unknown order ${orderId}`);
  }
  await ensureCaptured(config, paymentId, orderId, order.amount_paise);

  const { data, error } = await admin.rpc('mark_payment_captured', { p_order_id: orderId, p_payment_id: paymentId });
  if (!error) {
    return { status: 'paid', registrationId: data.id };
  }
  if (!error.message.includes('seat_unavailable')) {
    throw new Error(error.message);
  }
  const { data: pay } = await admin
    .from('payments')
    .select('id, registration_id, amount_paise, refund_amount_paise')
    .eq('provider_order_id', orderId)
    .single();
  if (!pay) {
    throw new Error(`Unknown order ${orderId}`);
  }
  if (pay.refund_amount_paise < pay.amount_paise) {
    const refund = await refundPayment(config, paymentId, pay.amount_paise);
    await admin.rpc('record_refund', {
      p_payment_id: pay.id,
      p_refund_paise: pay.amount_paise,
      p_refund_id: refund.id,
    });
  }
  return {
    status: 'refunded',
    registrationId: pay.registration_id,
    message: 'Sorry, this seat was no longer available. Your payment has been refunded in full.',
  };
}
