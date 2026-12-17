// A rider cancels a paid seat. The refund follows the trip's cancellation policy.
import { adminClient, callingUser, corsHeaders, fail, json } from '../_shared/http.ts';
import { readConfig, refundPayment } from '../_shared/razorpay.ts';

Deno.serve(async (req) => {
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
    .select('id, provider_payment_id')
    .eq('registration_id', reg.id)
    .eq('status', 'captured')
    .single();
  const { data: quote, error } = await admin.rpc('refund_quote', { p_registration_id: reg.id });
  if (error || pay === null) {
    return fail(error?.message ?? 'Payment not found', 500);
  }
  const refundPaise = Number(quote ?? 0);
  let refundId: string | null = null;
  if (refundPaise > 0) {
    refundId = (await refundPayment(config, pay.provider_payment_id, refundPaise)).id;
  }
  const { error: recordError } = await admin.rpc('record_refund', {
    p_payment_id: pay.id,
    p_refund_paise: refundPaise,
    p_refund_id: refundId,
  });
  if (recordError) {
    return fail(recordError.message, 500);
  }
  return json({ refundPaise });
});
