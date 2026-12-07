import {
  type ApiRequest,
  type ApiResponse,
  getStorageMode,
  isAuthorizedRequest,
  loadStore,
  parseJsonBody,
  saveStore,
  setNoStoreHeaders,
} from './_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);

  if (req.method === 'GET') {
    const store = await loadStore();
    if (!store.portfolio) {
      res.status(204).end();
      return;
    }
    res.status(200).json(store.portfolio);
    return;
  }

  if (req.method === 'PUT') {
    if (!(await isAuthorizedRequest(req))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const body = await parseJsonBody(req);
    if (!body || !('profile' in body)) {
      res.status(400).json({ error: 'Invalid portfolio payload.' });
      return;
    }
    try {
      const store = await loadStore(true);
      store.portfolio = {
        ...body,
        updatedAt:
          typeof body.updatedAt === 'string' && body.updatedAt
            ? body.updatedAt
            : new Date().toISOString(),
      };
      await saveStore(store);
      res.status(200).json({
        ok: true,
        storageMode: getStorageMode(),
        portfolio: store.portfolio,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to save portfolio to cloud store.',
      });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
