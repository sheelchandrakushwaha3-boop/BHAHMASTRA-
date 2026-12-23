import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  deriveNameFromEmail,
  normalizeClientId,
  normalizeEmail,
  normalizeIndianPhone,
} from './src/utils/authLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const CLIENTS_FILE = path.join(DATA_DIR, 'clients.json');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');

const EPHEMERAL_SESSION_KEY = crypto.randomBytes(32);

function getSessionSecret(): Buffer {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return EPHEMERAL_SESSION_KEY;
}

export interface StoredClientAccount {
  id: string;
  clientId: string;
  name: string;
  phone: string;
  email?: string;
  active: boolean;
  allowedBlockIds: string[];
  createdAt: string;
  lastLoginAt?: string;
}

export interface SessionPayload {
  role: 'client' | 'admin';
  clientId?: string;
  name: string;
  phone?: string;
  email?: string;
  allowedBlockIds: string[];
  exp: number;
}

interface StoredAdminCredential {
  salt: string;
  hash: string;
  updatedAt: string;
}

const adminLoginFailures = new Map<string, number[]>();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadClientsStore(): StoredClientAccount[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(CLIENTS_FILE)) {
      fs.writeFileSync(CLIENTS_FILE, '[]', 'utf-8');
      return [];
    }
    const raw = fs.readFileSync(CLIENTS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as StoredClientAccount[];
    }
  } catch (err) {
    console.error('Failed to read clients store:', err);
  }
  return [];
}

export function saveClientsStore(clients: StoredClientAccount[]): void {
  try {
    ensureDataDir();
    fs.writeFileSync(CLIENTS_FILE, JSON.stringify(clients, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to write clients store:', err);
  }
}

export function generateNextClientId(existing: StoredClientAccount[]): string {
  let maxNum = 1000;
  for (const c of existing) {
    const match = /^BRH-(\d+)$/.exec(c.clientId);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  let candidate = `BRH-${maxNum + 1}`;
  while (existing.some((c) => c.clientId === candidate)) {
    maxNum += 1;
    candidate = `BRH-${maxNum + 1}`;
  }
  return candidate;
}

function loadAdminCredential(): StoredAdminCredential | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminCredential>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return parsed as StoredAdminCredential;
    }
  } catch {
    // Ignore corrupt file
  }
  return null;
}

export function getAdminAuthStatus(): { configured: boolean; usingEnv: boolean } {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) {
    return { configured: true, usingEnv: true };
  }
  const stored = loadAdminCredential();
  return { configured: Boolean(stored), usingEnv: false };
}

export function setupInitialAdminPasscode(password: string): { ok: boolean; error?: string } {
  const status = getAdminAuthStatus();
  if (status.configured) {
    return { ok: false, error: 'Admin password is already configured.' };
  }
  const trimmed = password.trim();
  if (trimmed.length < 6 || trimmed.length > 64) {
    return { ok: false, error: 'Admin password must be 6–64 characters.' };
  }
  try {
    ensureDataDir();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(trimmed, salt, 64).toString('hex');
    const payload: StoredAdminCredential = {
      salt,
      hash,
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(payload, null, 2), 'utf-8');
    return { ok: true };
  } catch {
    return { ok: false, error: 'Failed to save admin password.' };
  }
}

export function verifyAdminPasscode(password: string, rateKey: string): { ok: boolean; error?: string } {
  const now = Date.now();
  const recentFailures = (adminLoginFailures.get(rateKey) ?? []).filter((t) => now - t < 15 * 60 * 1000);
  if (recentFailures.length >= 10) {
    return { ok: false, error: 'Too many login attempts. Please wait 15 minutes.' };
  }

  const trimmed = password.trim();
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) {
    const a = crypto.createHash('sha256').update(trimmed).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    if (crypto.timingSafeEqual(a, b)) {
      adminLoginFailures.delete(rateKey);
      return { ok: true };
    }
    adminLoginFailures.set(rateKey, [...recentFailures, now]);
    return { ok: false, error: 'Incorrect Admin password.' };
  }

  const stored = loadAdminCredential();
  if (!stored) {
    return { ok: false, error: 'Admin password is not configured yet.' };
  }

  const derived = crypto.scryptSync(trimmed, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length === expected.length && crypto.timingSafeEqual(derived, expected)) {
    adminLoginFailures.delete(rateKey);
    return { ok: true };
  }
  adminLoginFailures.set(rateKey, [...recentFailures, now]);
  return { ok: false, error: 'Incorrect Admin password.' };
}

export const SESSION_COOKIE_NAME = 'brahmastra_session';
export const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60;

