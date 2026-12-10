/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const SAFE_DATA_IMAGE_REGEX = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function extractGoogleDriveFolderId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (host === 'drive.google.com' || host === 'docs.google.com') {
      const folderMatch = parsed.pathname.match(/\/(?:drive\/(?:u\/\d+\/)?)?folders\/([a-zA-Z0-9_-]{10,80})/);
      if (folderMatch?.[1]) return folderMatch[1];

      const embeddedId = parsed.pathname.includes('embeddedfolderview')
        ? parsed.searchParams.get('id')
        : null;
      if (embeddedId && /^[a-zA-Z0-9_-]{10,80}$/.test(embeddedId)) return embeddedId;
    }
  } catch {
    return null;
  }
  return null;
}

export function isGoogleDriveFolderUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  return extractGoogleDriveFolderId(rawUrl) !== null;
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();

    if (host === 'drive.google.com' || host === 'docs.google.com') {
      if (extractGoogleDriveFolderId(rawUrl)) return null;

      const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
      if (fileMatch?.[1]) return fileMatch[1];

      const dMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
      if (dMatch?.[1]) return dMatch[1];

      const idParam = parsed.searchParams.get('id');
      if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) return idParam;
    }

    if (host === 'lh3.googleusercontent.com') {
      const lhMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
      if (lhMatch?.[1]) return lhMatch[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function normalizeImageForStorage(imagePath: string | undefined): string {
  if (!imagePath) return '';
  const trimmed = imagePath.trim();
  if (!trimmed) return '';

  if (/^https?:\/\//i.test(trimmed)) {
    const driveId = extractGoogleDriveFileId(trimmed);
    if (driveId) {
      return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`;
    }
  }
  return trimmed;
}

export function getGoogleDriveFallbackUrl(imagePath: string | undefined, attempt: number): string | null {
  if (!imagePath) return null;
  const driveId = extractGoogleDriveFileId(imagePath.trim());
  if (!driveId) return null;

  if (attempt === 1) {
    return `https://lh3.googleusercontent.com/d/${driveId}=w1000`;
  }
  if (attempt === 2) {
    return `https://drive.google.com/uc?export=view&id=${driveId}`;
  }
  return null;
}

export const getImageUrl = (imagePath: string | undefined): string => {
  if (!imagePath) return '';

  const trimmed = imagePath.trim();
  if (!trimmed) return '';

  if (SAFE_DATA_IMAGE_REGEX.test(trimmed)) {
    return trimmed;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        const driveId = extractGoogleDriveFileId(trimmed);
        if (driveId) {
          return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`;
        }
        return parsed.toString();
      }
    } catch {
      return '';
    }
  }

  // Reject dangerous schemes (javascript:, data:image/svg+xml, vbscript:) or protocol-relative URLs
  if (trimmed.includes(':') || trimmed.startsWith('//') || trimmed.includes('..')) {
    return '';
  }

  const baseUrl = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;

  const cleanPath = trimmed.replace(/^\/+/, '');
  return `${baseUrl}${cleanPath}`;
};
