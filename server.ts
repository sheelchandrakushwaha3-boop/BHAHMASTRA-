import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { getCachedMarketSnapshot, getLiveMarketSnapshot } from './serverMarketFeed.ts';
import {
  authenticateClientDirect,
  buildSessionSetCookie,
  createSessionToken,
  extractBearerToken,
  extractCookieToken,
  generateNextClientId,
  getAdminAuthStatus,
  loadClientsStore,
  saveClientsStore,
  setupInitialAdminPasscode,
  verifyAdminPasscode,
  verifySessionToken,
  type SessionPayload,
  type StoredClientAccount,
} from './serverAuth.ts';
import { normalizeClientId, normalizeEmail, normalizeIndianPhone } from './src/utils/authLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, '.data');
const CALLS_FILE = path.join(DATA_DIR, 'trade-calls.json');
const BLOCKS_FILE = path.join(DATA_DIR, 'call-blocks.json');

type TradeCallKind = 'call' | 'info';
type TradeCallAction = 'BUY' | 'SELL';
type TradeCallSegment = 'Intraday' | 'F&O' | 'Cash' | 'Positional';
type TradeCallStatus = 'Active' | 'Target Hit' | 'SL Hit' | 'Closed' | 'Info';

interface ServerCallBlock {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

interface ServerTradeCall {
  id: string;
  blockId?: string;
  blockName?: string;
  broadcastToAll?: boolean;
  targetClientCount?: number;
  deliveredClientIds?: string[];
  kind?: TradeCallKind;
  symbol: string;
  segment: TradeCallSegment;
  action: TradeCallAction;
  entryPrice: number;
  targetPrice: number;
  stopLoss: number;
  status: TradeCallStatus;
  exitPrice?: number;
  message: string;
  advisorName: string;
  createdAt: string;
  updatedAt: string;
}

interface ClientPresenceSnapshot {
  onlineClientIds: string[];
  onlineCount: number;
  totalActiveClients: number;
}

const DEFAULT_BLOCKS: ServerCallBlock[] = [
  {
    id: 'client-inbox',
    name: 'Client Calls & Info Inbox',
    description: 'Live admin messages, market updates & direct calls',
    createdAt: '2026-12-13T03:55:00.000Z',
  },
  {
    id: 'nifty-fno',
    name: 'NIFTY & BankNifty F&O',
    description: 'Index options & intraday breakout calls',
    createdAt: '2026-12-13T04:00:00.000Z',
  },
  {
    id: 'intraday-cash',
    name: 'Intraday Equity Block',
    description: 'High-momentum NSE cash setups',
    createdAt: '2026-12-13T04:05:00.000Z',
  },
  {
    id: 'swing-positional',
    name: 'Swing & Positional Block',
    description: 'Multi-day delivery & sector leaders',
    createdAt: '2026-12-13T04:10:00.000Z',
  },
  {
    id: 'btst-expiry',
    name: 'BTST & Expiry Special',
    description: 'Overnight & weekly expiry setups',
    createdAt: '2026-12-13T04:15:00.000Z',
  },
];

const DEFAULT_SEED_CALLS: ServerTradeCall[] = [
  {
    id: 'seed-call-hal',
    blockId: 'swing-positional',
    blockName: 'Swing & Positional Block',
    symbol: 'HAL',
    segment: 'Positional',
    action: 'BUY',
    entryPrice: 4480.0,
    targetPrice: 4720.0,
    stopLoss: 4360.0,
    status: 'Active',
    message: 'Strong aerospace order book momentum; hold with trailing SL above ₹4,420.',
    advisorName: 'Brahmastra Desk',
    createdAt: '2026-12-15T04:30:00.000Z',
    updatedAt: '2026-12-15T04:30:00.000Z',
  },
  {
    id: 'seed-call-nifty',
    blockId: 'nifty-fno',
    blockName: 'NIFTY & BankNifty F&O',
    symbol: 'NIFTY 25950 CE',
    segment: 'F&O',
    action: 'BUY',
    entryPrice: 138.0,
    targetPrice: 182.0,
    stopLoss: 112.0,
    status: 'Target Hit',
    exitPrice: 182.0,
    message: 'Bank Nifty breakout supported upside; book full profits near target.',
    advisorName: 'Brahmastra Desk',
    createdAt: '2026-12-14T06:15:00.000Z',
    updatedAt: '2026-12-14T08:40:00.000Z',
  },
  {
    id: 'seed-call-tatamotors',
    blockId: 'intraday-cash',
    blockName: 'Intraday Equity Block',
    symbol: 'TATAMOTORS',
    segment: 'Intraday',
    action: 'SELL',
    entryPrice: 828.0,
    targetPrice: 806.0,
    stopLoss: 839.0,
    status: 'Target Hit',
    exitPrice: 808.0,
    message: 'Breakdown below VWAP with elevated selling volume.',
    advisorName: 'Brahmastra Desk',
    createdAt: '2026-12-13T04:50:00.000Z',
    updatedAt: '2026-12-13T07:10:00.000Z',
  },
];

function inferDefaultBlock(call: ServerTradeCall): { blockId: string; blockName: string } {
  if (call.blockId && call.blockName) {
    return { blockId: call.blockId, blockName: call.blockName };
  }
  if (call.segment === 'F&O') {
    return { blockId: 'nifty-fno', blockName: 'NIFTY & BankNifty F&O' };
  }
  if (call.segment === 'Positional') {
    return { blockId: 'swing-positional', blockName: 'Swing & Positional Block' };
  }
  return { blockId: 'intraday-cash', blockName: 'Intraday Equity Block' };
}

function ensureBlocksStore(): ServerCallBlock[] {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(BLOCKS_FILE)) {
      fs.writeFileSync(BLOCKS_FILE, JSON.stringify(DEFAULT_BLOCKS, null, 2), 'utf-8');
      return [...DEFAULT_BLOCKS];
    }
    const raw = fs.readFileSync(BLOCKS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const blocks = parsed as ServerCallBlock[];
      if (!blocks.some((b) => b.id === 'client-inbox')) {
        const merged = [DEFAULT_BLOCKS[0], ...blocks];
        fs.writeFileSync(BLOCKS_FILE, JSON.stringify(merged, null, 2), 'utf-8');
        return merged;
      }
      return blocks;
    }
  } catch (err) {
    console.error('Failed to read call blocks store:', err);
  }
  return [...DEFAULT_BLOCKS];
}

