// The organiser cancels a trip: every paid rider is refunded in full, and
// everyone else's request is closed.
import { adminClient, callingUser, corsHeaders, fail, json, withErrors } from '../_shared/http.ts';
import { ensureCaptured, readConfig, refundPayment } from '../_shared/razorpay.ts';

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
  const { tripId } = await req.json().catch(() => ({}));
  const { data: trip } = await admin
    .from('trips')
    .select('id, organiser_id, status')
    .eq('id', tripId ?? '')
    .maybeSingle();
  if (!trip || trip.organiser_id !== user.id) {
    return fail('Trip not found', 404);
  }
  if (trip.status === 'cancelled' || trip.status === 'completed') {
    return fail('This trip can no longer be cancelled');
  }

  // Stop new bookings first, so nobody pays while refunds run.
  await admin.from('trips').update({ status: 'cancelled' }).eq('id', trip.id);

  const { data: paid } = await admin
    .from('payments')
    .select(
      'id, provider_order_id, provider_payment_id, amount_paise, refund_amount_paise, registration:registrations!inner(trip_id, status)',
    )
    .eq('registration.trip_id', trip.id)
    .eq('registration.status', 'paid')
    .eq('status', 'captured');

  const failures: string[] = [];
  for (const pay of paid ?? []) {
    const due = pay.amount_paise - pay.refund_amount_paise;
    try {
      await ensureCaptured(config, pay.provider_payment_id, pay.provider_order_id, pay.amount_paise);
      const refund = await refundPayment(config, pay.provider_payment_id, due);
      await admin.rpc('record_refund', {
        p_payment_id: pay.id,
        p_refund_paise: pay.amount_paise,
        p_refund_id: refund.id,
      });
    } catch (e) {
      failures.push((e as Error).message);
    }
  }
  await admin
    .from('registrations')
    .update({ status: 'cancelled', decided_at: new Date().toISOString() })
    .eq('trip_id', trip.id)
    .in('status', ['requested', 'approved', 'waitlisted']);

  if (failures.length) {
    return fail(
      `Trip cancelled, but ${failures.length} refund(s) failed. Retry or refund from the Razorpay dashboard.`,
      502,
    );
  }
  return json({ refunded: (paid ?? []).length });
}));
