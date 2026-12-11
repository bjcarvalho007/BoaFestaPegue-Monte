/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { fetchDriveFolderImages } from './api/drive-folder.ts';
import {
  getOrInitVapidConfig,
  verifyFirebaseIdToken,
  upsertPushSubscription,
  removePushSubscription,
  notifyAdminsPush,
  notifyUserPush,
  broadcastPush,
} from './api/_lib/push.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);

  void getOrInitVapidConfig().catch(() => {
    // Will retry lazily on first push request
  });

  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  app.use('/api/push', express.json({ limit: '64kb' }));

  app.get('/api/drive-folder', async (req, res) => {
    const rawParam = req.query.folder || req.query.url || req.query.folderId;
    const folderInput = Array.isArray(rawParam)
      ? String(rawParam[0] || '')
      : String(rawParam || '');

    const result = await fetchDriveFolderImages(folderInput);
    res.setHeader('Cache-Control', 'public, max-age=120');
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.get('/api/push/vapid-public-key', async (_req, res) => {
    try {
      const config = await getOrInitVapidConfig();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, publicKey: config.publicKey });
    } catch {
      res.status(500).json({ ok: false, error: 'Falha ao obter chave de notificação.' });
    }
  });

  app.post('/api/push/subscribe', async (req, res) => {
    const caller = await verifyFirebaseIdToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
      return;
    }

    const saved = await upsertPushSubscription(caller, req.body?.subscription);
    if (!saved) {
      res.status(400).json({ ok: false, error: 'Inscrição push inválida.' });
      return;
    }

    res.json({ ok: true, subId: saved.subId });
  });

  app.post('/api/push/unsubscribe', async (req, res) => {
    const caller = await verifyFirebaseIdToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
      return;
    }

    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : undefined;
    const removed = await removePushSubscription(caller.uid, endpoint);
    res.json({ ok: true, removed });
  });

  app.post('/api/push/notify-admins', async (req, res) => {
    const caller = await verifyFirebaseIdToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const tag = typeof req.body?.tag === 'string' ? req.body.tag.trim() : undefined;

    if (!title || !body) {
      res.status(400).json({ ok: false, error: 'Título e mensagem são obrigatórios.' });
      return;
    }

    const result = await notifyAdminsPush(caller, { title, body, tag, url: '/' });
    res.json({ ok: true, sent: result.sent });
  });

  app.post('/api/push/notify-user', async (req, res) => {
    const caller = await verifyFirebaseIdToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
      return;
    }
    if (!caller.isAdmin) {
      res.status(403).json({ ok: false, error: 'Apenas administradores podem notificar clientes.' });
      return;
    }

    const targetUserId =
      typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const tag = typeof req.body?.tag === 'string' ? req.body.tag.trim() : undefined;

    if (!targetUserId || !title || !body) {
      res.status(400).json({ ok: false, error: 'Destinatário, título e mensagem são obrigatórios.' });
      return;
    }

    const result = await notifyUserPush(caller, targetUserId, { title, body, tag, url: '/' });
    res.json({ ok: true, sent: result.sent });
  });

  app.post('/api/push/broadcast', async (req, res) => {
    const caller = await verifyFirebaseIdToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
      return;
    }
    if (!caller.isAdmin) {
      res.status(403).json({ ok: false, error: 'Apenas administradores podem enviar avisos gerais.' });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const tag = typeof req.body?.tag === 'string' ? req.body.tag.trim() : undefined;

    if (!title || !body) {
      res.status(400).json({ ok: false, error: 'Título e mensagem são obrigatórios.' });
      return;
    }

    const result = await broadcastPush(caller, { title, body, tag, url: '/' });
    res.json({ ok: true, sent: result.sent });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