function writeBlocksStore(blocks: ServerCallBlock[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(BLOCKS_FILE, JSON.stringify(blocks, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to write call blocks store:', err);
  }
}

function ensureCallsStore(): ServerTradeCall[] {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(CALLS_FILE)) {
      fs.writeFileSync(CALLS_FILE, JSON.stringify(DEFAULT_SEED_CALLS, null, 2), 'utf-8');
      return [...DEFAULT_SEED_CALLS];
    }
    const raw = fs.readFileSync(CALLS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return (parsed as ServerTradeCall[]).map((c) => ({
        ...c,
        ...inferDefaultBlock(c),
        broadcastToAll: Boolean(c.broadcastToAll),
        deliveredClientIds: Array.isArray(c.deliveredClientIds)
          ? Array.from(new Set(c.deliveredClientIds.filter((id): id is string => typeof id === 'string')))
          : [],
        targetClientCount:
          typeof c.targetClientCount === 'number' && Number.isFinite(c.targetClientCount)
            ? Math.max(0, Math.floor(c.targetClientCount))
            : undefined,
      }));
    }
  } catch (err) {
    console.error('Failed to read trade calls store:', err);
  }
  return [...DEFAULT_SEED_CALLS];
}

function writeCallsStore(calls: ServerTradeCall[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(CALLS_FILE, JSON.stringify(calls, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to write trade calls store:', err);
  }
}

let callBlocksStore: ServerCallBlock[] = ensureBlocksStore();
let tradeCallsStore: ServerTradeCall[] = ensureCallsStore();
let clientsStore: StoredClientAccount[] = loadClientsStore();

const marketSseClients = new Set<Response>();
const authenticatedSseClients = new Map<Response, SessionPayload>();

function canSessionAccessBlock(
  session: SessionPayload,
  blockId?: string,
  broadcastToAll?: boolean,
): boolean {
  if (session.role === 'admin') return true;
  if (broadcastToAll) return true;
  if (session.allowedBlockIds.includes('all')) return true;
  return Boolean(blockId && session.allowedBlockIds.includes(blockId));
}

function getEligibleActiveClientCount(blockId?: string, broadcastToAll?: boolean): number {
  const activeClients = clientsStore.filter((c) => c.active);
  if (broadcastToAll) return activeClients.length;
  return activeClients.filter(
    (c) =>
      c.allowedBlockIds.includes('all') ||
      Boolean(blockId && c.allowedBlockIds.includes(blockId)),
  ).length;
}

function getClientPresenceSnapshot(): ClientPresenceSnapshot {
  const activeClients = clientsStore.filter((c) => c.active);
  const activeIds = new Set(activeClients.map((c) => c.clientId));
  const onlineSet = new Set<string>();
  for (const session of authenticatedSseClients.values()) {
    if (session.role === 'client' && session.clientId && activeIds.has(session.clientId)) {
      onlineSet.add(session.clientId);
    }
  }
  const onlineClientIds = Array.from(onlineSet).sort();
  return {
    onlineClientIds,
    onlineCount: onlineClientIds.length,
    totalActiveClients: activeClients.length,
  };
}

function stripDeliveryForClient(call: ServerTradeCall): ServerTradeCall {
  const { deliveredClientIds: _delivered, targetClientCount: _target, ...safe } = call;
  return {
    ...safe,
    advisorName: safe.advisorName === 'Brahmastra Admin' ? 'Brahmastra Desk' : safe.advisorName,
    blockName: safe.broadcastToAll ? 'Broadcast' : safe.blockName,
  };
}

function broadcastMarketSseEvent(eventName: string, payload: unknown): void {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of marketSseClients) {
    try {
      client.write(frame);
    } catch {
      marketSseClients.delete(client);
    }
  }
}

function broadcastSseEvent(
  eventName: string,
  payload: unknown,
  options?: { adminOnly?: boolean; blockId?: string; broadcastToAll?: boolean },
): void {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const [res, session] of authenticatedSseClients.entries()) {
    if (options?.adminOnly && session.role !== 'admin') continue;
    if (
      (options?.blockId || options?.broadcastToAll) &&
      !canSessionAccessBlock(session, options?.blockId, options?.broadcastToAll)
    ) {
      continue;
    }
    try {
      res.write(frame);
    } catch {
      authenticatedSseClients.delete(res);
    }
  }
}

