// Called by the app after Razorpay checkout succeeds. Checks the signature
// with the key secret (which the app never sees), then marks the seat paid.
import { capturePayment } from '../_shared/capture.ts';
import { adminClient, callingUser, corsHeaders, fail, json, withErrors } from '../_shared/http.ts';
import { readConfig, verifyPaymentSignature } from '../_shared/razorpay.ts';

Deno.serve(withErrors(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  const config = readConfig((name) => Deno.env.get(name));
  const admin = adminClient();
  const user = await callingUser(req, admin);
  if (!user) {
    return fail('Sign in first', 401);
  }
  const { orderId, paymentId, signature } = await req.json().catch(() => ({}));
  if (!orderId || !paymentId || !signature) {
    return fail('orderId, paymentId and signature are required');
  }

  const { data: pay } = await admin
    .from('payments')
    .select('id, registration:registrations(rider_id)')
    .eq('provider_order_id', orderId)
    .maybeSingle();
  // deno-lint-ignore no-explicit-any
  if (!pay || (pay.registration as any)?.rider_id !== user.id) {
    return fail('Payment not found', 404);
  }
  if (!(await verifyPaymentSignature(config, orderId, paymentId, signature))) {
    return fail('We could not confirm this payment. If money left your account, it will be refunded.', 400);
  }

  try {
    return json(await capturePayment(admin, config, orderId, paymentId));
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}));
