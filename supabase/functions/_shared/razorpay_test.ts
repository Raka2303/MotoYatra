import { assert, assertFalse } from 'jsr:@std/assert@1';
import { readConfig, SIMULATED_SIGNATURE, verifyPaymentSignature, verifyWebhookSignature } from './razorpay.ts';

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
