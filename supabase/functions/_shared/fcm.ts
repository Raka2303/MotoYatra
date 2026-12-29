// Firebase Cloud Messaging (HTTP v1) helpers for send-push.
// Docs: https://firebase.google.com/docs/cloud-messaging/send/v1-api

export type ServiceAccount = { project_id: string; client_email: string; private_key: string };

export type PushConfig = {
  /** Local development: log notifications instead of sending them. */
  simulate: boolean;
  account: ServiceAccount | null;
};

/**
 * FIREBASE_SERVICE_ACCOUNT holds the service account key (Firebase console >
 * Project settings > Service accounts > Generate new private key), either as
 * the JSON on one line or base64-encoded. Without it, notifications are only
 * logged.
 */
export function readPushConfig(env: (name: string) => string | undefined): PushConfig {
  const raw = (env('FIREBASE_SERVICE_ACCOUNT') ?? '').trim();
  if (!raw || env('PUSH_SIMULATE') === 'true') {
    return { simulate: true, account: null };
  }
  const text = raw.startsWith('{') ? raw : new TextDecoder().decode(base64ToBytes(raw));
  const account = JSON.parse(text) as ServiceAccount;
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email or private_key');
  }
  return { simulate: false, account };
}

export type QueuedNotification = {
  id: number;
  type: string;
  title: string;
  body: string;
  data: Record<string, string>;
  collapse_key: string | null;
};

/** The FCM message for one phone. */
export function buildMessage(n: QueuedNotification, token: string) {
  const data: Record<string, string> = { type: n.type, notificationId: String(n.id) };
  for (const [key, value] of Object.entries(n.data ?? {})) {
    data[key] = String(value);
  }
  const tag = n.collapse_key ?? undefined;
  return {
    message: {
      token,
      notification: { title: n.title, body: n.body },
      data,
      android: {
        priority: 'high',
        ...(tag ? { collapse_key: tag } : {}),
        notification: { color: '#7E22CE', ...(tag ? { tag } : {}) },
      },
      apns: {
        headers: tag ? { 'apns-collapse-id': tag.slice(0, 64) } : {},
        payload: { aps: { sound: 'default', ...(tag ? { 'thread-id': tag } : {}) } },
      },
    },
  };
}

/** True when FCM says the token will never work again, so it should be deleted. */
export function isDeadToken(status: number, body: string): boolean {
  return status === 404 || (status === 400 && body.includes('INVALID_ARGUMENT') && body.includes('token')) ||
    body.includes('UNREGISTERED');
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0));
}

function base64Url(bytes: Uint8Array | string): string {
  const bin = typeof bytes === 'string' ? bytes : String.fromCharCode(...bytes);
  return btoa(bin).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

/** A signed JWT asking Google for an FCM access token. */
export async function signedAssertion(account: ServiceAccount, nowSeconds: number): Promise<string> {
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64Url(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  }));
  const pem = account.private_key.replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
  const key = await crypto.subtle.importKey(
    'pkcs8',
    base64ToBytes(pem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  return `${header}.${claims}.${base64Url(new Uint8Array(sig))}`;
}

let cached: { token: string; expires: number } | null = null;

export async function accessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.expires > now + 60) {
    return cached.token;
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: await signedAssertion(account, now),
    }),
  });
  if (!res.ok) {
    throw new Error(`Google sign-in failed (${res.status}): ${await res.text()}`);
  }
  const body = await res.json();
  cached = { token: body.access_token, expires: now + (body.expires_in ?? 3600) };
  return cached.token;
}

export type SendResult = { ok: true } | { ok: false; dead: boolean; error: string };

export async function sendToToken(config: PushConfig, n: QueuedNotification, token: string): Promise<SendResult> {
  if (config.simulate || !config.account) {
    console.log(`[push simulated] to ${token.slice(0, 12)}…: ${n.title} | ${n.body}`, n.data);
    return { ok: true };
  }
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${config.account.project_id}/messages:send`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await accessToken(config.account)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(buildMessage(n, token)),
  });
  if (res.ok) {
    return { ok: true };
  }
  const text = await res.text();
  return { ok: false, dead: isDeadToken(res.status, text), error: `${res.status} ${text.slice(0, 300)}` };
}
