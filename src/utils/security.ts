/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export function sanitizeExternalUrl(url: string | undefined, fallback = '#'): string {
  if (!url) return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }

  return fallback;
}

export function sanitizeMailtoEmail(email: string | undefined): string {
  if (!email) return '';
  const cleaned = email.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
    return cleaned;
  }
  return '';
}

export function sanitizePhoneDigits(phone: string | undefined): string {
  return (phone || '').replace(/\D/g, '');
}
