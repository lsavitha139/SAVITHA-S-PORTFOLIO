import fs from 'node:fs';
import path from 'node:path';
import {
  type ApiRequest,
  type ApiResponse,
  loadStore,
  setNoStoreHeaders,
  type StoredFile,
} from './_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const store = await loadStore();
  const list: StoredFile[] = [...store.downloads];
  const defaultPdfPath = path.resolve(process.cwd(), 'public/Resume_Savitha_S.pdf');
  if (fs.existsSync(defaultPdfPath) && !list.some((f) => f.filename === 'Resume_Savitha_S.pdf')) {
    const stat = fs.statSync(defaultPdfPath);
    list.push({
      filename: 'Resume_Savitha_S.pdf',
      size: stat.size,
      uploadedAt: stat.mtime.toISOString(),
      url: '/Resume_Savitha_S.pdf',
    });
  }
  res.status(200).json(list);
}
