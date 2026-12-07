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

export interface AdminAuthRecord {
  passwordHash?: string;
  recoveryKeyHash?: string;
  updatedAt?: string;
}

export interface StoreShape {
  portfolio: Record<string, unknown> | null;
  downloads: StoredFile[];
  submissions: StoredSubmission[];
  tokens: StoredToken[];
  adminAuth?: AdminAuthRecord | null;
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
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const MAX_AUTH_FAILURES = 10;

const authFailures = new Map<string, { count: number; resetAt: number }>();

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function getEnvRecoveryKey(): string {
  return (process.env.ADMIN_RECOVERY_KEY || '').trim();
}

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
    adminAuth: null,
  };
}

function normalizeStore(parsed: Partial<StoreShape> | null | undefined): StoreShape {
  if (!parsed || typeof parsed !== 'object') {
    return emptyStore();
  }
  const now = Date.now();
  const rawAuth = parsed.adminAuth;
  const adminAuth: AdminAuthRecord | null =
    rawAuth && typeof rawAuth === 'object'
      ? {
          ...(typeof rawAuth.passwordHash === 'string' && rawAuth.passwordHash
            ? { passwordHash: rawAuth.passwordHash }
            : {}),
          ...(typeof rawAuth.recoveryKeyHash === 'string' && rawAuth.recoveryKeyHash
            ? { recoveryKeyHash: rawAuth.recoveryKeyHash }
            : {}),
          ...(typeof rawAuth.updatedAt === 'string' && rawAuth.updatedAt
            ? { updatedAt: rawAuth.updatedAt }
            : {}),
        }
      : null;
  return {
    portfolio: parsed.portfolio && typeof parsed.portfolio === 'object' ? parsed.portfolio : null,
    downloads: Array.isArray(parsed.downloads) ? parsed.downloads : [],
    submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
    tokens: Array.isArray(parsed.tokens)
      ? parsed.tokens.filter((t) => t && typeof t.hash === 'string' && Number(t.expiresAt) > now)
      : [],
    adminAuth,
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

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyHashedSecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hex] = parts;
  if (!salt || !hex) return false;
  try {
    const derived = crypto.scryptSync(secret, salt, 64);
    const expected = Buffer.from(hex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function getClientKey(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (first) {
    return first.split(',')[0].trim() || 'unknown';
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function isAuthRateLimited(req: IncomingMessage): boolean {
  const key = getClientKey(req);
  const entry = authFailures.get(key);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    authFailures.delete(key);
    return false;
  }
  return entry.count >= MAX_AUTH_FAILURES;
}

export function recordAuthFailure(req: IncomingMessage): void {
  const key = getClientKey(req);
  const now = Date.now();
  const entry = authFailures.get(key);
  if (!entry || now > entry.resetAt) {
    authFailures.set(key, { count: 1, resetAt: now + AUTH_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearAuthFailures(req: IncomingMessage): void {
  authFailures.delete(getClientKey(req));
}

export async function getAuthStatus(): Promise<{
  needsInitialSetup: boolean;
  hasRecoveryKey: boolean;
  storageMode: StorageMode;
}> {
  const store = await loadStore();
  const envPass = getEnvPasscode();
  const envRec = getEnvRecoveryKey();
  const hasStoredPass = Boolean(store.adminAuth?.passwordHash);
  const hasStoredRec = Boolean(store.adminAuth?.recoveryKeyHash);
  return {
    needsInitialSetup: !envPass && !hasStoredPass,
    hasRecoveryKey: Boolean(envRec || hasStoredRec),
    storageMode: getStorageMode(),
  };
}

export async function verifyPasscode(password: string): Promise<boolean> {
  if (!password) return false;
  const store = await loadStore();
  if (store.adminAuth?.passwordHash) {
    return verifyHashedSecret(password, store.adminAuth.passwordHash);
  }
  const envPass = getEnvPasscode();
  if (envPass) {
    return safeEqual(password, envPass);
  }
  return false;
}

export async function setupInitialAdmin(
  password: string,
  customRecoveryKey?: string
): Promise<{ token: string; recoveryKey: string }> {
  const store = await loadStore(true);
  if (getEnvPasscode() || store.adminAuth?.passwordHash) {
    throw new Error('Admin password is already configured.');
  }
  const recoveryKey =
    customRecoveryKey && customRecoveryKey.trim().length >= 6
      ? customRecoveryKey.trim()
      : `REC-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

  const rawToken = crypto.randomBytes(24).toString('hex');
  store.adminAuth = {
    passwordHash: hashSecret(password),
    recoveryKeyHash: hashSecret(recoveryKey),
    updatedAt: new Date().toISOString(),
  };
  store.tokens = [
    ...store.tokens.slice(-19),
    { hash: hashToken(rawToken), expiresAt: Date.now() + TOKEN_TTL_MS },
  ];
  await saveStore(store);
  return { token: rawToken, recoveryKey };
}

export async function resetPasswordWithRecoveryKey(
  recoveryKey: string,
  newPassword: string
): Promise<{ ok: true; token: string } | { ok: false; reason: 'no_recovery_key' | 'invalid_key' }> {
  const store = await loadStore(true);
  const envRecovery = getEnvRecoveryKey();
  const storedRecoveryHash = store.adminAuth?.recoveryKeyHash;

  if (!envRecovery && !storedRecoveryHash) {
    return { ok: false, reason: 'no_recovery_key' };
  }

  const matchesStored = storedRecoveryHash
    ? verifyHashedSecret(recoveryKey, storedRecoveryHash)
    : false;
  const matchesEnv = envRecovery ? safeEqual(recoveryKey, envRecovery) : false;

  if (!matchesStored && !matchesEnv) {
    return { ok: false, reason: 'invalid_key' };
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  store.adminAuth = {
    ...(store.adminAuth || {}),
    passwordHash: hashSecret(newPassword),
    updatedAt: new Date().toISOString(),
  };
  store.tokens = [{ hash: hashToken(rawToken), expiresAt: Date.now() + TOKEN_TTL_MS }];
  await saveStore(store);
  return { ok: true, token: rawToken };
}

export async function updateAdminCredentials(options: {
  currentPassword?: string;
  newPassword?: string;
  newRecoveryKey?: string;
}): Promise<{ ok: true; hasRecoveryKey: boolean } | { ok: false; error: string }> {
  const store = await loadStore(true);

  if (options.newPassword) {
    const current = (options.currentPassword || '').trim();
    const validCurrent = store.adminAuth?.passwordHash
      ? verifyHashedSecret(current, store.adminAuth.passwordHash)
      : getEnvPasscode()
        ? safeEqual(current, getEnvPasscode())
        : false;
    if (!validCurrent) {
      return { ok: false, error: 'Current password is incorrect.' };
    }
  }

  const nextAuth: AdminAuthRecord = {
    ...(store.adminAuth || {}),
    updatedAt: new Date().toISOString(),
  };

  if (options.newPassword) {
    nextAuth.passwordHash = hashSecret(options.newPassword);
  }
  if (options.newRecoveryKey) {
    nextAuth.recoveryKeyHash = hashSecret(options.newRecoveryKey);
  }

  store.adminAuth = nextAuth;
  await saveStore(store);
  return {
    ok: true,
    hasRecoveryKey: Boolean(getEnvRecoveryKey() || store.adminAuth.recoveryKeyHash),
  };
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
