import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import dotenv from 'dotenv';
import {
  extractBearerToken,
  getStorageMode,
  isAuthorizedRequest,
  isValidMediaUrl,
  issueAdminToken,
  loadStore,
  revokeAdminToken,
  saveStore,
  setNoStoreHeaders,
  verifyPasscode,
  type StoredFile,
  type StoredSubmission,
} from './api/_lib/store.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/portfolio', async (_req, res) => {
    setNoStoreHeaders(res);
    const store = await loadStore();
    if (!store.portfolio) {
      res.status(204).end();
      return;
    }
    res.json(store.portfolio);
  });

  app.put('/api/portfolio', async (req, res) => {
    setNoStoreHeaders(res);
    if (!(await isAuthorizedRequest(req))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!req.body || typeof req.body !== 'object' || !('profile' in req.body)) {
      res.status(400).json({ error: 'Invalid portfolio payload.' });
      return;
    }
    const store = await loadStore();
    const incoming = req.body as Record<string, unknown>;
    store.portfolio = {
      ...incoming,
      updatedAt:
        typeof incoming.updatedAt === 'string' && incoming.updatedAt
          ? incoming.updatedAt
          : new Date().toISOString(),
    };
    await saveStore(store);
    res.json({ ok: true, storageMode: getStorageMode(), portfolio: store.portfolio });
  });

  app.put('/api/portfolio/avatar', async (req, res) => {
    setNoStoreHeaders(res);
    if (!(await isAuthorizedRequest(req))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const avatarUrl = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl : '';
    if (!avatarUrl || !isValidMediaUrl(avatarUrl)) {
      res.status(400).json({ error: 'Invalid or missing avatarUrl.' });
      return;
    }
    const store = await loadStore();
    if (store.portfolio && typeof store.portfolio.profile === 'object' && store.portfolio.profile !== null) {
      (store.portfolio.profile as Record<string, unknown>).avatarUrl = avatarUrl;
      store.portfolio.updatedAt = new Date().toISOString();
      await saveStore(store);
    }
    res.json({ ok: true });
  });

  app.put('/api/portfolio/gallery', async (req, res) => {
    setNoStoreHeaders(res);
    if (!(await isAuthorizedRequest(req))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!Array.isArray(req.body?.gallery)) {
      res.status(400).json({ error: 'Invalid gallery array.' });
      return;
    }
    const store = await loadStore();
    if (store.portfolio) {
      store.portfolio.gallery = req.body.gallery;
      store.portfolio.updatedAt = new Date().toISOString();
      await saveStore(store);
    }
    res.json({ ok: true });
  });

  app.get('/api/downloads', async (_req, res) => {
    setNoStoreHeaders(res);
    const store = await loadStore();
    const list: StoredFile[] = [...store.downloads];
    const defaultPdfPath = path.resolve(__dirname, 'public/Resume_Savitha_S.pdf');
    if (fs.existsSync(defaultPdfPath) && !list.some((f) => f.filename === 'Resume_Savitha_S.pdf')) {
      const stat = fs.statSync(defaultPdfPath);
      list.push({
        filename: 'Resume_Savitha_S.pdf',
        size: stat.size,
        uploadedAt: stat.mtime.toISOString(),
        url: '/Resume_Savitha_S.pdf',
      });
    }
    res.json(list);
  });

  app.post('/api/upload-cv', async (req, res) => {
    setNoStoreHeaders(res);
    if (!(await isAuthorizedRequest(req))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const filename = typeof req.body?.filename === 'string' ? path.basename(req.body.filename) : '';
    const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
    if (!filename || filename === '.' || filename === '..' || !base64Data || !isValidMediaUrl(base64Data)) {
      res.status(400).json({ error: 'Valid filename and base64Data are required.' });
      return;
    }
    const store = await loadStore();
    const approxBytes = Math.round((base64Data.length * 3) / 4);
    const entry: StoredFile = {
      filename,
      size: approxBytes,
      uploadedAt: new Date().toISOString(),
      url: base64Data,
    };
    store.downloads = [entry, ...store.downloads.filter((item) => item.filename !== filename)];
    await saveStore(store);
    res.json({ ok: true, file: entry });
  });

  app.delete('/api/downloads/:filename', async (req, res) => {
    setNoStoreHeaders(res);
    if (!(await isAuthorizedRequest(req))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const target = decodeURIComponent(req.params.filename);
    const store = await loadStore();
    store.downloads = store.downloads.filter((item) => item.filename !== target);
    await saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/contact', async (req, res) => {
    setNoStoreHeaders(res);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : 'General Inquiry';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (!name || !email || !message) {
      res.status(400).json({ error: 'Name, email, and message are required.' });
      return;
    }

    const store = await loadStore();
    const entry: StoredSubmission = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      email,
      subject: subject || 'Portfolio Inquiry',
      message,
      createdAt: new Date().toISOString(),
    };
    store.submissions.unshift(entry);
    await saveStore(store);
    res.status(201).json({ ok: true, submission: entry });
  });

  app.post('/api/admin/login', async (req, res) => {
    setNoStoreHeaders(res);
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (verifyPasscode(password)) {
      const token = await issueAdminToken();
      res.json({ token, storageMode: getStorageMode() });
      return;
    }
    res.status(401).json({ error: 'Invalid credentials.' });
  });

  app.post('/api/admin/logout', async (req, res) => {
    setNoStoreHeaders(res);
    const token = extractBearerToken(req);
    if (token) {
      await revokeAdminToken(token);
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/submissions', async (req, res) => {
    setNoStoreHeaders(res);
    if (!(await isAuthorizedRequest(req))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const store = await loadStore();
    res.json(store.submissions);
  });

  app.delete('/api/admin/submissions/:id', async (req, res) => {
    setNoStoreHeaders(res);
    if (!(await isAuthorizedRequest(req))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const store = await loadStore();
    store.submissions = store.submissions.filter((s) => s.id !== req.params.id);
    await saveStore(store);
    res.json({ ok: true });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
