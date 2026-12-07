import {
  type ApiRequest,
  type ApiResponse,
  isAuthorizedRequest,
  parseJsonBody,
  setNoStoreHeaders,
  updateAdminCredentials,
} from '../_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (!(await isAuthorizedRequest(req))) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const body = await parseJsonBody(req);
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword.trim() : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';
  const newRecoveryKey = typeof body.newRecoveryKey === 'string' ? body.newRecoveryKey.trim() : '';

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

  res.status(200).json({ ok: true, hasRecoveryKey: result.hasRecoveryKey });
}
