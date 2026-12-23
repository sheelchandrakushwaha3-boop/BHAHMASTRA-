import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  maskMobileNumber,
  normalizeClientId,
  normalizeIndianPhone,
} from './src/utils/authLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const CLIENTS_FILE = path.join(DATA_DIR, 'clients.json');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');

const EPHEMERAL_SESSION_KEY = crypto.randomBytes(32);
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;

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

export interface PendingOtpView {
  phone: string;
  maskedPhone: string;
  clientName: string;
  clientId?: string;
  otp: string;
  delivery: 'sms' | 'whatsapp_admin';
  deliveryNote?: string;
  createdAt: string;
  expiresAt: string;
}

interface StoredOtpChallenge {
  phone: string;
  requestedName: string;
  requestedClientId?: string;
  salt: string;
  otpHash: string;
  // Held strictly in server memory (TTL <= 5 min) only for Admin Desk WhatsApp delivery; never sent to unauthenticated callers
  adminRelayOtp: string;
  delivery: 'sms' | 'whatsapp_admin';
  deliveryNote?: string;
  attempts: number;
  createdAtMs: number;
  expiresAtMs: number;
}

interface StoredAdminCredential {
  salt: string;
  hash: string;
  updatedAt: string;
}

const adminLoginFailures = new Map<string, number[]>();
const otpChallenges = new Map<string, StoredOtpChallenge>();

