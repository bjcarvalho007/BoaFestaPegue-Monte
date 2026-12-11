/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  getRequestBodyRecord,
  removePushSubscription,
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

  const body = getRequestBodyRecord(req);
  const endpoint = typeof body.endpoint === 'string' ? body.endpoint : undefined;
  const removed = await removePushSubscription(caller.uid, endpoint);
  res.status(200).json({ ok: true, removed });
}
