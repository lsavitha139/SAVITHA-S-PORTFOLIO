import {
  type ApiRequest,
  type ApiResponse,
  clearAuthFailures,
  getStorageMode,
  isAuthRateLimited,
  parseJsonBody,
  recordAuthFailure,
  resetPasswordWithRecoveryKey,
  setNoStoreHeaders,
} from '../_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (isAuthRateLimited(req)) {
    res.status(429).json({ error: 'Too many failed attempts. Please wait 15 minutes and try again.' });
    return;
  }

  const body = await parseJsonBody(req);
  const recoveryKey = typeof body.recoveryKey === 'string' ? body.recoveryKey.trim() : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';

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
    res.status(200).json({
      token: result.token,
      storageMode: getStorageMode(),
    });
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
}