function hashOtp(phone: string, otp: string, salt: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${phone}:${salt}:${otp}`)
    .digest('hex');
}

function purgeExpiredOtps(nowMs: number = Date.now()): void {
  for (const [phone, challenge] of otpChallenges.entries()) {
    if (challenge.expiresAtMs <= nowMs) {
      otpChallenges.delete(phone);
    }
  }
}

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

export function isSmsGatewayConfigured(): boolean {
  const key = process.env.FAST2SMS_API_KEY?.trim();
  return Boolean(key && key.length >= 10 && key !== 'MY_FAST2SMS_API_KEY');
}

async function sendOtpViaFast2Sms(
  phone: string,
  otp: string,
): Promise<{ sent: boolean; note?: string }> {
  const apiKey = process.env.FAST2SMS_API_KEY?.trim();
  if (!apiKey || apiKey.length < 10 || apiKey === 'MY_FAST2SMS_API_KEY') {
    return {
      sent: false,
      note: 'Automatic SMS not configured yet — send OTP via WhatsApp from Admin Desk.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'otp',
        variables_values: otp,
        numbers: phone,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        sent: false,
        note: `SMS gateway returned HTTP ${res.status} — send OTP via WhatsApp from Admin Desk.`,
      };
    }
    const data = (await res.json().catch(() => null)) as { return?: boolean; message?: string[] | string } | null;
    if (data?.return === true) {
      return { sent: true };
    }
    const msg = Array.isArray(data?.message)
      ? data.message[0]
      : typeof data?.message === 'string'
        ? data.message
        : 'SMS delivery declined';
    return {
      sent: false,
      note: `${msg} — send OTP via WhatsApp from Admin Desk.`,
    };
  } catch {
    return {
      sent: false,
      note: 'SMS gateway unreachable — send OTP via WhatsApp from Admin Desk.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

function toPendingOtpView(challenge: StoredOtpChallenge, clients: StoredClientAccount[]): PendingOtpView {
  const matched = clients.find((c) => c.phone === challenge.phone);
  return {
    phone: challenge.phone,
    maskedPhone: maskMobileNumber(challenge.phone),
    clientName: matched?.name || challenge.requestedName || 'New Client',
    clientId: matched?.clientId || challenge.requestedClientId,
    otp: challenge.adminRelayOtp,
    delivery: challenge.delivery,
    deliveryNote: challenge.deliveryNote,
    createdAt: new Date(challenge.createdAtMs).toISOString(),
    expiresAt: new Date(challenge.expiresAtMs).toISOString(),
  };
}

export function listPendingOtpRequests(clients: StoredClientAccount[]): PendingOtpView[] {
  purgeExpiredOtps();
  return [...otpChallenges.values()]
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .map((challenge) => toPendingOtpView(challenge, clients));
}

export function clearOtpStoreForTests(): void {
  otpChallenges.clear();
}

export async function requestClientOtp(params: {
  phone: string;
  name?: string;
  clientId?: string;
  clients: StoredClientAccount[];
  skipSmsForTest?: boolean;
  fixedOtpForTest?: string;
}): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  maskedPhone?: string;
  delivery?: 'sms' | 'whatsapp_admin';
  deliveryNote?: string;
  expiresInSec?: number;
  cooldownSec?: number;
  adminPendingOtp?: PendingOtpView;
}> {
  purgeExpiredOtps();

  const normalizedPhone = normalizeIndianPhone(params.phone);
  if (!normalizedPhone) {
    return {
      ok: false,
      status: 400,
      error: 'Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).',
    };
  }

  const rawCid = (params.clientId ?? '').trim();
  const cid = rawCid ? normalizeClientId(rawCid) : '';

  if (cid) {
    const existingByCid = params.clients.find((c) => c.clientId === cid);
    if (!existingByCid) {
      return {
        ok: false,
        status: 400,
        error: 'Client ID not found. Leave Client ID blank to login with Mobile Number.',
      };
    }
    if (existingByCid.phone !== normalizedPhone) {
      return {
        ok: false,
        status: 400,
        error: 'This mobile number does not match that Client ID.',
      };
    }
    if (!existingByCid.active) {
      return {
        ok: false,
        status: 403,
        error: 'This client account is currently blocked. Contact Admin.',
      };
    }
  } else {
    const existingByPhone = params.clients.find((c) => c.phone === normalizedPhone);
    if (existingByPhone && !existingByPhone.active) {
      return {
        ok: false,
        status: 403,
        error: 'This mobile number is currently blocked. Contact Admin.',
      };
    }
  }

  const nowMs = Date.now();
  const existingChallenge = otpChallenges.get(normalizedPhone);
  if (existingChallenge && nowMs - existingChallenge.createdAtMs < OTP_RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (nowMs - existingChallenge.createdAtMs)) / 1000);
    return {
      ok: false,
      status: 429,
      error: `Please wait ${waitSec}s before requesting another OTP.`,
    };
  }

  const otp =
    params.fixedOtpForTest && /^\d{6}$/.test(params.fixedOtpForTest)
      ? params.fixedOtpForTest
      : String(crypto.randomInt(100000, 1000000));

  const smsResult = params.skipSmsForTest
    ? { sent: false, note: 'Admin Desk WhatsApp OTP ready.' }
    : await sendOtpViaFast2Sms(normalizedPhone, otp);

  const delivery: 'sms' | 'whatsapp_admin' = smsResult.sent ? 'sms' : 'whatsapp_admin';
  const trimmedName = (params.name ?? '').trim().slice(0, 60);
  const salt = crypto.randomBytes(16).toString('hex');
  const challenge: StoredOtpChallenge = {
    phone: normalizedPhone,
    requestedName: trimmedName,
    requestedClientId: cid || undefined,
    salt,
    otpHash: hashOtp(normalizedPhone, otp, salt),
    adminRelayOtp: otp,
    delivery,
    deliveryNote: smsResult.note,
    attempts: 0,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + OTP_TTL_MS,
  };

  otpChallenges.set(normalizedPhone, challenge);

  return {
    ok: true,
    maskedPhone: maskMobileNumber(normalizedPhone),
    delivery,
    deliveryNote: smsResult.note,
    expiresInSec: Math.round(OTP_TTL_MS / 1000),
    cooldownSec: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
    adminPendingOtp: toPendingOtpView(challenge, params.clients),
  };
}

export function verifyClientOtpAndLogin(params: {
  phone: string;
  otp: string;
  name?: string;
  clientId?: string;
  clients: StoredClientAccount[];
}): {
  ok: boolean;
  status?: number;
  error?: string;
  client?: StoredClientAccount;
  updatedClients?: StoredClientAccount[];
  isNewClient?: boolean;
  verifiedPhone?: string;
} {
  purgeExpiredOtps();

  const normalizedPhone = normalizeIndianPhone(params.phone);
  if (!normalizedPhone) {
    return {
      ok: false,
      status: 400,
      error: 'Enter a valid 10-digit Indian mobile number.',
    };
  }

  const cleanedOtp = params.otp.replace(/\D/g, '');
  if (!/^\d{6}$/.test(cleanedOtp)) {
    return {
      ok: false,
      status: 400,
      error: 'Enter the 6-digit OTP code.',
    };
  }

  const challenge = otpChallenges.get(normalizedPhone);
  if (!challenge) {
    return {
      ok: false,
      status: 400,
      error: 'No active OTP found or OTP expired. Tap "Send OTP" to request a new code.',
    };
  }

  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    otpChallenges.delete(normalizedPhone);
    return {
      ok: false,
      status: 429,
      error: 'Too many wrong OTP attempts. Request a fresh OTP.',
    };
  }

  const expectedHashBuf = Buffer.from(challenge.otpHash, 'hex');
  const providedHashBuf = Buffer.from(hashOtp(normalizedPhone, cleanedOtp, challenge.salt), 'hex');
  const matched =
    expectedHashBuf.length === providedHashBuf.length &&
    crypto.timingSafeEqual(expectedHashBuf, providedHashBuf);

  if (!matched) {
    challenge.attempts += 1;
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - challenge.attempts);
    if (remaining === 0) {
      otpChallenges.delete(normalizedPhone);
      return {
        ok: false,
        status: 401,
        error: 'Wrong OTP entered too many times. Please request a new OTP.',
      };
    }
    return {
      ok: false,
      status: 401,
      error: `Incorrect OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} left.`,
    };
  }

  // Consume OTP immediately after successful verification
  otpChallenges.delete(normalizedPhone);

  const nowIso = new Date().toISOString();
  const preferredName = (params.name ?? '').trim().slice(0, 60) || challenge.requestedName;
  const rawCid = (params.clientId ?? '').trim() || challenge.requestedClientId || '';
  const cid = rawCid ? normalizeClientId(rawCid) : '';

  if (cid) {
    const idx = params.clients.findIndex((c) => c.clientId === cid);
    if (idx === -1) {
      return {
        ok: false,
        status: 400,
        error: 'Client ID not found.',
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
      name:
        preferredName.length >= 2 && existing.name === 'Brahmastra Client'
          ? preferredName
          : existing.name,
      lastLoginAt: nowIso,
    };
    const nextList = [...params.clients];
    nextList[idx] = updatedClient;
    return {
      ok: true,
      client: updatedClient,
      updatedClients: nextList,
      isNewClient: false,
      verifiedPhone: normalizedPhone,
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
      name:
        preferredName.length >= 2 && existing.name === 'Brahmastra Client'
          ? preferredName
          : existing.name,
      lastLoginAt: nowIso,
    };
    const nextList = [...params.clients];
    nextList[existingIdx] = updatedClient;
    return {
      ok: true,
      client: updatedClient,
      updatedClients: nextList,
      isNewClient: false,
      verifiedPhone: normalizedPhone,
    };
  }

  const resolvedName =
    preferredName.length >= 2 ? preferredName : `Client ${normalizedPhone.slice(-4)}`;

  const newClient: StoredClientAccount = {
    id: crypto.randomUUID(),
    clientId: generateNextClientId(params.clients),
    name: resolvedName,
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
    verifiedPhone: normalizedPhone,
  };
}
