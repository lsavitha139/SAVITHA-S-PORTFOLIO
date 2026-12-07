import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

export interface StoredFile {
  filename: string;
  size: number;
  uploadedAt: string;
  url: string;
}

export interface StoredSubmission {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface StoredToken {
  hash: string;
  expiresAt: number;
}

export interface StoreShape {
  portfolio: Record<string, unknown> | null;
  downloads: StoredFile[];
  submissions: StoredSubmission[];
  tokens: StoredToken[];
}

export type StorageMode = 'cloud' | 'file' | 'ephemeral';

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export interface ApiResponse extends ServerResponse {
  status: (code: number) => ApiResponse;
  json: (data: unknown) => void;
}

const STORE_KEY = 'savitha_portfolio_store_v1';
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || '998045';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const FILE_STORE_PATH = path.resolve(DATA_DIR, 'portfolio-store.json');
const TMP_STORE_PATH = '/tmp/savitha-portfolio-store.json';

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL ||
    '';
  const token =
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    '';
  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
}

export function getStorageMode(): StorageMode {
  if (getRedisConfig()) {
    return 'cloud';
  }
  if (!process.env.VERCEL) {
    return 'file';
  }
  return 'ephemeral';
}

function emptyStore(): StoreShape {
  return {
    portfolio: null,
    downloads: [],
    submissions: [],
    tokens: [],
  };
}

function normalizeStore(parsed: Partial<StoreShape> | null | undefined): StoreShape {
  if (!parsed || typeof parsed !== 'object') {
    return emptyStore();
  }
  const now = Date.now();
  return {
    portfolio: parsed.portfolio && typeof parsed.portfolio === 'object' ? parsed.portfolio : null,
    downloads: Array.isArray(parsed.downloads) ? parsed.downloads : [],
    submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
    tokens: Array.isArray(parsed.tokens)
      ? parsed.tokens.filter((t) => t && typeof t.hash === 'string' && Number(t.expiresAt) > now)
      : [],
  };
}

export async function loadStore(strict = false): Promise<StoreShape> {
  const redis = getRedisConfig();
  if (redis) {
    try {
      const res = await fetch(redis.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['GET', STORE_KEY]),
      });
      if (res.ok) {
        const json = (await res.json()) as { result?: string | null };
        if (typeof json.result === 'string' && json.result) {
          return normalizeStore(JSON.parse(json.result) as Partial<StoreShape>);
        }
        return emptyStore();
      }
      if (strict) {
        throw new Error(`Cloud store read failed (${res.status})`);
      }
    } catch (err) {
      if (strict) {
        throw err instanceof Error ? err : new Error('Cloud store read failed');
      }
    }
    return emptyStore();
  }

  const targetPath = process.env.VERCEL ? TMP_STORE_PATH : FILE_STORE_PATH;
  try {
    if (!fs.existsSync(targetPath)) {
      const initial = emptyStore();
      if (!process.env.VERCEL) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(targetPath, JSON.stringify(initial, null, 2));
      }
      return initial;
    }
    const raw = fs.readFileSync(targetPath, 'utf8');
    return normalizeStore(JSON.parse(raw) as Partial<StoreShape>);
  } catch {
    return emptyStore();
  }
}

export async function saveStore(store: StoreShape): Promise<void> {
  const normalized = normalizeStore(store);
  const serialized = JSON.stringify(normalized, null, 2);

  const redis = getRedisConfig();
  if (redis) {
    const res = await fetch(redis.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redis.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(['SET', STORE_KEY, serialized]),
    });
    if (!res.ok) {
      throw new Error(`Cloud store write failed (${res.status})`);
    }
    return;
  }

  const targetPath = process.env.VERCEL ? TMP_STORE_PATH : FILE_STORE_PATH;
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, serialized);
  fs.renameSync(tmpPath, targetPath);
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyPasscode(password: string): boolean {
  return safeEqual(password, ADMIN_PASSCODE);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function issueAdminToken(): Promise<string> {
  const rawToken = crypto.randomBytes(24).toString('hex');
  const store = await loadStore(true);
  store.tokens = [
    ...store.tokens.slice(-19),
    { hash: hashToken(rawToken), expiresAt: Date.now() + TOKEN_TTL_MS },
  ];
  await saveStore(store);
  return rawToken;
}

export async function revokeAdminToken(rawToken: string): Promise<void> {
  const hashed = hashToken(rawToken);
  const store = await loadStore(true);
  store.tokens = store.tokens.filter((t) => t.hash !== hashed);
  await saveStore(store);
}

export function extractBearerToken(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  const auth = Array.isArray(header) ? header[0] : header;
  if (!auth || !auth.startsWith('Bearer ')) {
    return null;
  }
  const token = auth.slice('Bearer '.length).trim();
  return token || null;
}

export async function isAuthorizedRequest(req: IncomingMessage): Promise<boolean> {
  const token = extractBearerToken(req);
  if (!token) return false;
  const hashed = hashToken(token);
  const store = await loadStore();
  return store.tokens.some((t) => t.hash === hashed && t.expiresAt > Date.now());
}

export function isValidMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('data:application/pdf') ||
    trimmed.startsWith('data:audio/')
  );
}

export async function parseJsonBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function setNoStoreHeaders(res: ServerResponse): void {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Storage-Mode', getStorageMode());
}
