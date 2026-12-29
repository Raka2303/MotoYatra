import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import { buildMessage, isDeadToken, readPushConfig, signedAssertion } from './fcm.ts';

const n = {
  id: 7,
  type: 'group_message',
  title: 'Spiti loop',
  body: 'Priya: Fuel stop at Kaza',
  data: { tripId: 't1', tripTitle: 'Spiti loop' },
  collapse_key: 'trip:t1',
};

Deno.test('logs only, without a service account', () => {
  assert(readPushConfig(() => undefined).simulate);
  const forced = readPushConfig((name) =>
    ({ PUSH_SIMULATE: 'true', FIREBASE_SERVICE_ACCOUNT: '{"project_id":"p"}' })[name]
  );
  assert(forced.simulate);
});

Deno.test('reads a base64 service account', () => {
  const account = { project_id: 'p', client_email: 'e@p.iam.gserviceaccount.com', private_key: 'k' };
  const config = readPushConfig((name) => ({ FIREBASE_SERVICE_ACCOUNT: btoa(JSON.stringify(account)) })[name]);
  assertFalse(config.simulate);
  assertEquals(config.account?.project_id, 'p');
});

Deno.test('builds a message that groups by chat', () => {
  const { message } = buildMessage(n, 'tok');
  assertEquals(message.token, 'tok');
  assertEquals(message.data, { type: 'group_message', notificationId: '7', tripId: 't1', tripTitle: 'Spiti loop' });
  assertEquals(message.android.notification.tag, 'trip:t1');
  assertEquals(message.apns.payload.aps['thread-id'], 'trip:t1');
});

Deno.test('spots dead tokens', () => {
  assert(isDeadToken(404, '{"error":{"status":"NOT_FOUND"}}'));
  assert(isDeadToken(400, '{"details":[{"errorCode":"UNREGISTERED"}]}'));
  assertFalse(isDeadToken(500, 'oops'));
  assertFalse(isDeadToken(401, 'bad auth'));
});

Deno.test('signs the Google token request', async () => {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...pkcs8))}\n-----END PRIVATE KEY-----\n`;
  const jwt = await signedAssertion({ project_id: 'p', client_email: 'e@p', private_key: pem }, 1000);
  const [h, c, s] = jwt.split('.');
  const fromUrl = (x: string) =>
    Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
  assert(
    await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pair.publicKey, fromUrl(s), new TextEncoder().encode(`${h}.${c}`)),
  );
  const claims = JSON.parse(new TextDecoder().decode(fromUrl(c)));
  assertEquals(claims.exp, 4600);
  assertEquals(claims.aud, 'https://oauth2.googleapis.com/token');
});
