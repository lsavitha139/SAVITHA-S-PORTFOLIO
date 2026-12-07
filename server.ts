import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import dotenv from 'dotenv';
import {
  clearAuthFailures,
  extractBearerToken,
  getAuthStatus,
  getStorageMode,
  isAuthorizedRequest,
  isAuthRateLimited,
  isValidMediaUrl,
  issueAdminToken,
  loadStore,
  recordAuthFailure,
  resetPasswordWithRecoveryKey,
  revokeAdminToken,
  saveStore,
  setNoStoreHeaders,
  setupInitialAdmin,
  updateAdminCredentials,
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
    try {
      const store = await loadStore(true);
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
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to save portfolio.',
      });
    }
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
    try {
      const store = await loadStore(true);
      if (store.portfolio && typeof store.portfolio.profile === 'object' && store.portfolio.profile !== null) {
        (store.portfolio.profile as Record<string, unknown>).avatarUrl = avatarUrl;
        store.portfolio.updatedAt = new Date().toISOString();
        await saveStore(store);
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to save avatar.',
      });
    }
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
    try {
      const store = await loadStore(true);
      if (store.portfolio) {
        store.portfolio.gallery = req.body.gallery;
        store.portfolio.updatedAt = new Date().toISOString();
        await saveStore(store);
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to save gallery.',
      });
    }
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
    try {
      const store = await loadStore(true);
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
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to save uploaded file.',
      });
    }
  });

  app.delete('/api/downloads/:filename', async (req, res) => {
    setNoStoreHeaders(res);
    if (!(await isAuthorizedRequest(req))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const target = decodeURIComponent(req.params.filename);
    try {
      const store = await loadStore(true);
      store.downloads = store.downloads.filter((item) => item.filename !== target);
      await saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to delete uploaded file.',
      });
    }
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

    try {
      const store = await loadStore(true);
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
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to save inquiry.',
      });
    }
  });

  app.get('/api/admin/status', async (_req, res) => {
    setNoStoreHeaders(res);
    const status = await getAuthStatus();
    res.json(status);
  });

  app.post('/api/admin/setup', async (req, res) => {
    setNoStoreHeaders(res);
    if (isAuthRateLimited(req)) {
      res.status(429).json({ error: 'Too many attempts. Please wait and try again.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const recoveryKey =
      typeof req.body?.recoveryKey === 'string' ? req.body.recoveryKey.trim() : undefined;
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }
    if (recoveryKey && recoveryKey.length < 6) {
      res.status(400).json({ error: 'Recovery Key must be at least 6 characters long.' });
      return;
    }
    try {
      const result = await setupInitialAdmin(password, recoveryKey);
      res.json({
        token: result.token,
        recoveryKey: result.recoveryKey,
        storageMode: getStorageMode(),
      });
    } catch (err) {
      recordAuthFailure(req);
      res.status(409).json({
        error: err instanceof Error ? err.message : 'Admin password is already configured.',
      });
    }
  });

  app.post('/api/admin/login', async (req, res) => {
    setNoStoreHeaders(res);
    if (isAuthRateLimited(req)) {
      res.status(429).json({
        error: 'Too many failed attempts. Please wait 15 minutes and try again.',
      });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (await verifyPasscode(password)) {
      clearAuthFailures(req);
      const token = await issueAdminToken();
      res.json({ token, storageMode: getStorageMode() });
      return;
    }
    recordAuthFailure(req);
    res.status(401).json({ error: 'Invalid credentials.' });
  });

  app.post('/api/admin/reset-password', async (req, res) => {
    setNoStoreHeaders(res);
    if (isAuthRateLimited(req)) {
      res.status(429).json({
        error: 'Too many failed attempts. Please wait 15 minutes and try again.',
      });
      return;
    }
    const recoveryKey =
      typeof req.body?.recoveryKey === 'string' ? req.body.recoveryKey.trim() : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
    if (!recoveryKey) {
      res.status(400).json({ error: 'Recovery Key is required.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      return;
    }
    const result = await resetPasswordWithRecoveryKey(recoveryKey, newPassword);
    if (result.ok) {
      clearAuthFailures(req);
      res.json({ token: result.token, storageMode: getStorageMode() });
      return;
    }
    if (result.reason === 'no_recovery_key') {
      res.status(400).json({
        error:
          'No Recovery Key is configured yet. Set ADMIN_RECOVERY_KEY in your Vercel Environment Variables or generate one inside Admin Security Settings.',
      });
      return;
    }
    recordAuthFailure(req);
    res.status(401).json({ error: 'Invalid Recovery Key. Please check and try again.' });
  });

  app.post('/api/admin/change-password', async (req, res) => {
    setNoStoreHeaders(res);
    if (!(await isAuthorizedRequest(req))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword.trim() : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
    const newRecoveryKey =
      typeof req.body?.newRecoveryKey === 'string' ? req.body.newRecoveryKey.trim() : '';
    if (!newPassword && !newRecoveryKey) {
      res.status(400).json({ error: 'Provide a new password or a new recovery key.' });
      return;
    }
    if (newPassword && newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      return;
    }
    if (newRecoveryKey && newRecoveryKey.length < 6) {
      res.status(400).json({ error: 'Recovery Key must be at least 6 characters long.' });
      return;
    }
    const result = await updateAdminCredentials({
      ...(newPassword ? { currentPassword, newPassword } : {}),
      ...(newRecoveryKey ? { newRecoveryKey } : {}),
    });
    if (!result.ok) {
      res.status(401).json({ error: result.error });
      return;
    }
    res.json({ ok: true, hasRecoveryKey: result.hasRecoveryKey });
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
    try {
      const store = await loadStore(true);
      store.submissions = store.submissions.filter((s) => s.id !== req.params.id);
      await saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to delete inquiry.',
      });
    }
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
