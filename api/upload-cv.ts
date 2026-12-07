import path from 'node:path';
import {
  type ApiRequest,
  type ApiResponse,
  isAuthorizedRequest,
  isValidMediaUrl,
  loadStore,
  parseJsonBody,
  saveStore,
  setNoStoreHeaders,
  type StoredFile,
} from './_lib/store.js';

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
  const filename = typeof body.filename === 'string' ? path.basename(body.filename) : '';
  const base64Data = typeof body.base64Data === 'string' ? body.base64Data : '';
  if (!filename || filename === '.' || filename === '..' || !base64Data || !isValidMediaUrl(base64Data)) {
    res.status(400).json({ error: 'Valid filename and base64Data are required.' });
    return;
  }

  try {
    const store = await loadStore(true);
    const approxBytes = Math.round((base64Data.length * 3) / 4);
    const entry: StoredFile = {
      filename,
      size: approxBytes,
      uploadedAt: new Date().toISOString(),
      url: base64Data,
    };
    store.downloads = [entry, ...store.downloads.filter((item) => item.filename !== filename)];
    await saveStore(store);
    res.status(200).json({ ok: true, file: entry });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to save uploaded file.',
    });
  }
}
