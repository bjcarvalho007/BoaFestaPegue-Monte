/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import * as webpushModule from 'web-push';

const webpush = (
  'default' in webpushModule && webpushModule.default
    ? webpushModule.default
    : webpushModule
) as typeof webpushModule;

const FIREBASE_PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || 'boa-festa';
const ADMIN_EMAILS = new Set([
  'bjcarvalho007@gmail.com',
  'miriankelly.8@gmail.com',
]);

const DATA_DIR = process.env.VERCEL
  ? '/tmp/boa-festa-push'
  : path.resolve(process.cwd(), '.data');
const VAPID_FILE = path.join(DATA_DIR, 'vapid.json');
const SUBSCRIPTIONS_FILE = path.join(DATA_DIR, 'push-subscriptions.json');
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  rawToken: string;
}

export interface StoredPushSubscription {
  subId: string;
  uid: string;
  isAdmin: boolean;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  updatedAt: string;
}

interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

let cachedVapidConfig: VapidConfig | null = null;
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
let cachedSubscriptions: Map<string, StoredPushSubscription> | null = null;
let cachedServiceAccountToken: { token: string; expiresAt: number } | null = null;

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(value: string): Buffer {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLength), 'base64');
}

export function hashSubscriptionId(endpoint: string): string {
  return crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 32);
}

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

export async function getOrInitVapidConfig(): Promise<VapidConfig> {
  if (cachedVapidConfig) return cachedVapidConfig;

  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const rawSubject = (process.env.VAPID_SUBJECT || '').trim();
  const envSubject =
    rawSubject.startsWith('mailto:') || rawSubject.startsWith('https://')
      ? rawSubject
      : 'mailto:contato@boafesta.app';

  if (envPublic.length >= 60 && envPrivate.length >= 32) {
    try {
      webpush.setVapidDetails(envSubject, envPublic, envPrivate);
      cachedVapidConfig = {
        publicKey: envPublic,
        privateKey: envPrivate,
        subject: envSubject,
      };
      return cachedVapidConfig;
    } catch {
      // Ignore malformed/placeholder env VAPID keys and fall back to persisted/generated keys
    }
  }

  try {
    const raw = await fs.readFile(VAPID_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<VapidConfig>;
    if (parsed.publicKey && parsed.privateKey) {
      cachedVapidConfig = {
        publicKey: parsed.publicKey,
        privateKey: parsed.privateKey,
        subject: parsed.subject || envSubject,
      };
      webpush.setVapidDetails(
        cachedVapidConfig.subject,
        cachedVapidConfig.publicKey,
        cachedVapidConfig.privateKey
      );
      return cachedVapidConfig;
    }
  } catch {
    // Generate new VAPID pair on first run
  }

  const generated = webpush.generateVAPIDKeys();
  const config: VapidConfig = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject: envSubject,
  };

  try {
    await ensureDataDir();
    await fs.writeFile(VAPID_FILE, JSON.stringify(config, null, 2), { mode: 0o600 });
  } catch {
    // Ignore read-only fallback errors; still keep in memory
  }
  webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  cachedVapidConfig = config;
  return config;
}

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }

  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    if (cachedCerts) return cachedCerts.certs;
    throw new Error('Falha ao obter certificados públicos do Firebase Auth.');
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;

  cachedCerts = {
    certs,
    expiresAt: now + maxAgeMs,
  };
  return certs;
}

