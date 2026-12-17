// Razorpay helpers shared by the payment functions.
// Docs: https://razorpay.com/docs/api/orders/ and
// https://razorpay.com/docs/payments/server-integration/nodejs/payment-gateway/build-integration/

export type PaymentsConfig = {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  /** Local development only: fake orders and payments, no Razorpay calls. */
  simulate: boolean;
};

export function readConfig(env: (name: string) => string | undefined): PaymentsConfig {
  const simulate = env('PAYMENTS_SIMULATE') === 'true';
  const keyId = env('RAZORPAY_KEY_ID') ?? '';
  const keySecret = env('RAZORPAY_KEY_SECRET') ?? '';
  if (!simulate && (!keyId || !keySecret)) {
    throw new Error('Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or PAYMENTS_SIMULATE=true for local testing');
  }
  return { keyId, keySecret, webhookSecret: env('RAZORPAY_WEBHOOK_SECRET') ?? '', simulate };
}

export const SIMULATED_SIGNATURE = 'simulated';

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Constant-time comparison of two hex strings. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/** Checks the signature checkout returns: HMAC-SHA256(order_id|payment_id, key_secret). */
export async function verifyPaymentSignature(
  config: PaymentsConfig,
  orderId: string,
  paymentId: string,
  signature: string,
): Promise<boolean> {
  if (config.simulate) {
    return signature === SIMULATED_SIGNATURE && orderId.startsWith('order_sim_');
  }
  return safeEqual(await hmacSha256Hex(config.keySecret, `${orderId}|${paymentId}`), signature);
}

/** Checks the X-Razorpay-Signature header: HMAC-SHA256(raw body, webhook secret). */
export async function verifyWebhookSignature(secret: string, rawBody: string, signature: string): Promise<boolean> {
  if (!secret || !signature) {
    return false;
  }
  return safeEqual(await hmacSha256Hex(secret, rawBody), signature);
}

function authHeader(config: PaymentsConfig): string {
  return `Basic ${btoa(`${config.keyId}:${config.keySecret}`)}`;
}

async function call<T>(config: PaymentsConfig, path: string, body?: unknown): Promise<T> {
  // Send Content-Type only with a body: Razorpay rejects a GET that claims a
  // JSON body it doesn't have ("invalid request sent").
  const headers: Record<string, string> = { Authorization: authHeader(config) };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const method = body === undefined ? 'GET' : 'POST';
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: { error?: { description?: string; field?: string; reason?: string } } | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Not JSON; the raw text goes in the error below.
  }
  if (!res.ok) {
    console.error(
      'razorpay',
      method,
      path,
      body === undefined ? '' : JSON.stringify(body),
      res.status,
      text.slice(0, 500),
    );
    const e = json?.error;
    const detail = [e?.description, e?.field && `field: ${e.field}`, e?.reason && `reason: ${e.reason}`]
      .filter(Boolean)
      .join(', ');
    throw new Error(`Razorpay ${method} ${path.split('/').slice(0, 2).join('/')} failed: ${detail || res.status}`);
  }
  return json as T;
}

export type Order = { id: string; amount: number; currency: string };

export function createOrder(
  config: PaymentsConfig,
  amountPaise: number,
  receipt: string,
  notes: Record<string, string>,
): Promise<Order> {
  if (config.simulate) {
    return Promise.resolve({
      id: `order_sim_${crypto.randomUUID().slice(0, 12)}`,
      amount: amountPaise,
      currency: 'INR',
    });
  }
  return call<Order>(config, '/orders', { amount: amountPaise, currency: 'INR', receipt, notes });
}

export type Refund = { id: string; amount: number };

export function refundPayment(config: PaymentsConfig, paymentId: string, amountPaise: number): Promise<Refund> {
  if (config.simulate || paymentId.startsWith('pay_sim_')) {
    return Promise.resolve({ id: `rfnd_sim_${crypto.randomUUID().slice(0, 12)}`, amount: amountPaise });
  }
  // Send only the amount. A normal (5-7 day) refund is the default; passing
  // `speed` explicitly got a bare "invalid request sent" from Razorpay on a
  // test-mode wallet payment that the Dashboard refunded fine.
  return call<Refund>(config, `/payments/${paymentId}/refund`, { amount: Math.round(amountPaise) });
}

export type RazorpayPayment = { id: string; order_id: string; amount: number; status: string };

/**
 * Makes sure Razorpay has captured the payment. If the account isn't set to
 * capture automatically, a successful checkout leaves the payment
 * "authorized"; it can't be refunded (and is auto-refunded by Razorpay after
 * a few days) until we capture it.
 */
export async function ensureCaptured(
  config: PaymentsConfig,
  paymentId: string,
  orderId: string,
  amountPaise: number,
): Promise<void> {
  if (config.simulate || paymentId.startsWith('pay_sim_')) {
    return;
  }
  const payment = await call<RazorpayPayment>(config, `/payments/${paymentId}`);
  if (payment.order_id !== orderId || payment.amount !== amountPaise) {
    throw new Error('Payment does not match the order');
  }
  if (payment.status === 'authorized') {
    await call(config, `/payments/${paymentId}/capture`, { amount: amountPaise, currency: 'INR' });
  } else if (payment.status !== 'captured') {
    throw new Error(`Payment is ${payment.status}, not captured`);
  }
}