function broadcastCallEvent(eventName: 'call:created' | 'call:updated', call: ServerTradeCall): void {
  const adminFrame = `event: ${eventName}\ndata: ${JSON.stringify(call)}\n\n`;
  const clientFrame = `event: ${eventName}\ndata: ${JSON.stringify(stripDeliveryForClient(call))}\n\n`;
  for (const [res, session] of authenticatedSseClients.entries()) {
    if (!canSessionAccessBlock(session, call.blockId, call.broadcastToAll)) continue;
    try {
      res.write(session.role === 'admin' ? adminFrame : clientFrame);
    } catch {
      authenticatedSseClients.delete(res);
    }
  }
}

function broadcastAdminPresence(): void {
  broadcastSseEvent('presence:clients', getClientPresenceSnapshot(), { adminOnly: true });
}

function isSecureRequest(req: Request): boolean {
  const protoHeader = req.get('x-forwarded-proto');
  if (protoHeader) {
    return protoHeader.split(',')[0].trim().toLowerCase() === 'https';
  }
  return Boolean(req.secure);
}

function isCookieMutationTrusted(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.get('x-requested-with')) return true;
  const origin = req.get('origin');
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = (req.get('x-forwarded-host') || req.get('host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function resolveRequestSession(req: Request): { session: SessionPayload | null; viaCookie: boolean } {
  const bearerToken = extractBearerToken(req.headers.authorization);
  if (bearerToken) {
    return { session: verifySessionToken(bearerToken, clientsStore), viaCookie: false };
  }
  const cookieToken = extractCookieToken(req.headers.cookie);
  if (cookieToken) {
    return { session: verifySessionToken(cookieToken, clientsStore), viaCookie: true };
  }
  return { session: null, viaCookie: false };
}

function requireAuth(req: Request, res: Response): SessionPayload | null {
  const { session, viaCookie } = resolveRequestSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return null;
  }
  if (viaCookie && !isCookieMutationTrusted(req)) {
    res.status(403).json({ error: 'Untrusted request origin.' });
    return null;
  }
  return session;
}

function requireAdmin(req: Request, res: Response): SessionPayload | null {
  const { session, viaCookie } = resolveRequestSession(req);
  if (!session) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return null;
  }
  if (viaCookie && !isCookieMutationTrusted(req)) {
    res.status(403).json({ error: 'Untrusted request origin.' });
    return null;
  }
  if (session.role !== 'admin') {
    res.status(403).json({ error: 'Admin permission required.' });
    return null;
  }
  return session;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: 'BRAHMASTRA' });
});

app.get('/api/app-info', (req, res) => {
  const rawHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  const rawAppUrl = process.env.APP_URL?.trim();

  const normalizedEnvUrl =
    rawAppUrl && rawAppUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(rawAppUrl)
      ? rawAppUrl.replace(/\/+$/, '').replace('://ais-dev-', '://ais-pre-')
      : null;

  const isLocalHost =
    !rawHost ||
    rawHost.startsWith('localhost') ||
    rawHost.startsWith('127.0.0.1') ||
    rawHost.startsWith('0.0.0.0');

  const requestOrigin = !isLocalHost
    ? `${proto}://${rawHost}`.replace(/\/+$/, '').replace('://ais-dev-', '://ais-pre-')
    : null;

  const appUrl =
    requestOrigin && !requestOrigin.includes('ais-pre-')
      ? requestOrigin
      : normalizedEnvUrl || requestOrigin;

  const isDevPreview =
    rawHost.includes('ais-dev-') || Boolean(rawAppUrl?.includes('ais-dev-'));

  res.json({ appUrl, isDevPreview });
});