async function getServiceAccountAccessToken(): Promise<string | null> {
  const now = Date.now();
  if (cachedServiceAccountToken && cachedServiceAccountToken.expiresAt > now + 60_000) {
    return cachedServiceAccountToken.token;
  }

  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!rawJson) return null;

  try {
    const parsed = JSON.parse(rawJson) as {
      client_email?: string;
      private_key?: string;
      token_uri?: string;
    };
    const clientEmail = parsed.client_email?.trim();
    const privateKey = parsed.private_key?.replace(/\\n/g, '\n');
    const tokenUri = parsed.token_uri || 'https://oauth2.googleapis.com/token';
    if (!clientEmail || !privateKey) return null;

    const iat = Math.floor(now / 1000);
    const exp = iat + 3600;
    const headerSeg = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claimSeg = base64UrlEncode(
      JSON.stringify({
        iss: clientEmail,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: tokenUri,
        iat,
        exp,
      })
    );

    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${headerSeg}.${claimSeg}`);
    signer.end();
    const signatureSeg = base64UrlEncode(signer.sign(privateKey));
    const assertion = `${headerSeg}.${claimSeg}.${signatureSeg}`;

    const res = await fetch(tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!res.ok) return null;

    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;

    cachedServiceAccountToken = {
      token: data.access_token,
      expiresAt: now + Math.max(300, Number(data.expires_in) || 3600) * 1000,
    };
    return cachedServiceAccountToken.token;
  } catch {
    return null;
  }
}

export async function verifyFirebaseIdToken(
  authHeader?: string | string[]
): Promise<VerifiedFirebaseCaller | null> {
  const headerValue = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!headerValue || !headerValue.startsWith('Bearer ')) {
    return null;
  }

  const token = headerValue.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(base64UrlToBuffer(parts[0]).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(base64UrlToBuffer(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      payload.sub.length > 128 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300
    ) {
      return null;
    }

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();

    const signature = base64UrlToBuffer(parts[2]);
    const valid = verifier.verify(cert, signature);
    if (!valid) return null;

    const cleanEmail = (payload.email || '').trim().toLowerCase();
    const emailVerified = payload.email_verified === true;
    const isAdmin = emailVerified && ADMIN_EMAILS.has(cleanEmail);

    return {
      uid: payload.sub,
      email: cleanEmail,
      emailVerified,
      isAdmin,
      rawToken: token,
    };
  } catch {
    return null;
  }
}

async function loadSubscriptions(): Promise<Map<string, StoredPushSubscription>> {
  if (cachedSubscriptions) return cachedSubscriptions;

  const map = new Map<string, StoredPushSubscription>();
  try {
    const raw = await fs.readFile(SUBSCRIPTIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as StoredPushSubscription[];
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (
          item &&
          typeof item.subId === 'string' &&
          typeof item.uid === 'string' &&
          typeof item.endpoint === 'string' &&
          item.keys?.p256dh &&
          item.keys?.auth
        ) {
          map.set(item.subId, item);
        }
      }
    }
  } catch {
    // Empty initial subscription store
  }

  cachedSubscriptions = map;
  return map;
}

async function persistSubscriptions(map: Map<string, StoredPushSubscription>): Promise<void> {
  try {
    await ensureDataDir();
    await fs.writeFile(
      SUBSCRIPTIONS_FILE,
      JSON.stringify(Array.from(map.values()), null, 2),
      { mode: 0o600 }
    );
  } catch {
    // Ignore ephemeral filesystem errors on serverless
  }
}

export function validateIncomingPushSubscription(raw: unknown): {
  endpoint: string;
  keys: { p256dh: string; auth: string };
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const sub = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };

  if (
    typeof sub.endpoint !== 'string' ||
    !sub.endpoint.startsWith('https://') ||
    sub.endpoint.length > 2048
  ) {
    return null;
  }

  if (
    !sub.keys ||
    typeof sub.keys.p256dh !== 'string' ||
    typeof sub.keys.auth !== 'string' ||
    sub.keys.p256dh.length < 16 ||
    sub.keys.p256dh.length > 512 ||
    sub.keys.auth.length < 8 ||
    sub.keys.auth.length > 256
  ) {
    return null;
  }

  return {
    endpoint: sub.endpoint.trim(),
    keys: {
      p256dh: sub.keys.p256dh.trim(),
      auth: sub.keys.auth.trim(),
    },
  };
}

export async function upsertPushSubscription(
  caller: VerifiedFirebaseCaller,
  rawSubscription: unknown
): Promise<StoredPushSubscription | null> {
  const validSub = validateIncomingPushSubscription(rawSubscription);
  if (!validSub) return null;

  const map = await loadSubscriptions();
  const subId = hashSubscriptionId(validSub.endpoint);
  const record: StoredPushSubscription = {
    subId,
    uid: caller.uid,
    isAdmin: caller.isAdmin,
    endpoint: validSub.endpoint,
    keys: validSub.keys,
    updatedAt: new Date().toISOString(),
  };

  map.set(subId, record);
  await persistSubscriptions(map);
  return record;
}

export async function removePushSubscription(
  uid: string,
  endpoint?: string
): Promise<number> {
  const map = await loadSubscriptions();
  let removed = 0;

  if (endpoint && typeof endpoint === 'string') {
    const subId = hashSubscriptionId(endpoint.trim());
    const existing = map.get(subId);
    if (existing && existing.uid === uid) {
      map.delete(subId);
      removed += 1;
    }
  } else {
    for (const [key, item] of map.entries()) {
      if (item.uid === uid) {
        map.delete(key);
        removed += 1;
      }
    }
  }

  if (removed > 0) {
    await persistSubscriptions(map);
  }
  return removed;
}

interface FirestoreFieldValue {
  stringValue?: string;
}

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreFieldValue>;
}

async function hydrateFromFirestoreWithBearer(
  bearerToken: string
): Promise<Map<string, StoredPushSubscription>> {
  const map = await loadSubscriptions();

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/pushSubscriptions?pageSize=200`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${bearerToken}` },
    });
    if (!response.ok) return map;

    const data = (await response.json()) as { documents?: FirestoreDocument[] };
    let changed = false;

    for (const docItem of data.documents || []) {
      const f = docItem.fields;
      if (!f) continue;
      const uid = f.uid?.stringValue || '';
      const endpoint = f.endpoint?.stringValue || '';
      const p256dh = f.p256dh?.stringValue || '';
      const auth = f.auth?.stringValue || '';
      const role = f.role?.stringValue || 'client';
      const updatedAt = f.updatedAt?.stringValue || new Date().toISOString();

      if (!uid || !endpoint.startsWith('https://') || !p256dh || !auth) continue;

      const subId = hashSubscriptionId(endpoint);
      const existing = map.get(subId);
      if (!existing || existing.updatedAt < updatedAt) {
        map.set(subId, {
          subId,
          uid,
          isAdmin: role === 'admin',
          endpoint,
          keys: { p256dh, auth },
          updatedAt,
        });
        changed = true;
      }
    }

    if (changed) {
      await persistSubscriptions(map);
    }
  } catch {
    // Fall back to local subscription store
  }

  return map;
}

async function getHydratedSubscriptions(
  caller?: VerifiedFirebaseCaller
): Promise<Map<string, StoredPushSubscription>> {
  const serviceToken = await getServiceAccountAccessToken();
  if (serviceToken) {
    return hydrateFromFirestoreWithBearer(serviceToken);
  }
  if (caller?.isAdmin) {
    return hydrateFromFirestoreWithBearer(caller.rawToken);
  }
  return loadSubscriptions();
}

async function sendToSubscriptions(
  targets: StoredPushSubscription[],
  payload: { title: string; body: string; tag?: string; url?: string }
): Promise<{ sent: number; removed: number }> {
  if (targets.length === 0) return { sent: 0, removed: 0 };

  await getOrInitVapidConfig();
  const jsonPayload = JSON.stringify({
    title: payload.title.slice(0, 120),
    body: payload.body.slice(0, 400),
    tag: (payload.tag || `boa-festa-${Date.now()}`).slice(0, 120),
    url: payload.url || '/',
    icon: '/api/pwa-icon?size=192',
    badge: '/api/pwa-icon?size=192',
  });

  const map = await loadSubscriptions();
  let sent = 0;
  let removed = 0;

  await Promise.all(
    targets.map(async (target) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: target.endpoint,
            keys: target.keys,
          },
          jsonPayload,
          { TTL: 86400 }
        );
        sent += 1;
      } catch (err: unknown) {
        const statusCode =
          err && typeof err === 'object' && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          map.delete(target.subId);
          removed += 1;
        }
      }
    })
  );

  if (removed > 0) {
    await persistSubscriptions(map);
  }

  return { sent, removed };
}

export async function notifyAdminsPush(
  caller: VerifiedFirebaseCaller,
  payload: { title: string; body: string; tag?: string; url?: string }
): Promise<{ sent: number }> {
  const map = await getHydratedSubscriptions(caller);
  const adminTargets = Array.from(map.values()).filter((sub) => sub.isAdmin);
  const { sent } = await sendToSubscriptions(adminTargets, payload);
  return { sent };
}

export async function notifyUserPush(
  adminCaller: VerifiedFirebaseCaller,
  targetUserId: string,
  payload: { title: string; body: string; tag?: string; url?: string }
): Promise<{ sent: number }> {
  const map = await getHydratedSubscriptions(adminCaller);
  const userTargets = Array.from(map.values()).filter((sub) => sub.uid === targetUserId);
  const { sent } = await sendToSubscriptions(userTargets, payload);
  return { sent };
}

export async function broadcastPush(
  adminCaller: VerifiedFirebaseCaller,
  payload: { title: string; body: string; tag?: string; url?: string }
): Promise<{ sent: number }> {
  const map = await getHydratedSubscriptions(adminCaller);
  const targets = Array.from(map.values()).filter((sub) => sub.uid !== adminCaller.uid);
  const { sent } = await sendToSubscriptions(targets, payload);
  return { sent };
}

export interface ServerlessReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ServerlessRes {
  status: (code: number) => ServerlessRes;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export function getRequestBodyRecord(req: ServerlessReq): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
}
