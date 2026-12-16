import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { normalizeClientId, normalizeIndianPhone } from './src/utils/authLogic.ts';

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
  allowedBlockIds: string[];
  exp: number;
}

interface StoredAdminCredential {
  salt: string;
  hash: string;
  updatedAt: string;
}

interface PendingOtpRecord {
  key: string;
  mode: 'login' | 'register';
  clientId?: string;
  name: string;
  phone: string;
  salt: string;
  otpHash: string;
  previewOtp?: string;
  deliveryMode: 'sms' | 'preview';
  expiresAtMs: number;
  createdAtMs: number;
  attemptsRemaining: number;
}

const otpRequestsByPhone = new Map<string, number[]>();
const pendingOtps = new Map<string, PendingOtpRecord>();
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

export function createSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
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

function cleanSecret(val: string | undefined): string {
  if (!val) return '';
  return val
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/^Bearer\s+/i, '')
    .trim();
}

function isPlaceholderSecret(val: string | undefined): boolean {
  const trimmed = cleanSecret(val);
  if (!trimmed || trimmed.length < 10) return true;
  return /^(MY_|YOUR_|PLACEHOLDER|DUMMY|TEST_KEY)/i.test(trimmed);
}

async function sendSmsOtpViaFast2Sms(
  phone: string,
  otp: string,
): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = cleanSecret(process.env.FAST2SMS_API_KEY);
  if (!apiKey || isPlaceholderSecret(apiKey)) {
    return { sent: false, reason: 'FAST2SMS_API_KEY not configured' };
  }

  const attemptSend = async (body: Record<string, string>) => {
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      return { ok: true as const, status: res.status, detail: '' };
    }
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as { message?: string; status_code?: number };
      if (errJson?.message) {
        detail = `${errJson.message} (${errJson.status_code ?? res.status})`;
      }
    } catch {
      // Ignore non-JSON body
    }
    return { ok: false as const, status: res.status, detail };
  };

  try {
    const primary = await attemptSend({
      route: 'otp',
      variables_values: otp,
      numbers: phone,
    });
    if (primary.ok) return { sent: true };

    // If Fast2SMS rejects legacy 'otp' route (400/404), try Quick SMS route ('q') as fallback
    if (primary.status === 400 || primary.status === 404) {
      const quick = await attemptSend({
        route: 'q',
        message: `Your BRAHMASTRA verification OTP is ${otp}. Valid for 5 minutes.`,
        numbers: phone,
      });
      if (quick.ok) return { sent: true };
      console.error(`Fast2SMS rejected (${quick.status}):`, quick.detail);
      return { sent: false, reason: quick.detail };
    }

    console.error(`Fast2SMS rejected (${primary.status}):`, primary.detail);
    return { sent: false, reason: primary.detail };
  } catch (err) {
    console.error('Fast2SMS request failed:', err instanceof Error ? err.message : 'unknown error');
    return { sent: false, reason: 'SMS gateway timeout or network error' };
  }
}

export function hasSmsGatewayConfigured(): boolean {
  return !isPlaceholderSecret(process.env.FAST2SMS_API_KEY);
}

