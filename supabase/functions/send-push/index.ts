// Sends queued push notifications. The database pings this function whenever
// a notification is queued (and every minute as a safety net). It takes no
// input and only sends what is already in the queue, so it needs no sign-in.
import { adminClient, json, withErrors } from '../_shared/http.ts';
import { type QueuedNotification, readPushConfig, sendToToken } from '../_shared/fcm.ts';

type Claimed = QueuedNotification & { recipient_id: string; tokens: string[] };

Deno.serve(withErrors(async () => {
  const config = readPushConfig((name) => Deno.env.get(name));
  const admin = adminClient();
  let sent = 0;

  // Drain in batches until the queue is empty.
  for (let round = 0; round < 10; round++) {
    const { data, error } = await admin.rpc('claim_notifications', { p_limit: 100 });
    if (error) {
      throw new Error(error.message);
    }
    const batch = (data ?? []) as Claimed[];
    if (!batch.length) {
      break;
    }
    for (const n of batch) {
      const errors: string[] = [];
      const dead: string[] = [];
      for (const token of n.tokens) {
        const result = await sendToToken(config, n, token);
        if (!result.ok) {
          errors.push(result.error);
          if (result.dead) {
            dead.push(token);
          }
        }
      }
      if (dead.length) {
        await admin.from('device_tokens').delete().in('token', dead);
      }
      await admin
        .from('notifications')
        .update({ sent_at: new Date().toISOString(), error: errors.length ? errors.join('; ').slice(0, 1000) : null })
        .eq('id', n.id);
      sent += n.tokens.length - errors.length;
    }
  }
  return json({ sent, simulated: config.simulate });
}));
