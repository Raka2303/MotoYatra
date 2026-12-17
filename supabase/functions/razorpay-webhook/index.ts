// Razorpay calls this when a payment is captured, including payments that
// finish after the rider closed the app. Set the URL and secret in the
// Razorpay dashboard: Settings > Webhooks, event "payment.captured".
import { capturePayment } from '../_shared/capture.ts';
import { adminClient, json, withErrors } from '../_shared/http.ts';
import { readConfig, verifyWebhookSignature } from '../_shared/razorpay.ts';

Deno.serve(withErrors(async (req) => {
  const config = readConfig((name) => Deno.env.get(name));
  const raw = await req.text();
  const signature = req.headers.get('X-Razorpay-Signature') ?? '';
  if (!(await verifyWebhookSignature(config.webhookSecret, raw, signature))) {
    return json({ error: 'bad signature' }, 401);
  }
  const event = JSON.parse(raw);
  if (event.event === 'payment.captured') {
    const payment = event.payload?.payment?.entity;
    if (payment?.order_id && payment?.id) {
      try {
        await capturePayment(adminClient(), config, payment.order_id, payment.id);
      } catch (e) {
        // Unknown order (not ours) or a database error: log it and let Razorpay retry.
        console.error('webhook capture failed', payment.order_id, (e as Error).message);
        return json({ error: 'retry' }, 500);
      }
    }
  }
  return json({ ok: true });
}));
