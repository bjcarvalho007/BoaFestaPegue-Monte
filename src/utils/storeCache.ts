/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Product, Review, StoreSettings } from '../types';

const SETTINGS_CACHE_KEY = 'boa_festa_cached_settings_v2';
const PRODUCTS_CACHE_KEY = 'boa_festa_cached_products_v2';
const REVIEWS_CACHE_KEY = 'boa_festa_cached_reviews_v2';

export function applyFontScaleToDocument(fontScale?: number): void {
  if (typeof document === 'undefined') return;
  const numeric = Number(fontScale);
  const clamped =
    !Number.isNaN(numeric) && numeric >= 75 && numeric <= 140 ? numeric : 100;
  document.documentElement.style.fontSize = `${(clamped / 100) * 16}px`;
}

export function applyStoredFontScaleOnBoot(): void {
  const cached = readCachedStoreSettings();
  if (cached?.fontScale) {
    applyFontScaleToDocument(cached.fontScale);
  }
}

export function readCachedStoreSettings(): StoreSettings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoreSettings;
    if (!parsed || typeof parsed !== 'object' || !parsed.storeName) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedStoreSettings(settings: StoreSettings): void {
  try {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {
    try {
      // Fallback without inline base64 logo/hero if storage is nearly full
      const slim: StoreSettings = {
        ...settings,
        logoUrl: settings.logoUrl?.startsWith('data:') ? '' : settings.logoUrl,
        pwaIconUrl: settings.pwaIconUrl?.startsWith('data:') ? '' : settings.pwaIconUrl,
        heroImage: settings.heroImage?.startsWith('data:') ? '' : settings.heroImage,
        heroImages: [],
      };
      localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(slim));
    } catch {
      // Ignore storage quota issues
    }
  }
}

export function readCachedProducts(): Product[] | null {
  try {
    const raw = localStorage.getItem(PRODUCTS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Product[]) : null;
  } catch {
    return null;
  }
}

export function writeCachedProducts(products: Product[]): void {
  try {
    localStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify(products));
  } catch {
    // If product data URLs exceed localStorage quota, keep existing or clear stale cache
    try {
      localStorage.removeItem(PRODUCTS_CACHE_KEY);
    } catch {
      // Ignore storage cleanup issues
    }
  }
}

export function readCachedReviews(): Review[] | null {
  try {
    const raw = localStorage.getItem(REVIEWS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Review[]) : null;
  } catch {
    return null;
  }
}

export function writeCachedReviews(reviews: Review[]): void {
  try {
    localStorage.setItem(REVIEWS_CACHE_KEY, JSON.stringify(reviews));
  } catch {
    // Ignore storage quota issues
  }
}
