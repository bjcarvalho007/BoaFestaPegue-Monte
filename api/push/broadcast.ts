/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  broadcastPush,
  getRequestBodyRecord,
  ServerlessReq,
  ServerlessRes,
  verifyFirebaseIdToken,
} from '../_lib/push.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const caller = await verifyFirebaseIdToken(req.headers.authorization);
  if (!caller) {
    res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
    return;
  }
  if (!caller.isAdmin) {
    res.status(403).json({ ok: false, error: 'Apenas administradores podem enviar avisos gerais.' });
    return;
  }

  const reqBody = getRequestBodyRecord(req);
  const title = typeof reqBody.title === 'string' ? reqBody.title.trim() : '';
  const body = typeof reqBody.body === 'string' ? reqBody.body.trim() : '';
  const tag = typeof reqBody.tag === 'string' ? reqBody.tag.trim() : undefined;

  if (!title || !body) {
    res.status(400).json({ ok: false, error: 'Título e mensagem são obrigatórios.' });
    return;
  }

  const result = await broadcastPush(caller, { title, body, tag, url: '/' });
  res.status(200).json({ ok: true, sent: result.sent });
}
