import type { ContactSubmission, PortfolioData, UploadedFileItem } from '../types/portfolio';

const DB_NAME = 'savitha_portfolio_db';
const DB_VERSION = 1;
const STORE_KV = 'kv_store';

const KEY_PORTFOLIO = 'portfolio_data';
const KEY_FILES = 'uploaded_files';
const KEY_SUBMISSIONS = 'contact_submissions';
const KEY_PENDING_SYNC = 'portfolio_pending_sync';

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function markPendingSync(pending: boolean): Promise<void> {
  try {
    if (pending) {
      localStorage.setItem(KEY_PENDING_SYNC, '1');
    } else {
      localStorage.removeItem(KEY_PENDING_SYNC);
    }
  } catch {
    // Ignore localStorage error
  }
  await idbSet<boolean>(KEY_PENDING_SYNC, pending);
}

export async function hasPendingSync(): Promise<boolean> {
  try {
    if (localStorage.getItem(KEY_PENDING_SYNC) === '1') {
      return true;
    }
  } catch {
    // Ignore localStorage error
  }
  const idbFlag = await idbGet<boolean>(KEY_PENDING_SYNC);
  return idbFlag === true;
}

export async function loadSavedPortfolio(): Promise<PortfolioData | null> {
  const fromIdb = await idbGet<PortfolioData>(KEY_PORTFOLIO);
  if (fromIdb && fromIdb.profile) {
    return fromIdb;
  }
  try {
    const raw = localStorage.getItem('cached_portfolio_data');
    if (raw) {
      const parsed = JSON.parse(raw) as PortfolioData;
      if (parsed && parsed.profile) return parsed;
    }
  } catch {
    // Ignore localStorage parse errors
  }
  return null;
}

export async function savePortfolioLocally(
  data: PortfolioData,
  preserveTimestamp = false
): Promise<PortfolioData> {
  const stamped: PortfolioData = {
    ...data,
    updatedAt: preserveTimestamp && data.updatedAt ? data.updatedAt : new Date().toISOString(),
  };
  await idbSet(KEY_PORTFOLIO, stamped);
  try {
    localStorage.setItem('cached_portfolio_data', JSON.stringify(stamped));
    localStorage.removeItem('user_custom_avatar');
  } catch {
    // Quota exceeded on large gallery/avatar in localStorage; clear stale cache so IndexedDB remains authoritative
    try {
      localStorage.removeItem('cached_portfolio_data');
    } catch {
      // Ignore
    }
  }
  return stamped;
}

export async function loadSavedFiles(): Promise<UploadedFileItem[]> {
  const fromIdb = await idbGet<UploadedFileItem[]>(KEY_FILES);
  if (Array.isArray(fromIdb) && fromIdb.length > 0) {
    return fromIdb;
  }
  try {
    const customCvRaw = localStorage.getItem('user_custom_cv');
    if (customCvRaw) {
      const customCv = JSON.parse(customCvRaw) as UploadedFileItem;
      if (customCv?.url) return [customCv];
    }
  } catch {
    // Ignore
  }
  return [];
}

export async function saveFileLocally(file: UploadedFileItem): Promise<UploadedFileItem[]> {
  const existing = await loadSavedFiles();
  const next = [file, ...existing.filter((item) => item.filename !== file.filename)];
  await idbSet(KEY_FILES, next);
  try {
    if (file.filename.toLowerCase().endsWith('.pdf')) {
      localStorage.setItem('user_custom_cv', JSON.stringify(file));
    }
  } catch {
    // Ignore localStorage quota
  }
  return next;
}

export async function removeFileLocally(filename: string): Promise<UploadedFileItem[]> {
  const existing = await loadSavedFiles();
  const next = existing.filter((item) => item.filename !== filename);
  await idbSet(KEY_FILES, next);
  try {
    const customCvRaw = localStorage.getItem('user_custom_cv');
    if (customCvRaw) {
      const customCv = JSON.parse(customCvRaw) as UploadedFileItem;
      if (customCv?.filename === filename) {
        localStorage.removeItem('user_custom_cv');
      }
    }
  } catch {
    // Ignore
  }
  return next;
}

export async function loadSavedSubmissions(): Promise<ContactSubmission[]> {
  const fromIdb = await idbGet<ContactSubmission[]>(KEY_SUBMISSIONS);
  if (Array.isArray(fromIdb)) {
    return fromIdb;
  }
  try {
    const raw = localStorage.getItem('cached_submissions');
    if (raw) {
      const parsed = JSON.parse(raw) as ContactSubmission[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore
  }
  return [];
}

export async function saveSubmissionLocally(
  submission: ContactSubmission
): Promise<ContactSubmission[]> {
  const existing = await loadSavedSubmissions();
  const next = [submission, ...existing.filter((item) => item.id !== submission.id)];
  await idbSet(KEY_SUBMISSIONS, next);
  try {
    localStorage.setItem('cached_submissions', JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export async function deleteSubmissionLocally(id: string): Promise<ContactSubmission[]> {
  const existing = await loadSavedSubmissions();
  const next = existing.filter((item) => item.id !== id);
  await idbSet(KEY_SUBMISSIONS, next);
  try {
    localStorage.setItem('cached_submissions', JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return res.ok && ct.includes('application/json');
}

export const SYNC_CHANNEL_NAME = 'savitha_portfolio_sync';

export type SyncChannelMessage =
  | { type: 'portfolio-updated'; data: PortfolioData }
  | { type: 'files-updated' };

export function broadcastPortfolioUpdate(data: PortfolioData): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channel.postMessage({ type: 'portfolio-updated', data } satisfies SyncChannelMessage);
      channel.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
}

export function broadcastFilesUpdate(): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channel.postMessage({ type: 'files-updated' } satisfies SyncChannelMessage);
      channel.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
}
