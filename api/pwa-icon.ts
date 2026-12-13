/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolvePwaIconBinary } from './_lib/pwaBranding.js';

interface IconReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface IconRes {
  status: (code: number) => IconRes;
  setHeader: (name: string, value: string) => void;
  send: (body: Buffer | string) => void;
  json: (body: unknown) => void;
}

export default async function handler(req: IconReq, res: IconRes) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const rawSize = Array.isArray(req.query?.size) ? req.query?.size[0] : req.query?.size;
  const size = Math.min(512, Math.max(48, Number(rawSize) || 192));
  const rawMask = Array.isArray(req.query?.maskable)
    ? req.query?.maskable[0]
    : req.query?.maskable;
  const maskable = rawMask === '1' || rawMask === 'true';
  const rawVersion = Array.isArray(req.query?.v) ? req.query?.v[0] : req.query?.v;

  try {
    const icon = await resolvePwaIconBinary(size, maskable, Boolean(rawVersion));
    res.setHeader('Content-Type', icon.contentType);
    res.setHeader(
      'Cache-Control',
      rawVersion
        ? 'public, max-age=31536000, immutable'
        : 'no-cache, no-store, must-revalidate'
    );
    res.status(200).send(icon.buffer);
  } catch {
    res.status(404).send('Icon not found');
  }
}
