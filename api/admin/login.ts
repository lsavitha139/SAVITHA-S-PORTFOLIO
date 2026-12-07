import {
  type ApiRequest,
  type ApiResponse,
  clearAuthFailures,
  getStorageMode,
  isAuthRateLimited,
  issueAdminToken,
  parseJsonBody,
  recordAuthFailure,
  setNoStoreHeaders,
  verifyPasscode,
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
  const password = typeof body.password === 'string' ? body.password.trim() : '';
  if (await verifyPasscode(password)) {
    clearAuthFailures(req);
    const token = await issueAdminToken();
    res.status(200).json({ token, storageMode: getStorageMode() });
    return;
  }
  recordAuthFailure(req);
  res.status(401).json({ error: 'Invalid credentials.' });
}
