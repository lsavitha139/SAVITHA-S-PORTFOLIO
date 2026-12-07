import {
  type ApiRequest,
  type ApiResponse,
  isAuthorizedRequest,
  loadStore,
  saveStore,
  setNoStoreHeaders,
} from '../_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'DELETE') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (!(await isAuthorizedRequest(req))) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const rawParam = req.query?.filename;
  const filename = Array.isArray(rawParam) ? rawParam[0] : rawParam || '';
  const target = decodeURIComponent(filename);
  try {
    const store = await loadStore(true);
    store.downloads = store.downloads.filter((item) => item.filename !== target);
    await saveStore(store);
    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to delete uploaded file.',
    });
  }
}