app.get('/api/market/live', async (_req, res) => {
  try {
    const snapshot = await getLiveMarketSnapshot(false);
    res.json({ snapshot });
  } catch {
    res.json({ snapshot: getCachedMarketSnapshot() });
  }
});

app.post('/api/market/refresh', async (_req, res) => {
  try {
    const snapshot = await getLiveMarketSnapshot(true);
    broadcastMarketSseEvent('market:snapshot', snapshot);
    res.json({ snapshot });
  } catch {
    res.status(502).json({ error: 'Unable to refresh live NSE market feed right now.' });
  }
});

// Public live NSE/BSE & FII/DII stream (no private call/client data)
app.get('/api/market/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const cached = getCachedMarketSnapshot();
  if (cached.isLive) {
    res.write(`event: market:snapshot\ndata: ${JSON.stringify(cached)}\n\n`);
  }
  marketSseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
      marketSseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    marketSseClients.delete(res);
  });
});

// Auth Routes
app.get('/api/auth/session', (req, res) => {
  const { session } = resolveRequestSession(req);
  if (!session) {
    res.json({ session: null });
    return;
  }
  res.json({
    session: {
      role: session.role,
      clientId: session.clientId,
      name: session.name,
      phone: session.phone,
      email: session.email,
      allowedBlockIds: session.allowedBlockIds,
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  res.setHeader(
    'Set-Cookie',
    buildSessionSetCookie('', { isSecure: isSecureRequest(req), clear: true }),
  );
  res.json({ ok: true });
});

app.get('/api/auth/admin/status', (_req, res) => {
  res.json(getAdminAuthStatus());
});

app.post('/api/auth/admin/setup', (req, res) => {
  const { password } = req.body as { password?: string };
  if (typeof password !== 'string') {
    res.status(400).json({ error: 'Password is required.' });
    return;
  }
  const setup = setupInitialAdminPasscode(password);
  if (!setup.ok) {
    res.status(400).json({ error: setup.error });
    return;
  }
  const token = createSessionToken({
    role: 'admin',
    name: 'Brahmastra Admin',
    allowedBlockIds: ['all'],
  });
  res.setHeader(
    'Set-Cookie',
    buildSessionSetCookie(token, { isSecure: isSecureRequest(req) }),
  );
  res.status(201).json({
    session: {
      role: 'admin',
      name: 'Brahmastra Admin',
      allowedBlockIds: ['all'],
    },
  });
});

app.post('/api/auth/admin/login', (req, res) => {
  const { password } = req.body as { password?: string };
  if (typeof password !== 'string' || !password.trim()) {
    res.status(400).json({ error: 'Enter your Admin password.' });
    return;
  }
  const rateKey = req.ip || 'unknown';
  const verified = verifyAdminPasscode(password, rateKey);
  if (!verified.ok) {
    res.status(401).json({ error: verified.error });
    return;
  }
  const token = createSessionToken({
    role: 'admin',
    name: 'Brahmastra Admin',
    allowedBlockIds: ['all'],
  });
  res.setHeader(
    'Set-Cookie',
    buildSessionSetCookie(token, { isSecure: isSecureRequest(req) }),
  );
  res.json({
    session: {
      role: 'admin',
      name: 'Brahmastra Admin',
      allowedBlockIds: ['all'],
    },
  });
});

app.post('/api/auth/client/login', (req, res) => {
  const body = req.body as {
    name?: string;
    phone?: string;
    email?: string;
    clientId?: string;
  };
  const result = authenticateClientDirect({
    name: typeof body.name === 'string' ? body.name : undefined,
    phone: typeof body.phone === 'string' ? body.phone : '',
    email: typeof body.email === 'string' ? body.email : '',
    clientId: typeof body.clientId === 'string' ? body.clientId : undefined,
    clients: clientsStore,
  });

  if (!result.ok || !result.client || !result.updatedClients) {
    res.status(result.status ?? 400).json({ error: result.error ?? 'Client login failed.' });
    return;
  }

  clientsStore = result.updatedClients;
  saveClientsStore(clientsStore);
  if (result.isNewClient) {
    broadcastSseEvent('client:created', result.client, { adminOnly: true });
    broadcastAdminPresence();
  }

  const token = createSessionToken({
    role: 'client',
    clientId: result.client.clientId,
    name: result.client.name,
    phone: result.client.phone,
    email: result.client.email,
    allowedBlockIds: result.client.allowedBlockIds,
  });

  res.setHeader(
    'Set-Cookie',
    buildSessionSetCookie(token, { isSecure: isSecureRequest(req) }),
  );

  res.json({
    isNewClient: Boolean(result.isNewClient),
    session: {
      role: 'client',
      clientId: result.client.clientId,
      name: result.client.name,
      phone: result.client.phone,
      email: result.client.email,
      allowedBlockIds: result.client.allowedBlockIds,
    },
  });
});

// Admin Client Management Routes
app.get('/api/clients', (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.json({
    clients: clientsStore,
  });
});

app.get('/api/clients/presence', (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.json({ presence: getClientPresenceSnapshot() });
});

app.post('/api/clients', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const body = req.body as {
    name?: string;
    phone?: string;
    email?: string;
    clientId?: string;
    allowedBlockIds?: string[];
  };
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
  const phone = normalizeIndianPhone(typeof body.phone === 'string' ? body.phone : '');
  const email =
    typeof body.email === 'string' && body.email.trim()
      ? normalizeEmail(body.email)
      : undefined;
  if (name.length < 2) {
    res.status(400).json({ error: 'Enter client name (at least 2 characters).' });
    return;
  }
  if (!phone) {
    res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
    return;
  }
  if (typeof body.email === 'string' && body.email.trim() && !email) {
    res.status(400).json({ error: 'Enter a valid Email ID.' });
    return;
  }
  if (clientsStore.some((c) => c.phone === phone)) {
    res.status(409).json({ error: 'A client with this mobile number already exists.' });
    return;
  }

  let clientId =
    typeof body.clientId === 'string' && body.clientId.trim()
      ? normalizeClientId(body.clientId)
      : generateNextClientId(clientsStore);
  if (clientId.length < 3) {
    clientId = generateNextClientId(clientsStore);
  }
  if (clientsStore.some((c) => c.clientId === clientId)) {
    res.status(409).json({ error: `Client ID ${clientId} is already in use.` });
    return;
  }

  const allowedBlockIds =
    Array.isArray(body.allowedBlockIds) && body.allowedBlockIds.length > 0
      ? body.allowedBlockIds.filter((x): x is string => typeof x === 'string')
      : ['all'];

  const created: StoredClientAccount = {
    id: randomUUID(),
    clientId,
    name,
    phone,
    email: email ?? undefined,
    active: true,
    allowedBlockIds,
    createdAt: new Date().toISOString(),
  };
  clientsStore = [created, ...clientsStore];
  saveClientsStore(clientsStore);
  broadcastSseEvent('client:created', created, { adminOnly: true });
  broadcastAdminPresence();
  res.status(201).json({ client: created });
});

app.patch('/api/clients/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { id } = req.params;
  const body = req.body as { active?: boolean; allowedBlockIds?: string[]; name?: string };
  const idx = clientsStore.findIndex((c) => c.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Client not found.' });
    return;
  }
  const existing = clientsStore[idx];
  const updated: StoredClientAccount = {
    ...existing,
    active: typeof body.active === 'boolean' ? body.active : existing.active,
    name:
      typeof body.name === 'string' && body.name.trim().length >= 2
        ? body.name.trim().slice(0, 60)
        : existing.name,
    allowedBlockIds:
      Array.isArray(body.allowedBlockIds) && body.allowedBlockIds.length > 0
        ? body.allowedBlockIds.filter((x): x is string => typeof x === 'string')
        : existing.allowedBlockIds,
  };
  clientsStore[idx] = updated;
  saveClientsStore(clientsStore);
  broadcastAdminPresence();
  res.json({ client: updated });
});

app.delete('/api/clients/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { id } = req.params;
  if (!clientsStore.some((c) => c.id === id)) {
    res.status(404).json({ error: 'Client not found.' });
    return;
  }
  clientsStore = clientsStore.filter((c) => c.id !== id);
  saveClientsStore(clientsStore);
  broadcastAdminPresence();
  res.json({ deletedId: id });
});

