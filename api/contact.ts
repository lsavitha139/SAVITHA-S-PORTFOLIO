import {
  type ApiRequest,
  type ApiResponse,
  loadStore,
  parseJsonBody,
  saveStore,
  setNoStoreHeaders,
  type StoredSubmission,
} from './_lib/store.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = await parseJsonBody(req);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : 'General Inquiry';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (!name || !email || !message) {
    res.status(400).json({ error: 'Name, email, and message are required.' });
    return;
  }

  try {
    const store = await loadStore(true);
    const entry: StoredSubmission = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      email,
      subject: subject || 'Portfolio Inquiry',
      message,
      createdAt: new Date().toISOString(),
    };
    store.submissions.unshift(entry);
    await saveStore(store);
    res.status(201).json({ ok: true, submission: entry });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to save inquiry.',
    });
  }
}
