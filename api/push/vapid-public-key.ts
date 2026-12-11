/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getOrInitVapidConfig, ServerlessReq, ServerlessRes } from '../_lib/push.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  try {
    const config = await getOrInitVapidConfig();
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, publicKey: config.publicKey });
  } catch {
    res.status(500).json({ ok: false, error: 'Falha ao obter chave de notificação.' });
  }
}