// Authenticated Trade Call & Admin Info SSE stream
app.get('/api/calls/stream', (req, res) => {
  const session = requireAuth(req, res);
  if (!session) return;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ role: session.role })}\n\n`);
  authenticatedSseClients.set(res, session);
  if (session.role === 'admin') {
    res.write(`event: presence:clients\ndata: ${JSON.stringify(getClientPresenceSnapshot())}\n\n`);
  } else {
    broadcastAdminPresence();
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
      authenticatedSseClients.delete(res);
      broadcastAdminPresence();
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    authenticatedSseClients.delete(res);
    if (session.role === 'client') {
      broadcastAdminPresence();
    }
  });
});

app.get('/api/blocks', (req, res) => {
  const { session } = resolveRequestSession(req);
  if (!session || session.role === 'admin' || session.allowedBlockIds.includes('all')) {
    res.json({ blocks: callBlocksStore });
    return;
  }
  res.json({
    blocks: callBlocksStore.filter((b) => session.allowedBlockIds.includes(b.id)),
  });
});

app.post('/api/blocks', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const body = req.body as Partial<ServerCallBlock>;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 120) : '';

  if (name.length < 2 || name.length > 40) {
    res.status(400).json({ error: 'Block name must be between 2 and 40 characters.' });
    return;
  }

  const slugBase = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'block';
  const id = `${slugBase}-${randomUUID().slice(0, 4)}`;

  const newBlock: ServerCallBlock = {
    id,
    name,
    description: description || 'Admin live call channel',
    createdAt: new Date().toISOString(),
  };

  callBlocksStore = [...callBlocksStore, newBlock];
  writeBlocksStore(callBlocksStore);
  broadcastSseEvent('block:created', newBlock);

  res.status(201).json({ block: newBlock });
});

app.delete('/api/blocks/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { id } = req.params;
  if (callBlocksStore.length <= 1) {
    res.status(400).json({ error: 'At least one Call Block must remain active.' });
    return;
  }
  const exists = callBlocksStore.some((b) => b.id === id);
  if (!exists) {
    res.status(404).json({ error: 'Call block not found.' });
    return;
  }
  callBlocksStore = callBlocksStore.filter((b) => b.id !== id);
  writeBlocksStore(callBlocksStore);
  broadcastSseEvent('block:deleted', { id });
  res.json({ deletedId: id });
});

app.get('/api/calls', (req, res) => {
  const session = requireAuth(req, res);
  if (!session) return;
  const sorted = [...tradeCallsStore]
    .filter((c) => canSessionAccessBlock(session, c.blockId, c.broadcastToAll))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((c) => (session.role === 'admin' ? c : stripDeliveryForClient(c)));
  res.json({ calls: sorted });
});

app.post('/api/calls/ack-batch', (req, res) => {
  const session = requireAuth(req, res);
  if (!session) return;
  if (session.role !== 'client' || !session.clientId) {
    res.json({ ok: true, acknowledgedCount: 0 });
    return;
  }
  const body = req.body as { ids?: unknown };
  const rawIds = Array.isArray(body.ids) ? body.ids : [];
  const idSet = new Set(
    rawIds
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .slice(0, 100),
  );
  if (idSet.size === 0) {
    res.json({ ok: true, acknowledgedCount: 0 });
    return;
  }

  let changed = false;
  const updatedPayloads: { id: string; deliveredClientIds: string[]; targetClientCount?: number }[] = [];
  const verifiedClientId = session.clientId;

  tradeCallsStore = tradeCallsStore.map((call) => {
    if (!idSet.has(call.id)) return call;
    if (!canSessionAccessBlock(session, call.blockId, call.broadcastToAll)) return call;
    const existingIds = Array.isArray(call.deliveredClientIds) ? call.deliveredClientIds : [];
    if (existingIds.includes(verifiedClientId)) return call;
    changed = true;
    const nextIds = [...existingIds, verifiedClientId];
    const nextTarget =
      typeof call.targetClientCount === 'number'
        ? Math.max(call.targetClientCount, nextIds.length)
        : getEligibleActiveClientCount(call.blockId, call.broadcastToAll);
    const updatedCall: ServerTradeCall = {
      ...call,
      deliveredClientIds: nextIds,
      targetClientCount: Math.max(nextTarget, nextIds.length),
    };
    updatedPayloads.push({
      id: updatedCall.id,
      deliveredClientIds: updatedCall.deliveredClientIds ?? [],
      targetClientCount: updatedCall.targetClientCount,
    });
    return updatedCall;
  });

  if (changed) {
    writeCallsStore(tradeCallsStore);
    for (const payload of updatedPayloads) {
      broadcastSseEvent('call:delivery', payload, { adminOnly: true });
    }
  }

  res.json({ ok: true, acknowledgedCount: updatedPayloads.length });
});

app.post('/api/calls/:id/ack', (req, res) => {
  const session = requireAuth(req, res);
  if (!session) return;
  if (session.role !== 'client' || !session.clientId) {
    res.json({ ok: true, skipped: true });
    return;
  }
  const { id } = req.params;
  const idx = tradeCallsStore.findIndex((c) => c.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Call not found.' });
    return;
  }
  const existing = tradeCallsStore[idx];
  if (!canSessionAccessBlock(session, existing.blockId, existing.broadcastToAll)) {
    res.status(403).json({ error: 'Not authorized for this channel.' });
    return;
  }

  const verifiedClientId = session.clientId;
  const currentIds = Array.isArray(existing.deliveredClientIds) ? existing.deliveredClientIds : [];
  if (!currentIds.includes(verifiedClientId)) {
    const nextIds = [...currentIds, verifiedClientId];
    const baseTarget =
      typeof existing.targetClientCount === 'number'
        ? existing.targetClientCount
        : getEligibleActiveClientCount(existing.blockId, existing.broadcastToAll);
    const updated: ServerTradeCall = {
      ...existing,
      deliveredClientIds: nextIds,
      targetClientCount: Math.max(baseTarget, nextIds.length),
    };
    tradeCallsStore[idx] = updated;
    writeCallsStore(tradeCallsStore);
    broadcastSseEvent(
      'call:delivery',
      {
        id: updated.id,
        deliveredClientIds: updated.deliveredClientIds ?? [],
        targetClientCount: updated.targetClientCount,
      },
      { adminOnly: true },
    );
  }
  res.json({ ok: true });
});

app.post('/api/calls', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const body = req.body as Partial<ServerTradeCall>;
  const kind: TradeCallKind = body.kind === 'info' ? 'info' : 'call';
  const broadcastToAll =
    typeof body.broadcastToAll === 'boolean' ? body.broadcastToAll : kind === 'info';
  const action: TradeCallAction = body.action === 'SELL' ? 'SELL' : 'BUY';
  const validSegments: TradeCallSegment[] = ['Intraday', 'F&O', 'Cash', 'Positional'];
  const segment: TradeCallSegment = validSegments.includes(body.segment as TradeCallSegment)
    ? (body.segment as TradeCallSegment)
    : 'Intraday';

  const requestedBlock =
    typeof body.blockId === 'string'
      ? callBlocksStore.find((b) => b.id === body.blockId)
      : undefined;
  const fallbackBlock = callBlocksStore[0] ?? DEFAULT_BLOCKS[0];
  const resolvedBlock = requestedBlock ?? fallbackBlock;
  const presence = getClientPresenceSnapshot();
  const targetClientCount = getEligibleActiveClientCount(resolvedBlock.id, broadcastToAll);

  const trimmedMessage = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';
  const advisorName =
    typeof body.advisorName === 'string' && body.advisorName.trim()
      ? body.advisorName.trim().slice(0, 48)
      : 'Brahmastra Admin';

  if (kind === 'info') {
    if (trimmedMessage.length < 2) {
      res.status(400).json({ error: 'Type a message or market information (at least 2 characters).' });
      return;
    }
    const headline =
      typeof body.symbol === 'string' && body.symbol.trim()
        ? body.symbol.trim().toUpperCase().slice(0, 40)
        : 'MARKET UPDATE';
    const now = new Date().toISOString();
    const infoItem: ServerTradeCall = {
      id: randomUUID(),
      blockId: resolvedBlock.id,
      blockName: broadcastToAll ? 'All Clients Broadcast' : resolvedBlock.name,
      broadcastToAll,
      targetClientCount,
      deliveredClientIds: [],
      kind: 'info',
      symbol: headline,
      segment,
      action,
      entryPrice: 0,
      targetPrice: 0,
      stopLoss: 0,
      status: 'Info',
      message: trimmedMessage,
      advisorName,
      createdAt: now,
      updatedAt: now,
    };
    tradeCallsStore = [infoItem, ...tradeCallsStore];
    writeCallsStore(tradeCallsStore);
    broadcastCallEvent('call:created', infoItem);
    res.status(201).json({
      call: infoItem,
      onlineClientsCount: presence.onlineCount,
      totalActiveClients: presence.totalActiveClients,
    });
    return;
  }

  const symbol = typeof body.symbol === 'string' ? body.symbol.trim().toUpperCase() : '';
  const entryPrice = Number(body.entryPrice);
  const targetPrice = Number(body.targetPrice);
  const stopLoss = Number(body.stopLoss);

  if (!symbol || symbol.length < 2 || symbol.length > 32) {
    res.status(400).json({ error: 'Enter a valid symbol (2–32 characters).' });
    return;
  }
  if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
    res.status(400).json({ error: 'Entry price must be greater than 0.' });
    return;
  }
  if (!Number.isFinite(targetPrice) || targetPrice <= 0 || !Number.isFinite(stopLoss) || stopLoss <= 0) {
    res.status(400).json({ error: 'Target and Stop Loss must be greater than 0.' });
    return;
  }
  if (action === 'BUY' && (targetPrice <= entryPrice || stopLoss >= entryPrice)) {
    res.status(400).json({ error: 'BUY call requires Target > Entry and Stop Loss < Entry.' });
    return;
  }
  if (action === 'SELL' && (targetPrice >= entryPrice || stopLoss <= entryPrice)) {
    res.status(400).json({ error: 'SELL call requires Target < Entry and Stop Loss > Entry.' });
    return;
  }

  const now = new Date().toISOString();
  const newCall: ServerTradeCall = {
    id: randomUUID(),
    blockId: resolvedBlock.id,
    blockName: resolvedBlock.name,
    broadcastToAll,
    targetClientCount,
    deliveredClientIds: [],
    kind: 'call',
    symbol,
    segment,
    action,
    entryPrice: Number(entryPrice.toFixed(2)),
    targetPrice: Number(targetPrice.toFixed(2)),
    stopLoss: Number(stopLoss.toFixed(2)),
    status: 'Active',
    message: trimmedMessage,
    advisorName,
    createdAt: now,
    updatedAt: now,
  };

  tradeCallsStore = [newCall, ...tradeCallsStore];
  writeCallsStore(tradeCallsStore);
  broadcastCallEvent('call:created', newCall);

  res.status(201).json({
    call: newCall,
    onlineClientsCount: presence.onlineCount,
    totalActiveClients: presence.totalActiveClients,
  });
});

app.patch('/api/calls/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { id } = req.params;
  const body = req.body as { status?: TradeCallStatus; exitPrice?: number };
  const validStatuses: TradeCallStatus[] = ['Active', 'Target Hit', 'SL Hit', 'Closed'];

  const idx = tradeCallsStore.findIndex((c) => c.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Trade call not found.' });
    return;
  }
  if (!body.status || !validStatuses.includes(body.status)) {
    res.status(400).json({ error: 'Invalid trade call status.' });
    return;
  }

  const existing = tradeCallsStore[idx];
  const exitPriceNum =
    body.exitPrice !== undefined && Number.isFinite(Number(body.exitPrice)) && Number(body.exitPrice) > 0
      ? Number(Number(body.exitPrice).toFixed(2))
      : body.status === 'Target Hit'
        ? existing.targetPrice
        : body.status === 'SL Hit'
          ? existing.stopLoss
          : body.status === 'Closed'
            ? existing.entryPrice
            : undefined;

  const updated: ServerTradeCall = {
    ...existing,
    status: body.status,
    exitPrice: body.status === 'Active' ? undefined : exitPriceNum,
    updatedAt: new Date().toISOString(),
  };

  tradeCallsStore[idx] = updated;
  writeCallsStore(tradeCallsStore);
  broadcastCallEvent('call:updated', updated);

  res.json({ call: updated });
});

app.delete('/api/calls/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { id } = req.params;
  const target = tradeCallsStore.find((c) => c.id === id);
  if (!target) {
    res.status(404).json({ error: 'Trade call not found.' });
    return;
  }
  tradeCallsStore = tradeCallsStore.filter((c) => c.id !== id);
  writeCallsStore(tradeCallsStore);
  broadcastSseEvent('call:deleted', { id }, { blockId: target.blockId, broadcastToAll: target.broadcastToAll });
  res.json({ deletedId: id });
});

app.post('/api/ai/analyze', async (req, res) => {
  try {
    const { query, marketContext } = req.body as {
      query?: string;
      marketContext?: string;
    };

    const trimmedQuery = typeof query === 'string' ? query.trim() : '';
    if (!trimmedQuery) {
      res.status(400).json({ error: 'Please enter a stock, index, or market question.' });
      return;
    }
    if (trimmedQuery.length > 1000) {
      res.status(400).json({ error: 'Query must be under 1000 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured yet. Add your Gemini API key in Settings > Secrets to enable Brahmastra AI.',
      });
      return;
    }

    const systemInstruction = `You are Brahmastra AI, a sharp, objective Indian equity market analyst (NSE/BSE, NIFTY 50, SENSEX, FII/DII institutional flows, sector rotation, fundamentals, and technical scans).
