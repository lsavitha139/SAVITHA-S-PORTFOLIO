import {
  type ApiRequest,
  type ApiResponse,
  getAuthStatus,
  setNoStoreHeaders,
} from '../_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const status = await getAuthStatus();
  res.status(200).json(status);
}
