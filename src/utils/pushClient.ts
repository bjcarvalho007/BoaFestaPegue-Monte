/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { UserProfile } from '../types';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArrayToBase64Url(bytes: ArrayBuffer): string {
  const arr = new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < arr.length; i += 1) {
    binary += String.fromCharCode(arr[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function computeSubId(endpoint: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(endpoint);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return hex.slice(0, 32);
  }
  let hash = 0;
  for (let i = 0; i < endpoint.length; i += 1) {
    hash = (hash * 31 + endpoint.charCodeAt(i)) | 0;
  }
  return `sub_${Math.abs(hash).toString(16)}`;
}

async function getReadyServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing?.active) return existing;

    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000));
    const ready = navigator.serviceWorker.ready.catch(() => null);
    return await Promise.race([ready, timeout]);
  } catch {
    return null;
  }
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export async function syncPushSubscription(userProfile?: UserProfile | null): Promise<boolean> {
  if (!isWebPushSupported()) return false;
  if (Notification.permission !== 'granted') return false;

  const currentUser = auth.currentUser;
  if (!currentUser) return false;

  try {
    const registration = await getReadyServiceWorkerRegistration();
    if (!registration || !registration.pushManager) return false;

    const keyResponse = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
    if (!keyResponse.ok) return false;

    const keyData = (await keyResponse.json()) as { ok?: boolean; publicKey?: string };
    const publicKey = (keyData.publicKey || '').trim();
    if (!keyData.ok || !publicKey) return false;

    let subscription = await registration.pushManager.getSubscription();
    if (subscription && subscription.options?.applicationServerKey) {
      const existingKey = uint8ArrayToBase64Url(subscription.options.applicationServerKey);
      if (existingKey !== publicKey) {
        await subscription.unsubscribe().catch(() => {});
        subscription = null;
      }
    }

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const subJson = subscription.toJSON();
    const endpoint = subJson.endpoint || subscription.endpoint;
    const p256dh = subJson.keys?.p256dh;
    const authSecret = subJson.keys?.auth;
    if (!endpoint || !p256dh || !authSecret) return false;

    const idToken = await currentUser.getIdToken();
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        subscription: {
          endpoint,
          keys: { p256dh, auth: authSecret },
        },
      }),
    });

    const subId = await computeSubId(endpoint);
    const firestoreRole =
      userProfile?.role === 'admin' && currentUser.emailVerified ? 'admin' : 'client';

    await setDoc(doc(db, 'pushSubscriptions', subId), {
      uid: currentUser.uid,
      endpoint,
      p256dh,
      auth: authSecret,
      role: firestoreRole,
      updatedAt: new Date().toISOString(),
    }).catch(() => {
      // Ignore if Firestore rules for pushSubscriptions are pending publication
    });

    return res.ok;
  } catch {
    return false;
  }
}

export async function unsubscribeFromPush(): Promise<void> {
  if (!isWebPushSupported()) return;

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    const endpoint = subscription?.endpoint;
    const currentUser = auth.currentUser;

    if (currentUser) {
      const idToken = await currentUser.getIdToken().catch(() => null);
      if (idToken) {
        await fetch('/api/push/unsubscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ endpoint }),
        }).catch(() => {});
      }

      if (endpoint) {
        const subId = await computeSubId(endpoint);
        await deleteDoc(doc(db, 'pushSubscriptions', subId)).catch(() => {});
      }
    }

    if (subscription) {
      await subscription.unsubscribe().catch(() => {});
    }
  } catch {
    // Ignore cleanup errors during logout
  }
}

export async function notifyAdminsViaPush(payload: {
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser) return false;

  try {
    const idToken = await currentUser.getIdToken();
    const res = await fetch('/api/push/notify-admins', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function notifyUserViaPush(payload: {
  targetUserId: string;
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser || !payload.targetUserId) return false;

  try {
    const idToken = await currentUser.getIdToken();
    const res = await fetch('/api/push/notify-user', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function broadcastPushViaPush(payload: {
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser) return false;

  try {
    const idToken = await currentUser.getIdToken();
    const res = await fetch('/api/push/broadcast', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}
