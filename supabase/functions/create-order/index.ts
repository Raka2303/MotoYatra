// Starts a payment: checks the rider's seat is approved and still held,
// records the waiver, and creates a Razorpay order for the trip price.
import { adminClient, callingUser, corsHeaders, fail, json, withErrors } from '../_shared/http.ts';
import { createOrder, readConfig } from '../_shared/razorpay.ts';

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
  const { registrationId, acceptWaiver } = await req.json().catch(() => ({}));
  if (!registrationId) {
    return fail('registrationId is required');
  }
  if (acceptWaiver !== true) {
    return fail('Accept the rider waiver to continue');
  }

  const { data: reg, error } = await admin
    .from('registrations')
    .select(
      'id, rider_id, status, payment_due_at, trip:trips(id, title, price_paise, status, organiser:organisers(commission_rate))',
    )
    .eq('id', registrationId)
    .maybeSingle();
  if (error || !reg || reg.rider_id !== user.id) {
    return fail('Booking not found', 404);
  }
  // deno-lint-ignore no-explicit-any
  const trip = reg.trip as any;
  if (reg.status === 'paid') {
    return fail('You have already paid for this trip');
  }
  if (reg.status !== 'approved') {
    return fail('The organiser has to approve you before you can pay');
  }
  if (reg.payment_due_at && new Date(reg.payment_due_at) <= new Date()) {
    return fail('Your 24 hours to pay have run out. Ask to join again.');
  }
  if (!trip || !['published', 'full'].includes(trip.status)) {
    return fail('This trip is no longer taking bookings');
  }

  const amount: number = trip.price_paise;
  const commission = Math.round(amount * Number(trip.organiser?.commission_rate ?? 0.05));

  // Reuse an unpaid order for the same amount, so retrying doesn't pile up orders.
  const { data: existing } = await admin
    .from('payments')
    .select('provider_order_id, amount_paise')
    .eq('registration_id', reg.id)
    .eq('status', 'created')
    .eq('amount_paise', amount)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  let orderId = existing?.provider_order_id as string | undefined;
  if (!orderId || orderId.startsWith('order_sim_') !== config.simulate) {
    const order = await createOrder(config, amount, reg.id, { registration_id: reg.id, trip_id: trip.id });
    orderId = order.id;
    const { error: insertError } = await admin.from('payments').insert({
      registration_id: reg.id,
      provider_order_id: orderId,
      amount_paise: amount,
      commission_paise: commission,
    });
    if (insertError) {
      return fail(insertError.message, 500);
    }
  }

  await admin.from('registrations').update({ waiver_accepted_at: new Date().toISOString() }).eq('id', reg.id);

  return json({
    orderId,
    amount,
    currency: 'INR',
    keyId: config.keyId,
    simulate: config.simulate,
    description: trip.title,
  });
}));
