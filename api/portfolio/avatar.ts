import {
  type ApiRequest,
  type ApiResponse,
  isAuthorizedRequest,
  isValidMediaUrl,
  loadStore,
  parseJsonBody,
  saveStore,
  setNoStoreHeaders,
} from '../_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'PUT') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (!(await isAuthorizedRequest(req))) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const body = await parseJsonBody(req);
  const avatarUrl = typeof body.avatarUrl === 'string' ? body.avatarUrl : '';
  if (!avatarUrl || !isValidMediaUrl(avatarUrl)) {
    res.status(400).json({ error: 'Invalid or missing avatarUrl.' });
    return;
  }

  try {
    const store = await loadStore(true);
    if (store.portfolio && typeof store.portfolio.profile === 'object' && store.portfolio.profile !== null) {
      (store.portfolio.profile as Record<string, unknown>).avatarUrl = avatarUrl;
      store.portfolio.updatedAt = new Date().toISOString();
      await saveStore(store);
    }
    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to update avatar.',
    });
  }
}