export function createSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_MAX_AGE_SEC * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined,
  clients: StoredClientAccount[],
): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (parsed.role === 'admin') {
      return parsed;
    }
    if (parsed.role === 'client' && parsed.clientId) {
      const client = clients.find((c) => c.clientId === parsed.clientId);
      if (!client || !client.active) {
        return null;
      }
      return {
        ...parsed,
        name: client.name,
        phone: client.phone,
        email: client.email,
        allowedBlockIds: client.allowedBlockIds,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function extractBearerToken(authHeader: string | undefined): string | undefined {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice(7).trim() || undefined;
}

export function extractCookieToken(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  const segments = cookieHeader.split(';');
  for (const seg of segments) {
    const eqIdx = seg.indexOf('=');
    if (eqIdx === -1) continue;
    const key = seg.slice(0, eqIdx).trim();
    if (key === SESSION_COOKIE_NAME) {
      const value = seg.slice(eqIdx + 1).trim();
      if (!value) return undefined;
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return undefined;
}

export function buildSessionSetCookie(
  token: string,
  options: { isSecure: boolean; clear?: boolean },
): string {
  const maxAge = options.clear ? 0 : SESSION_MAX_AGE_SEC;
  const value = options.clear ? '' : encodeURIComponent(token);
  const parts = [
    `${SESSION_COOKIE_NAME}=${value}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
  ];
  if (options.isSecure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  }
  return parts.join('; ');
}

export function authenticateClientDirect(params: {
  name?: string;
  phone: string;
  email?: string;
  clientId?: string;
  clients: StoredClientAccount[];
}): {
  ok: boolean;
  status?: number;
  error?: string;
  client?: StoredClientAccount;
  updatedClients?: StoredClientAccount[];
  isNewClient?: boolean;
} {
  const normalizedPhone = normalizeIndianPhone(params.phone);
  if (!normalizedPhone) {
    return {
      ok: false,
      status: 400,
      error: 'Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).',
    };
  }

  const normalizedEmail = normalizeEmail(params.email ?? '');
  if (!normalizedEmail) {
    return {
      ok: false,
      status: 400,
      error: 'Enter a valid Email ID (e.g. name@gmail.com).',
    };
  }

  const trimmedName = (params.name ?? '').trim().slice(0, 60);
  const resolvedName =
    trimmedName.length >= 2 ? trimmedName : deriveNameFromEmail(normalizedEmail);

  const rawCid = (params.clientId ?? '').trim();
  const cid = rawCid ? normalizeClientId(rawCid) : '';
  const nowIso = new Date().toISOString();

  if (cid) {
    const idx = params.clients.findIndex((c) => c.clientId === cid);
    if (idx === -1) {
      return {
        ok: false,
        status: 400,
        error: 'Client ID not found. Leave Client ID blank to login with Mobile Number & Email ID.',
      };
    }
    const existing = params.clients[idx];
    if (existing.phone !== normalizedPhone) {
      return {
        ok: false,
        status: 400,
        error: 'This mobile number does not match that Client ID.',
      };
    }
    if (!existing.active) {
      return {
        ok: false,
        status: 403,
        error: 'This client account is currently blocked. Contact Admin.',
      };
    }
    const updatedClient: StoredClientAccount = {
      ...existing,
      email: normalizedEmail,
      name:
        trimmedName.length >= 2
          ? trimmedName
          : existing.name !== 'Brahmastra Client'
            ? existing.name
            : resolvedName,
      lastLoginAt: nowIso,
    };
    const nextList = [...params.clients];
    nextList[idx] = updatedClient;
    return {
      ok: true,
      client: updatedClient,
      updatedClients: nextList,
      isNewClient: false,
    };
  }

  const existingIdx = params.clients.findIndex((c) => c.phone === normalizedPhone);
  if (existingIdx !== -1) {
    const existing = params.clients[existingIdx];
    if (!existing.active) {
      return {
        ok: false,
        status: 403,
        error: 'This mobile number is currently blocked. Contact Admin.',
      };
    }
    const updatedClient: StoredClientAccount = {
      ...existing,
      email: normalizedEmail,
      name:
        trimmedName.length >= 2
          ? trimmedName
          : existing.name !== 'Brahmastra Client'
            ? existing.name
            : resolvedName,
      lastLoginAt: nowIso,
    };
    const nextList = [...params.clients];
    nextList[existingIdx] = updatedClient;
    return {
      ok: true,
      client: updatedClient,
      updatedClients: nextList,
      isNewClient: false,
    };
  }

  const newClient: StoredClientAccount = {
    id: crypto.randomUUID(),
    clientId: generateNextClientId(params.clients),
    name: resolvedName,
    phone: normalizedPhone,
    email: normalizedEmail,
    active: true,
    allowedBlockIds: ['all'],
    createdAt: nowIso,
    lastLoginAt: nowIso,
  };

  return {
    ok: true,
    client: newClient,
    updatedClients: [newClient, ...params.clients],
    isNewClient: true,
  };
}
