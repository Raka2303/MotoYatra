// A rider cancels a paid seat. The refund follows the trip's cancellation policy.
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
  const { registrationId } = await req.json().catch(() => ({}));
  const { data: reg } = await admin
    .from('registrations')
    .select('id, rider_id, status')
    .eq('id', registrationId ?? '')
    .maybeSingle();
  if (!reg || reg.rider_id !== user.id) {
    return fail('Booking not found', 404);
  }
  if (reg.status !== 'paid') {
    return fail('Only paid seats are cancelled here');
  }
  const { data: pay } = await admin
    .from('payments')
    .select('id, provider_order_id, provider_payment_id, amount_paise')
    .eq('registration_id', reg.id)
    .eq('status', 'captured')
    .maybeSingle();

  if (!pay) {
    // Marked paid without an in-app payment (sample data, or paid outside the app):
    // nothing to refund here, just free the seat.
    await admin.from('registrations').update({ status: 'cancelled', decided_at: new Date().toISOString() }).eq(
      'id',
      reg.id,
    );
    return json({ refundPaise: 0 });
  }

  try {
    const { data: quote, error } = await admin.rpc('refund_quote', { p_registration_id: reg.id });
    if (error) {
      throw new Error(error.message);
    }
    const refundPaise = Number(quote ?? 0);
    let refundId: string | null = null;
    if (refundPaise > 0) {
      await ensureCaptured(config, pay.provider_payment_id, pay.provider_order_id, pay.amount_paise);
      refundId = (await refundPayment(config, pay.provider_payment_id, refundPaise)).id;
    }
    const { error: recordError } = await admin.rpc('record_refund', {
      p_payment_id: pay.id,
      p_refund_paise: refundPaise,
      p_refund_id: refundId,
    });
    if (recordError) {
      throw new Error(recordError.message);
    }
    return json({ refundPaise });
  } catch (e) {
    console.error('cancel-booking failed', reg.id, (e as Error).message);
    return fail(`Couldn't cancel: ${(e as Error).message}`, 502);
  }
}));
