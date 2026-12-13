/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { StoreSettings } from '../types';
import { getImageUrl } from './image';

export const PWA_INSTALLED_STORAGE_KEY = 'boa_festa_pwa_installed_v1';
export const PWA_APPLIED_LOGO_KEY = 'boa_festa_applied_logo_sig_v1';
export const PWA_UPDATED_NOTICE_KEY = 'boa_festa_logo_updated_notice_v1';

function simpleHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export const DEFAULT_LOGO_ASSET = '/assets/aistudio/baixados_fd905025.webp';
export const DEFAULT_LOGO_VERSION = 'boafesta-logo-v2';

export function computeLogoSignature(
  settings: Pick<StoreSettings, 'logoUrl' | 'pwaIconUrl' | 'logoUpdatedAt'>
): string {
  const rawIcon = (settings.pwaIconUrl || '').trim();
  const rawLogo = (settings.logoUrl || '').trim();
  const explicitStamp = (settings.logoUpdatedAt || '').trim();
  const isDefaultOfficial =
    (!rawIcon && !rawLogo) ||
    (rawLogo === DEFAULT_LOGO_ASSET && (!rawIcon || rawIcon === '/pwa-512x512.png'));

  if (isDefaultOfficial) {
    return explicitStamp && explicitStamp !== DEFAULT_LOGO_VERSION
      ? `${explicitStamp}_${DEFAULT_LOGO_VERSION}`
      : DEFAULT_LOGO_VERSION;
  }

  if (explicitStamp) {
    return `${explicitStamp}_${simpleHash(rawIcon || rawLogo)}`;
  }
  return `logo_${simpleHash(rawIcon || rawLogo)}`;
}

function loadHtmlImage(src: string, crossOrigin?: boolean): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = 'anonymous';
    }
    const timer = setTimeout(() => {
      reject(new Error('Tempo esgotado ao carregar imagem.'));
    }, 6000);
    img.onload = () => {
      clearTimeout(timer);
      resolve({ img, cleanup: () => {} });
    };
    img.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Falha ao carregar imagem.'));
    };
    img.src = src;
  });
}

export async function generateSquarePwaIconPng(source: File | string): Promise<string> {
  if (typeof document === 'undefined') return '';

  let objectUrl = '';
  let resolvedSrc = '';
  const isFile = typeof source !== 'string';

  if (isFile) {
    objectUrl = URL.createObjectURL(source);
    resolvedSrc = objectUrl;
  } else {
    resolvedSrc = getImageUrl(source);
    if (!resolvedSrc) return '';
  }

  try {
    const useCors = !isFile && /^https?:\/\//i.test(resolvedSrc);
    const { img } = await loadHtmlImage(resolvedSrc, useCors);

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const sizes = [512, 384, 256, 192];
    let bestPng = '';

    for (const targetSize of sizes) {
      canvas.width = targetSize;
      canvas.height = targetSize;

      // Crisp white background guarantees clean Android maskable and iOS touch icons
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetSize, targetSize);

      // Fit logo comfortably inside the 82% safe zone so circular/squircle crops never clip edges
      const maxInner = targetSize * 0.82;
      const iw = img.naturalWidth || img.width || targetSize;
      const ih = img.naturalHeight || img.height || targetSize;
      const scale = Math.min(maxInner / iw, maxInner / ih);
      const drawW = Math.max(1, Math.round(iw * scale));
      const drawH = Math.max(1, Math.round(ih * scale));
      const dx = Math.round((targetSize - drawW) / 2);
      const dy = Math.round((targetSize - drawH) / 2);

      ctx.drawImage(img, dx, dy, drawW, drawH);

      const candidate = canvas.toDataURL('image/png');
      bestPng = candidate;
      if (candidate.length <= 120000) {
        break;
      }
    }

    return bestPng;
  } catch {
    return '';
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export function syncDocumentPwaBranding(settings: StoreSettings): string {
  const sig = computeLogoSignature(settings);
  if (typeof document === 'undefined') return sig;

  const fullTitle = settings.storeSubtitle
    ? `${settings.storeName} - ${settings.storeSubtitle}`
    : settings.storeName;
  if (fullTitle) {
    document.title = fullTitle;
  }

  const appleTitle = document.getElementById('app-apple-title') as HTMLMetaElement | null;
  if (appleTitle && settings.storeName) {
    appleTitle.content = settings.storeName.trim().slice(0, 24);
  }

  const isDefaultSig = sig === DEFAULT_LOGO_VERSION;
  const encodedSig = encodeURIComponent(sig);
  const manifestHref = `/manifest.webmanifest?v=${encodedSig}`;
  const manifestLink = document.getElementById('app-manifest') as HTMLLinkElement | null;
  if (manifestLink && manifestLink.getAttribute('href') !== manifestHref) {
    manifestLink.setAttribute('href', manifestHref);
  }

  const faviconHref = isDefaultSig
    ? `/pwa-192x192.png?v=${DEFAULT_LOGO_VERSION}`
    : `/api/pwa-icon?size=192&v=${encodedSig}`;
  const faviconLink = document.getElementById('app-favicon') as HTMLLinkElement | null;
  if (faviconLink && faviconLink.getAttribute('href') !== faviconHref) {
    faviconLink.setAttribute('href', faviconHref);
  }

  const appleIconHref = isDefaultSig
    ? `/apple-touch-icon.png?v=${DEFAULT_LOGO_VERSION}`
    : `/api/pwa-icon?size=180&v=${encodedSig}`;
  const appleIconLink = document.getElementById('app-apple-icon') as HTMLLinkElement | null;
  if (appleIconLink && appleIconLink.getAttribute('href') !== appleIconHref) {
    appleIconLink.setAttribute('href', appleIconHref);
  }

  return sig;
}

export async function purgePwaAssetCachesAndUpdateSW(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames.map(async (cacheName) => {
          const cache = await caches.open(cacheName);
          const keys = await cache.keys();
          await Promise.all(
            keys.map((req) => {
              const url = req.url || '';
              if (
                url.includes('/manifest.webmanifest') ||
                url.includes('/api/manifest') ||
                url.includes('/api/pwa-icon') ||
                url.includes('/pwa-') ||
                url.includes('/apple-touch-icon')
              ) {
                return cache.delete(req);
              }
              return Promise.resolve(false);
            })
          );
        })
      );
    }
  } catch {
    // Ignore cache cleanup errors on restricted browsers
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        await reg.update().catch(() => {});
      }
    }
  } catch {
    // Ignore SW update errors
  }

  try {
    // Warm up the fresh manifest and icon endpoints bypassing browser HTTP cache
    await Promise.allSettled([
      fetch(`/manifest.webmanifest?t=${Date.now()}`, { cache: 'reload' }),
      fetch(`/api/pwa-icon?size=192&t=${Date.now()}`, { cache: 'reload' }),
    ]);
  } catch {
    // Ignore warm-up network errors
  }
}
