import {
  type ApiRequest,
  type ApiResponse,
  extractBearerToken,
  revokeAdminToken,
  setNoStoreHeaders,
} from '../_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const token = extractBearerToken(req);
  if (token) {
    await revokeAdminToken(token);
  }
  res.status(200).json({ ok: true });
}