Rules:
- Keep responses concise, structured with clear bullet points and exact numbers when provided in the market snapshot.
- Never fabricate live prices outside what is provided in the snapshot or well-known historical context; clearly label educational insights vs. market snapshot metrics.
- Include a brief 1-line risk/educational disclaimer at the end (no hype, no guaranteed return claims).
- Format cleanly in plain markdown with bold headers and bullet points.`;

    const prompt = marketContext
      ? `Current Market Snapshot:\n${marketContext}\n\nUser Question: ${trimmedQuery}`
      : `User Question: ${trimmedQuery}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = response.text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Received an empty response from Brahmastra AI.' });
      return;
    }

    res.json({ answer: text });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unexpected error communicating with Brahmastra AI.';
    console.error('Brahmastra AI error:', message);
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BRAHMASTRA server running on http://0.0.0.0:${PORT}`);
    // Warm live NSE/BSE & FII/DII cache immediately on startup
    void getLiveMarketSnapshot(true).then((snapshot) => {
      if (marketSseClients.size > 0) {
        broadcastMarketSseEvent('market:snapshot', snapshot);
      }
    });
    // Auto-refresh live NSE/BSE quotes every 25s while clients are connected
    setInterval(() => {
      if (marketSseClients.size === 0) return;
      void getLiveMarketSnapshot(true).then((snapshot) => {
        broadcastMarketSseEvent('market:snapshot', snapshot);
      });
    }, 25000);
  });
}

startServer();
