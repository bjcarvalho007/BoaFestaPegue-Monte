/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const FIREBASE_PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || 'boa-festa';

export interface PublicStoreBranding {
  storeName: string;
  storeSubtitle: string;
  heroDescription: string;
  logoUrl: string;
  pwaIconUrl: string;
  logoUpdatedAt: string;
}

const DEFAULT_BRANDING: PublicStoreBranding = {
  storeName: 'Boa Festa',
  storeSubtitle: 'Pegue & Monte',
  heroDescription:
    'Kits decorativos Pegue & Monte. A solução prática, econômica e elegante para transformar sua festa.',
  logoUrl: '',
  pwaIconUrl: '',
  logoUpdatedAt: '',
};

let cachedBranding: { data: PublicStoreBranding; expiresAt: number } | null = null;

function readFirestoreString(
  fields: Record<string, { stringValue?: string }> | undefined,
  key: string
): string {
  const val = fields?.[key]?.stringValue;
  return typeof val === 'string' ? val.trim() : '';
}

export function computeShortVersion(value: string): string {
  if (!value) return 'default';
  return crypto.createHash('sha1').update(value).digest('hex').slice(0, 12);
}

export async function fetchStoreBranding(forceRefresh = false): Promise<PublicStoreBranding> {
  if (!forceRefresh && cachedBranding && Date.now() < cachedBranding.expiresAt) {
    return cachedBranding.data;
  }

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/settings/main`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(endpoint, { signal: controller.signal }).finally(() =>
      clearTimeout(timer)
    );

    if (!res.ok) {
      return cachedBranding?.data || DEFAULT_BRANDING;
    }

    const doc = (await res.json()) as {
      fields?: Record<string, { stringValue?: string }>;
    };
    const fields = doc?.fields;
    if (!fields) {
      return DEFAULT_BRANDING;
    }

    const data: PublicStoreBranding = {
      storeName: readFirestoreString(fields, 'storeName') || DEFAULT_BRANDING.storeName,
      storeSubtitle: readFirestoreString(fields, 'storeSubtitle'),
      heroDescription:
        readFirestoreString(fields, 'heroDescription') || DEFAULT_BRANDING.heroDescription,
      logoUrl: readFirestoreString(fields, 'logoUrl'),
      pwaIconUrl: readFirestoreString(fields, 'pwaIconUrl'),
      logoUpdatedAt: readFirestoreString(fields, 'logoUpdatedAt'),
    };

    cachedBranding = {
      data,
      expiresAt: Date.now() + 10_000,
    };
    return data;
  } catch {
    return cachedBranding?.data || DEFAULT_BRANDING;
  }
}

function inferImageMimeType(source: string): string {
  const match = source.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,/i);
  if (match?.[1]) {
    const lower = match[1].toLowerCase();
    return lower === 'image/jpg' ? 'image/jpeg' : lower;
  }
  return 'image/png';
}

export async function buildDynamicManifest() {
  const branding = await fetchStoreBranding(true);
  const fullName = branding.storeSubtitle
    ? `${branding.storeName} - ${branding.storeSubtitle}`
    : branding.storeName;
  const shortName = branding.storeName.trim().slice(0, 12) || 'Boa Festa';
  const iconSource = branding.pwaIconUrl || branding.logoUrl;
  const hasCustomLogo = Boolean(iconSource);
  const version = branding.logoUpdatedAt
    ? branding.logoUpdatedAt.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)
    : computeShortVersion(iconSource);

  const iconType = branding.pwaIconUrl
    ? 'image/png'
    : inferImageMimeType(branding.logoUrl);

  const icons = hasCustomLogo
    ? [
        {
          src: `/api/pwa-icon?size=192&v=${encodeURIComponent(version)}`,
          sizes: '192x192',
          type: iconType,
          purpose: 'any',
        },
        {
          src: `/api/pwa-icon?size=512&v=${encodeURIComponent(version)}`,
          sizes: '512x512',
          type: iconType,
          purpose: 'any',
        },
        {
          src: `/api/pwa-icon?size=512&maskable=1&v=${encodeURIComponent(version)}`,
          sizes: '512x512',
          type: iconType,
          purpose: 'maskable',
        },
      ]
    : [
        {
          src: '/pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/pwa-maskable-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ];

  return {
    id: '/',
    name: fullName,
    short_name: shortName,
    description: branding.heroDescription,
    theme_color: '#ec4899',
    background_color: '#ffffff',
    display: 'standalone',
    start_url: '/',
    scope: '/',
    icons,
  };
}

function decodeDataImageUrl(dataUrl: string): { buffer: Buffer; contentType: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const rawType = match[1].toLowerCase();
  const contentType = rawType === 'image/jpg' ? 'image/jpeg' : rawType;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) return null;
  return { buffer, contentType };
}

async function readStaticFallbackIcon(
  size: number,
  maskable: boolean
): Promise<{ buffer: Buffer; contentType: string }> {
  let fileName = 'pwa-512x512.png';
  if (maskable) {
    fileName = 'pwa-maskable-512x512.png';
  } else if (size <= 180) {
    fileName = 'apple-touch-icon.png';
  } else if (size <= 192) {
    fileName = 'pwa-192x192.png';
  }

  const candidatePaths = [
    path.resolve(process.cwd(), 'public', fileName),
    path.resolve(process.cwd(), 'dist', fileName),
  ];

  for (const filePath of candidatePaths) {
    try {
      const buffer = await fs.readFile(filePath);
      if (buffer.length > 0) {
        return { buffer, contentType: 'image/png' };
      }
    } catch {
      // Try next path
    }
  }

  throw new Error('Default PWA icon not found');
}

export async function resolvePwaIconBinary(
  size: number,
  maskable: boolean,
  forceRefresh = false
): Promise<{ buffer: Buffer; contentType: string; isCustom: boolean }> {
  const branding = await fetchStoreBranding(forceRefresh);
  const candidates = [branding.pwaIconUrl, branding.logoUrl].filter(Boolean);

  for (const src of candidates) {
    const decoded = decodeDataImageUrl(src);
    if (decoded) {
      return { ...decoded, isCustom: true };
    }

    if (/^https?:\/\//i.test(src)) {
      try {
        const parsed = new URL(src);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          const upstream = await fetch(parsed.toString(), {
            redirect: 'follow',
            signal: controller.signal,
            headers: {
              'User-Agent': 'BoaFesta-PWA-Icon/1.0',
            },
          }).finally(() => clearTimeout(timer));

          if (upstream.ok) {
            const upstreamType = (upstream.headers.get('content-type') || '').toLowerCase();
            if (upstreamType.startsWith('image/')) {
              const arrayBuf = await upstream.arrayBuffer();
              const buf = Buffer.from(arrayBuf);
              if (buf.length > 0 && buf.length <= 2 * 1024 * 1024) {
                return {
                  buffer: buf,
                  contentType: upstreamType.split(';')[0].trim(),
                  isCustom: true,
                };
              }
            }
          }
        }
      } catch {
        // Fallback to next candidate or default icon
      }
    }
  }

  const fallback = await readStaticFallbackIcon(size, maskable);
  return { ...fallback, isCustom: false };
}
