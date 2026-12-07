import {
  type ApiRequest,
  type ApiResponse,
  getStorageMode,
  issueAdminToken,
  parseJsonBody,
  setNoStoreHeaders,
  verifyPasscode,
} from '../_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = await parseJsonBody(req);
  const password = typeof body.password === 'string' ? body.password.trim() : '';
  if (verifyPasscode(password)) {
    const token = await issueAdminToken();
    res.status(200).json({ token, storageMode: getStorageMode() });
    return;
  }
  res.status(401).json({ error: 'Invalid credentials.' });
}
