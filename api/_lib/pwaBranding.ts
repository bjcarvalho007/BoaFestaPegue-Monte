/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const FIREBASE_PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || 'boa-festa';
const DEFAULT_LOGO_ASSET = '/assets/aistudio/baixados_fd905025.webp';
const DEFAULT_LOGO_VERSION = 'boafesta-logo-v2';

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
  storeSubtitle: '',
  heroDescription:
    'Aqui, cada detalhe é pensado com carinho para transformar suas ideias em produtos únicos e especiais. com personalizados em geral, desenvolvidos de acordo com o seu gosto, estilo e necessidade.',
  logoUrl: DEFAULT_LOGO_ASSET,
  pwaIconUrl: '/pwa-512x512.png',
  logoUpdatedAt: DEFAULT_LOGO_VERSION,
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
  if (!value) return DEFAULT_LOGO_VERSION;
  return crypto.createHash('sha1').update(value).digest('hex').slice(0, 12);
}

export async function fetchStoreBranding(forceRefresh = false): Promise<PublicStoreBranding> {
  if (!forceRefresh && cachedBranding && Date.now() < cachedBranding.expiresAt) {
    return cachedBranding.data;
  }

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/settings/store`;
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

    const rawLogo = readFirestoreString(fields, 'logoUrl');
    const rawPwaIcon = readFirestoreString(fields, 'pwaIconUrl');
    const rawLogoUpdatedAt = readFirestoreString(fields, 'logoUpdatedAt');

    const data: PublicStoreBranding = {
      storeName: readFirestoreString(fields, 'storeName') || DEFAULT_BRANDING.storeName,
      storeSubtitle: readFirestoreString(fields, 'storeSubtitle'),
      heroDescription:
        readFirestoreString(fields, 'heroDescription') || DEFAULT_BRANDING.heroDescription,
      logoUrl: rawLogo || DEFAULT_BRANDING.logoUrl,
      pwaIconUrl: rawLogo ? rawPwaIcon : DEFAULT_BRANDING.pwaIconUrl,
      logoUpdatedAt: rawLogo ? rawLogoUpdatedAt : DEFAULT_LOGO_VERSION,
    };

    cachedBranding = {
      data,
      expiresAt: Date.now() + 2000,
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
  const cleanName = branding.storeName.trim().replace(/\s*!+$/, '') || 'Boa Festa';
  const fullName = cleanName;
  const shortName = cleanName.slice(0, 12) || 'Boa Festa';
  const isCustomRemoteOrData =
    Boolean(branding.logoUrl) &&
    branding.logoUrl !== DEFAULT_LOGO_ASSET &&
    branding.logoUrl !== '/pwa-512x512.png';

  const iconSource = branding.pwaIconUrl || branding.logoUrl;
  const version = branding.logoUpdatedAt
    ? branding.logoUpdatedAt.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)
    : computeShortVersion(iconSource);

  const iconType = branding.pwaIconUrl
    ? 'image/png'
    : inferImageMimeType(branding.logoUrl);

  const icons = isCustomRemoteOrData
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
          src: `/pwa-192x192.png?v=${DEFAULT_LOGO_VERSION}`,
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: `/pwa-512x512.png?v=${DEFAULT_LOGO_VERSION}`,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: `/pwa-maskable-512x512.png?v=${DEFAULT_LOGO_VERSION}`,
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

async function readLocalPublicFile(relativeWebPath: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  const cleanRel = relativeWebPath.replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('..')) return null;

  const candidatePaths = [
    path.resolve(process.cwd(), 'public', cleanRel),
    path.resolve(process.cwd(), 'dist', cleanRel),
  ];

  const ext = path.extname(cleanRel).toLowerCase();
  const contentType =
    ext === '.webp'
      ? 'image/webp'
      : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : 'image/png';

  for (const filePath of candidatePaths) {
    try {
      const buffer = await fs.readFile(filePath);
      if (buffer.length > 0) {
        return { buffer, contentType };
      }
    } catch {
      // Try next path
    }
  }
  return null;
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

  const found = await readLocalPublicFile(fileName);
  if (found) return found;

  throw new Error('Default PWA icon not found');
}

export async function resolvePwaIconBinary(
  size: number,
  maskable: boolean,
  forceRefresh = true
): Promise<{ buffer: Buffer; contentType: string; isCustom: boolean }> {
  const branding = await fetchStoreBranding(forceRefresh);

  if (
    branding.logoUrl === DEFAULT_LOGO_ASSET ||
    (!branding.logoUrl && !branding.pwaIconUrl)
  ) {
    const fallback = await readStaticFallbackIcon(size, maskable);
    return { ...fallback, isCustom: false };
  }

  const candidates = [branding.pwaIconUrl, branding.logoUrl].filter(Boolean);

  for (const src of candidates) {
    const decoded = decodeDataImageUrl(src);
    if (decoded) {
      return { ...decoded, isCustom: true };
    }

    if (src.startsWith('/')) {
      if (src === '/pwa-512x512.png' || src === DEFAULT_LOGO_ASSET) {
        const fallback = await readStaticFallbackIcon(size, maskable);
        return { ...fallback, isCustom: false };
      }
      const localFile = await readLocalPublicFile(src);
      if (localFile) {
        return { ...localFile, isCustom: true };
      }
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
