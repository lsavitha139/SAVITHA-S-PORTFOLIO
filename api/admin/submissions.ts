import {
  type ApiRequest,
  type ApiResponse,
  isAuthorizedRequest,
  loadStore,
  setNoStoreHeaders,
} from '../_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (!(await isAuthorizedRequest(req))) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const store = await loadStore();
  res.status(200).json(store.submissions);
}
