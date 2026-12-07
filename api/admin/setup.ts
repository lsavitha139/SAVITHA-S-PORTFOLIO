import {
  type ApiRequest,
  type ApiResponse,
  getStorageMode,
  isAuthRateLimited,
  parseJsonBody,
  recordAuthFailure,
  setNoStoreHeaders,
  setupInitialAdmin,
} from '../_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (isAuthRateLimited(req)) {
    res.status(429).json({ error: 'Too many attempts. Please wait and try again.' });
    return;
  }

  const body = await parseJsonBody(req);
  const password = typeof body.password === 'string' ? body.password.trim() : '';
  const recoveryKey = typeof body.recoveryKey === 'string' ? body.recoveryKey.trim() : undefined;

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
    res.status(200).json({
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
}
