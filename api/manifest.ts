/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { buildDynamicManifest } from './_lib/pwaBranding.js';
import { ServerlessReq, ServerlessRes } from './_lib/push.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  try {
    const manifest = await buildDynamicManifest();
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.status(200).json(manifest);
  } catch {
    res.status(500).json({ ok: false, error: 'Erro ao gerar manifest do aplicativo.' });
  }
}