export async function issueClientOtp(params: {
  mode: 'login' | 'register';
  clientId?: string;
  phone: string;
  name?: string;
  clients: StoredClientAccount[];
}): Promise<{
  ok: boolean;
  error?: string;
  deliveryMode?: 'sms' | 'preview';
  expiresInSeconds?: number;
  previewOtp?: string;
  clientIdHint?: string;
  smsFallbackReason?: string;
}> {
  const normalizedPhone = normalizeIndianPhone(params.phone);
  if (!normalizedPhone) {
    return {
      ok: false,
      error: 'Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).',
    };
  }

  const now = Date.now();
  const windowHits = (otpRequestsByPhone.get(normalizedPhone) ?? []).filter((t) => now - t < 15 * 60 * 1000);
  if (windowHits.length >= 10) {
    return { ok: false, error: 'Too many OTP requests for this number. Try again in 15 minutes.' };
  }
  const lastHit = windowHits[windowHits.length - 1];
  if (lastHit && now - lastHit < 3 * 1000) {
    return { ok: false, error: 'Please wait a moment before requesting another OTP.' };
  }

  let resolvedClientId: string | undefined;
  let resolvedName = (params.name ?? '').trim().slice(0, 60);

  if (params.mode === 'login') {
    const rawCid = (params.clientId ?? '').trim();
    const cid = rawCid ? normalizeClientId(rawCid) : '';
    if (rawCid && cid.length < 3) {
      return { ok: false, error: 'Enter a valid Client ID (e.g. BRH-1001) or leave Client ID blank.' };
    }

    if (cid) {
      const byCid = params.clients.find((c) => c.clientId === cid);
      if (!byCid) {
        return {
          ok: false,
          error: 'Client ID not found. Leave Client ID blank to login with Mobile Number.',
        };
      }
      if (byCid.phone !== normalizedPhone) {
        return {
          ok: false,
          error: 'This mobile number does not match that Client ID.',
        };
      }
      if (!byCid.active) {
        return { ok: false, error: 'This client account is currently inactive. Contact Admin.' };
      }
      resolvedClientId = byCid.clientId;
      resolvedName = byCid.name;
    } else {
      const existingByPhone = params.clients.find((c) => c.phone === normalizedPhone);
      if (existingByPhone) {
        if (!existingByPhone.active) {
          return { ok: false, error: 'This mobile number is currently inactive. Contact Admin.' };
        }
        resolvedClientId = existingByPhone.clientId;
        resolvedName = existingByPhone.name;
      } else {
        // Auto-onboard new verified Indian mobile numbers without requiring pre-created Client ID
        resolvedClientId = undefined;
        resolvedName = resolvedName.length >= 2 ? resolvedName : 'Brahmastra Client';
      }
    }
  } else {
    const existingByPhone = params.clients.find((c) => c.phone === normalizedPhone);
    if (existingByPhone) {
      if (!existingByPhone.active) {
        return { ok: false, error: 'This mobile number is currently inactive. Contact Admin.' };
      }
      resolvedClientId = existingByPhone.clientId;
      resolvedName = existingByPhone.name;
    } else if (resolvedName.length === 1) {
      return { ok: false, error: 'Enter your full name (at least 2 characters) or leave it blank.' };
    } else if (resolvedName.length === 0) {
      resolvedName = 'Brahmastra Client';
    }
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(12).toString('hex');
  const otpHash = crypto.scryptSync(otp, salt, 32).toString('hex');

  const smsConfigured = hasSmsGatewayConfigured();
  let deliveryMode: 'sms' | 'preview' = 'preview';
  let smsFallbackReason: string | undefined;
  if (smsConfigured) {
    const smsResult = await sendSmsOtpViaFast2Sms(normalizedPhone, otp);
    if (smsResult.sent) {
      deliveryMode = 'sms';
    } else {
      deliveryMode = 'preview';
      smsFallbackReason = smsResult.reason;
    }
  }

  const expiresAtMs = now + 5 * 60 * 1000;
  const key = `${params.mode}:${normalizedPhone}`;
  pendingOtps.set(key, {
    key,
    mode: params.mode,
    clientId: resolvedClientId,
    name: resolvedName || 'Brahmastra Client',
    phone: normalizedPhone,
    salt,
    otpHash,
    previewOtp: deliveryMode === 'preview' ? otp : undefined,
    deliveryMode,
    expiresAtMs,
    createdAtMs: now,
    attemptsRemaining: 5,
  });

  otpRequestsByPhone.set(normalizedPhone, [...windowHits, now]);

  return {
    ok: true,
    deliveryMode,
    expiresInSeconds: 300,
    previewOtp: deliveryMode === 'preview' ? otp : undefined,
    clientIdHint: resolvedClientId,
    smsFallbackReason,
  };
}

export function verifyClientOtp(params: {
  mode: 'login' | 'register';
  clientId?: string;
  phone: string;
  otp: string;
  clients: StoredClientAccount[];
}): {
  ok: boolean;
  error?: string;
  client?: StoredClientAccount;
  updatedClients?: StoredClientAccount[];
  isNewClient?: boolean;
} {
  const normalizedPhone = normalizeIndianPhone(params.phone);
  if (!normalizedPhone) {
    return {
      ok: false,
      error: 'Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).',
    };
  }

  const otpClean = params.otp.replace(/\D/g, '');
  if (otpClean.length !== 6) {
    return { ok: false, error: 'Enter the 6-digit OTP.' };
  }

  const key = `${params.mode}:${normalizedPhone}`;
  const record = pendingOtps.get(key);
  if (!record || record.expiresAtMs < Date.now()) {
    pendingOtps.delete(key);
    return { ok: false, error: 'OTP expired or not requested. Please request a new OTP.' };
  }

  if (params.mode === 'login') {
    const cid = normalizeClientId(params.clientId ?? '');
    if (cid && record.clientId !== cid) {
      return { ok: false, error: 'Client ID does not match the OTP request.' };
    }
  }

  if (record.attemptsRemaining <= 0) {
    pendingOtps.delete(key);
    return { ok: false, error: 'Too many invalid OTP attempts. Request a new OTP.' };
  }

  const derived = crypto.scryptSync(otpClean, record.salt, 32);
  const expected = Buffer.from(record.otpHash, 'hex');
  if (derived.length !== expected.length || !crypto.timingSafeEqual(derived, expected)) {
    record.attemptsRemaining -= 1;
    pendingOtps.set(key, record);
    return {
      ok: false,
      error: `Invalid OTP (${record.attemptsRemaining} attempts remaining).`,
    };
  }

  pendingOtps.delete(key);
  const nowIso = new Date().toISOString();

  if (record.clientId) {
    const idx = params.clients.findIndex(
      (c) => c.clientId === record.clientId && c.phone === normalizedPhone,
    );
    if (idx === -1 || !params.clients[idx].active) {
      return { ok: false, error: 'Client account not found or inactive.' };
    }
    const updatedClient: StoredClientAccount = {
      ...params.clients[idx],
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

  // Register brand-new client after successful OTP verification
  const newClient: StoredClientAccount = {
    id: crypto.randomUUID(),
    clientId: generateNextClientId(params.clients),
    name: record.name,
    phone: normalizedPhone,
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

export function getActivePreviewOtps(): Array<{
  clientId: string;
  phone: string;
  name: string;
  otp: string;
  expiresAt: string;
  deliveryMode: 'sms' | 'preview';
}> {
  const now = Date.now();
  const list: Array<{
    clientId: string;
    phone: string;
    name: string;
    otp: string;
    expiresAt: string;
    deliveryMode: 'sms' | 'preview';
  }> = [];

  for (const [k, rec] of pendingOtps.entries()) {
    if (rec.expiresAtMs < now) {
      pendingOtps.delete(k);
      continue;
    }
    if (rec.deliveryMode === 'preview' && rec.previewOtp) {
      list.push({
        clientId: rec.clientId ?? 'NEW CLIENT',
        phone: rec.phone,
        name: rec.name,
        otp: rec.previewOtp,
        expiresAt: new Date(rec.expiresAtMs).toISOString(),
        deliveryMode: rec.deliveryMode,
      });
    }
  }
  return list;
}
