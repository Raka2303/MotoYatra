import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import {
  ensureCaptured,
  readConfig,
  refundPayment,
  SIMULATED_SIGNATURE,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from './razorpay.ts';

const live = readConfig((name) => ({ RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 'secret' })[name]);
const sim = readConfig((name) => ({ PAYMENTS_SIMULATE: 'true' })[name]);

// Expected value computed independently: printf 'order_1|pay_1' | openssl dgst -sha256 -hmac secret
const SIG = '52115a0d3400de9e86aade1f1b6eba9e8974604f4e267a9e9a16633a4c8dd2cb';

Deno.test('rejects a missing key unless simulating', () => {
  let threw = false;
  try {
    readConfig(() => undefined);
  } catch {
    threw = true;
  }
  assert(threw);
  assert(sim.simulate);
});

Deno.test('checks the checkout signature', async () => {
  assert(await verifyPaymentSignature(live, 'order_1', 'pay_1', SIG));
  assertFalse(await verifyPaymentSignature(live, 'order_1', 'pay_2', SIG));
  assertFalse(await verifyPaymentSignature(live, 'order_1', 'pay_1', SIG.replace('5', '6')));
});

Deno.test('simulated payments only work in simulate mode', async () => {
  assert(await verifyPaymentSignature(sim, 'order_sim_abc', 'pay_sim_1', SIMULATED_SIGNATURE));
  assertFalse(await verifyPaymentSignature(live, 'order_sim_abc', 'pay_sim_1', SIMULATED_SIGNATURE));
  assertFalse(await verifyPaymentSignature(sim, 'order_real', 'pay_1', SIMULATED_SIGNATURE));
});

Deno.test('checks the webhook signature', async () => {
  const body = '{"event":"payment.captured"}';
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode('whsec'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body))))
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
  assert(await verifyWebhookSignature('whsec', body, sig));
  assertFalse(await verifyWebhookSignature('whsec', body + ' ', sig));
  assertFalse(await verifyWebhookSignature('', body, sig));
});

Deno.test('fetches a payment without a JSON content type, then captures an authorized one', async () => {
  const calls: { method: string; url: string; contentType: string | null; body: string | null }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    calls.push({
      method: init.method ?? 'GET',
      url,
      contentType: headers.get('Content-Type'),
      body: (init.body as string) ?? null,
    });
    const reply = init.method === 'GET'
      ? { id: 'pay_1', order_id: 'order_1', amount: 3850000, status: 'authorized' }
      : { id: 'pay_1', status: 'captured' };
    return Promise.resolve(new Response(JSON.stringify(reply), { status: 200 }));
  }) as typeof fetch;
  try {
    await ensureCaptured(live, 'pay_1', 'order_1', 3850000);
  } finally {
    globalThis.fetch = realFetch;
  }
  assertEquals(calls.map((c) => [c.method, c.url.replace('https://api.razorpay.com/v1', ''), c.contentType]), [
    ['GET', '/payments/pay_1', null],
    ['POST', '/payments/pay_1/capture', 'application/json'],
  ]);
  assertEquals(JSON.parse(calls[1].body!), { amount: 3850000, currency: 'INR' });
});

Deno.test('reports what Razorpay rejected', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (() =>
    Promise.resolve(
      new Response(JSON.stringify({ error: { description: 'The amount is invalid', field: 'amount' } }), {
        status: 400,
      }),
    )) as typeof fetch;
  try {
    await refundPayment(live, 'pay_1', 100);
    throw new Error('should have thrown');
  } catch (e) {
    assertEquals((e as Error).message, 'Razorpay POST /payments failed: The amount is invalid, field: amount');
  } finally {
    globalThis.fetch = realFetch;
  }
});

Deno.test('asks Razorpay for a refund of just the amount', async () => {
  const realFetch = globalThis.fetch;
  const calls: { url: string; body?: string }[] = [];
  globalThis.fetch = ((url: string, init: RequestInit) => {
    calls.push({ url, body: init.body as string | undefined });
    return Promise.resolve(new Response(JSON.stringify({ id: 'rfnd_1', amount: 1925000 })));
  }) as typeof fetch;
  try {
    const refund = await refundPayment(live, 'pay_1', 1925000);
    assertEquals(refund.id, 'rfnd_1');
    assertEquals(calls[0].url, 'https://api.razorpay.com/v1/payments/pay_1/refund');
    assertEquals(JSON.parse(calls[0].body!), { amount: 1925000 });
  } finally {
    globalThis.fetch = realFetch;
  }
});
