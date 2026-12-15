import 'dotenv/config';
import express, { type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { getCachedMarketSnapshot, getLiveMarketSnapshot } from './serverMarketFeed';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = 3000;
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
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(BLOCKS_FILE, JSON.stringify(blocks, null, 2), 'utf-8');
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
      }));
    }
  } catch (err) {
    console.error('Failed to read trade calls store:', err);
  }
  return [...DEFAULT_SEED_CALLS];
}

function writeCallsStore(calls: ServerTradeCall[]): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(CALLS_FILE, JSON.stringify(calls, null, 2), 'utf-8');
}

let callBlocksStore: ServerCallBlock[] = ensureBlocksStore();
let tradeCallsStore: ServerTradeCall[] = ensureCallsStore();
const sseClients = new Set<Response>();

function broadcastSseEvent(eventName: string, payload: unknown): void {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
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

app.get('/api/app-info', (_req, res) => {
  const rawAppUrl = process.env.APP_URL?.trim();
  const appUrl =
    rawAppUrl && rawAppUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(rawAppUrl)
      ? rawAppUrl.replace(/\/+$/, '')
      : null;
  res.json({ appUrl });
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
    broadcastSseEvent('market:snapshot', snapshot);
    res.json({ snapshot });
  } catch {
    res.status(502).json({ error: 'Unable to refresh live NSE market feed right now.' });
  }
});

app.get('/api/calls/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ count: tradeCallsStore.length })}\n\n`);
  const cached = getCachedMarketSnapshot();
  if (cached.isLive) {
    res.write(`event: market:snapshot\ndata: ${JSON.stringify(cached)}\n\n`);
  }
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

app.get('/api/blocks', (_req, res) => {
  res.json({ blocks: callBlocksStore });
});

app.post('/api/blocks', (req, res) => {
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

app.get('/api/calls', (_req, res) => {
  const sorted = [...tradeCallsStore].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  res.json({ calls: sorted });
});

app.post('/api/calls', (req, res) => {
  const body = req.body as Partial<ServerTradeCall>;
  const kind: TradeCallKind = body.kind === 'info' ? 'info' : 'call';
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
      blockName: resolvedBlock.name,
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
    broadcastSseEvent('call:created', infoItem);
    res.status(201).json({ call: infoItem });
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
  broadcastSseEvent('call:created', newCall);

  res.status(201).json({ call: newCall });
});

app.patch('/api/calls/:id', (req, res) => {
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
  broadcastSseEvent('call:updated', updated);

  res.json({ call: updated });
});

app.delete('/api/calls/:id', (req, res) => {
  const { id } = req.params;
  const exists = tradeCallsStore.some((c) => c.id === id);
  if (!exists) {
    res.status(404).json({ error: 'Trade call not found.' });
    return;
  }
  tradeCallsStore = tradeCallsStore.filter((c) => c.id !== id);
  writeCallsStore(tradeCallsStore);
  broadcastSseEvent('call:deleted', { id });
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
      if (sseClients.size > 0) {
        broadcastSseEvent('market:snapshot', snapshot);
      }
    });
    // Auto-refresh live NSE/BSE quotes every 25s while clients are connected
    setInterval(() => {
      if (sseClients.size === 0) return;
      void getLiveMarketSnapshot(true).then((snapshot) => {
        broadcastSseEvent('market:snapshot', snapshot);
      });
    }, 25000);
  });
}

startServer();
