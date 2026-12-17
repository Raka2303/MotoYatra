import RazorpayCheckout from 'react-native-razorpay';
import { colors } from '@/theme';
import type { Order } from './api';

export type CheckoutResult = { paymentId: string; signature: string };

export class CheckoutCancelled extends Error {
  constructor() {
    super('Payment cancelled');
  }
}

/**
 * Opens Razorpay checkout (UPI, cards, netbanking) for the order. With local
 * simulated payments it skips Razorpay and returns a fake payment, which the
 * server accepts only when PAYMENTS_SIMULATE is on.
 */
export async function openCheckout(
  order: Order,
  prefill: { name?: string; contact?: string },
): Promise<CheckoutResult> {
  if (order.simulate) {
    return { paymentId: `pay_sim_${Date.now()}`, signature: 'simulated' };
  }
  try {
    const result = await RazorpayCheckout.open({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'MotoYatra',
      description: order.description,
      prefill,
      theme: { color: colors.primary },
    });
    return {
      paymentId: result.razorpay_payment_id,
      signature: result.razorpay_signature,
    };
  } catch (e) {
    // Razorpay rejects with { code, description }; code 0 / 2 means the rider closed checkout.
    const err = e as { code?: number; description?: string };
    if (err?.code === 0 || err?.code === 2) {
      throw new CheckoutCancelled();
    }
    throw new Error(err?.description ?? 'Payment failed. No money was taken.');
  }
}
