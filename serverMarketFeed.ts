import {
  FII_DII_HISTORY,
  INDICES_DATA,
  SECTORS_LIST,
  STOCKS_DATA,
} from './src/data/marketData.ts';
import type {
  IndexQuote,
  InstitutionalFlowDay,
  LiveMarketSnapshot,
  SectorItem,
  StockItem,
} from './src/types/market.ts';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface YahooChartResult {
  meta?: {
    regularMarketPrice?: number;
    chartPreviousClose?: number;
    previousClose?: number;
    regularMarketDayHigh?: number;
    regularMarketDayLow?: number;
    fiftyTwoWeekHigh?: number;
    fiftyTwoWeekLow?: number;
    regularMarketTime?: number;
  };
  indicators?: {
    quote?: Array<{
      open?: Array<number | null>;
      close?: Array<number | null>;
    }>;
  };
}

interface GrowwOhlcResponse {
  close?: number;
  open?: number;
  high?: number;
  low?: number;
  dayChange?: number;
  dayChangePerc?: number;
  value?: number;
  indexIndicativePrice?: number;
  tsInMillis?: number;
}

interface MoneycontrolFiiRow {
  date?: string;
  fDate?: string;
  fiiCM?: string;
  diiCM?: string;
  fiiIdxFut?: string;
  fiiIdxOpt?: string;
  fiiStkFut?: string;
}

const INDEX_YAHOO_MAP: Record<string, string> = {
  nifty: '^NSEI',
  sensex: '^BSESN',
  banknifty: '^NSEBANK',
  indiavix: '^INDIAVIX',
  midcap: 'NIFTY_MIDCAP_100.NS',
  smallcap: '^CNXSC',
};

let cachedSnapshot: LiveMarketSnapshot = {
  indices: INDICES_DATA,
  stocks: STOCKS_DATA,
  fiiDiiHistory: FII_DII_HISTORY,
  sectors: SECTORS_LIST,
  sourceSummary: 'NSE/BSE Live Feed Syncing...',
  isLive: false,
  lastUpdated: new Date().toISOString(),
};

let lastQuotesFetchMs = 0;
let lastFiiFetchMs = 0;
let inFlightPromise: Promise<LiveMarketSnapshot> | null = null;

function parseNumberSafe(raw: string | number | undefined | null, fallback = 0): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : fallback;
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/,/g, '').trim();
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function downsampleSeries(values: Array<number | null | undefined>, fallback: number[], targetPoints = 16): number[] {
  const clean = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (clean.length < 3) return fallback;
  if (clean.length <= targetPoints) {
    return clean.map((n) => Number(n.toFixed(2)));
  }
  const out: number[] = [];
  for (let i = 0; i < targetPoints; i++) {
    const idx = Math.min(clean.length - 1, Math.round((i / (targetPoints - 1)) * (clean.length - 1)));
    out.push(Number(clean[idx].toFixed(2)));
  }
  return out;
}

function formatMarketTimestamp(epochSeconds?: number): string {
  try {
    const date = epochSeconds ? new Date(epochSeconds * 1000) : new Date();
    return date.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }) + ' IST';
  } catch {
    return new Date().toISOString();
  }
}

async function fetchYahooChart(symbol: string): Promise<YahooChartResult | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=5m&range=1d`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(7000),
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { chart?: { result?: YahooChartResult[] } };
    return json?.chart?.result?.[0] ?? null;
  } catch {
    return null;
  }
}

async function fetchGrowwIndex(exchange: 'NSE' | 'BSE', slug: 'NIFTY' | 'SENSEX'): Promise<GrowwOhlcResponse | null> {
  try {
    const url = `https://groww.in/v1/api/stocks_data/v1/accord_points/exchange/${exchange}/segment/CASH/latest_indices_ohlc/${slug}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as GrowwOhlcResponse;
  } catch {
    return null;
  }
}

async function fetchLiveFiiDiiHistory(): Promise<InstitutionalFlowDay[] | null> {
  try {
    const res = await fetch('https://www.moneycontrol.com/stocks/marketstats/fii_dii_activity/index.php', {
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html',
      },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!match?.[1]) return null;
    const parsed = JSON.parse(match[1]) as {
      props?: {
        pageProps?: {
          FiiDiiData?: {
            fiiDiiData?: MoneycontrolFiiRow[];
          };
        };
      };
    };
    const rows = parsed?.props?.pageProps?.FiiDiiData?.fiiDiiData;
    if (!Array.isArray(rows) || rows.length === 0) return null;

    // Take latest 9 trading days and sort chronologically oldest -> newest for chart bars
    const latest9 = rows
      .slice(0, 9)
      .filter((r) => Boolean(r.date))
      .sort((a, b) => (a.date! < b.date! ? -1 : 1));

    return latest9.map((row) => {
      const dt = new Date(`${row.date}T00:00:00Z`);
      const dayLabel = Number.isNaN(dt.getTime())
        ? (row.date?.slice(8, 10) ?? '')
        : String(dt.getUTCDate()).padStart(2, '0');
      const fullDate = row.fDate
        ? row.fDate.replace(/^[A-Za-z]+,\s*|^[A-Za-z]+\s+/, '').replace(',', '')
        : row.date ?? '';

      return {
        dayLabel,
        fullDate,
        fiiCashCr: Number(parseNumberSafe(row.fiiCM).toFixed(2)),
        diiCashCr: Number(parseNumberSafe(row.diiCM).toFixed(2)),
        fiiFuturesCr: Number(parseNumberSafe(row.fiiIdxFut).toFixed(2)),
        fiiIdxOptCr: Number(parseNumberSafe(row.fiiIdxOpt).toFixed(2)),
        fiiStkFutCr: Number(parseNumberSafe(row.fiiStkFut).toFixed(2)),
      };
    });
  } catch {
    return null;
  }
}

function buildUpdatedSectors(liveStocks: StockItem[]): SectorItem[] {
  return SECTORS_LIST.map((sector) => {
    const members = liveStocks.filter((s) => {
      if (sector.id === 'it') return s.sector === 'IT Services';
      if (sector.id === 'defence') return s.sector === 'Defence';
      if (sector.id === 'banking') return s.sector === 'Banking';
      if (sector.id === 'telecom') return s.sector === 'Telecom';
      if (sector.id === 'retail') return s.sector === 'Retail';
      if (sector.id === 'auto') return s.sector === 'Automobiles';
      if (sector.id === 'pharma') return s.sector === 'Pharma';
      if (sector.id === 'fmcg') return s.sector === 'FMCG';
      return false;
    });
    if (members.length === 0) return sector;
    const avg1D =
      members.reduce((sum, m) => sum + m.changePct, 0) / members.length;
    const leader = [...members].sort((a, b) => b.changePct - a.changePct)[0];
    return {
      ...sector,
      change1D: Number(avg1D.toFixed(2)),
      topStock: leader?.symbol ?? sector.topStock,
    };
  });
}

async function performLiveRefresh(): Promise<LiveMarketSnapshot> {
  const nowMs = Date.now();
  const shouldFetchFii = nowMs - lastFiiFetchMs > 10 * 60 * 1000 || cachedSnapshot.fiiDiiHistory === FII_DII_HISTORY;

  // Fetch Indices (Yahoo + Groww NIFTY/SENSEX) + FII/DII in parallel
  const [niftyGroww, sensexGroww, fiiResult, ...indexCharts] = await Promise.all([
    fetchGrowwIndex('NSE', 'NIFTY'),
    fetchGrowwIndex('BSE', 'SENSEX'),
    shouldFetchFii ? fetchLiveFiiDiiHistory() : Promise.resolve(null),
    ...INDICES_DATA.map((idx) => fetchYahooChart(INDEX_YAHOO_MAP[idx.id] ?? '^NSEI')),
  ]);

  let liveIndicesHit = 0;

  const updatedIndices: IndexQuote[] = INDICES_DATA.map((base, i) => {
    const chart = indexCharts[i];
    const groww = base.id === 'nifty' ? niftyGroww : base.id === 'sensex' ? sensexGroww : null;

    if (chart?.meta?.regularMarketPrice) {
      liveIndicesHit++;
      const price = Number(chart.meta.regularMarketPrice.toFixed(2));
      const prevClose = Number(
        (chart.meta.chartPreviousClose ?? chart.meta.previousClose ?? base.prevClose).toFixed(2),
      );
      const change = Number((price - prevClose).toFixed(2));
      const changePct = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : base.changePct;
      const quote = chart.indicators?.quote?.[0];
      const opens = quote?.open?.filter((n): n is number => typeof n === 'number' && n > 0) ?? [];
      const open = opens.length > 0 ? Number(opens[0].toFixed(2)) : Number((groww?.open ?? base.open).toFixed(2));
      const high = Number((chart.meta.regularMarketDayHigh ?? groww?.high ?? Math.max(price, open)).toFixed(2));
      const low = Number((chart.meta.regularMarketDayLow ?? groww?.low ?? Math.min(price, open)).toFixed(2));
      const series = downsampleSeries(quote?.close ?? [], base.series);

      return {
        ...base,
        price,
        change,
        changePct,
        open,
        high,
        low,
        prevClose,
        series,
        date: formatMarketTimestamp(chart.meta.regularMarketTime),
      };
    }

    if (groww && (groww.value || groww.indexIndicativePrice || groww.close)) {
      liveIndicesHit++;
      const price = Number((groww.value ?? groww.indexIndicativePrice ?? groww.close ?? base.price).toFixed(2));
      const change = Number((groww.dayChange ?? base.change).toFixed(2));
      const changePct = Number((groww.dayChangePerc ?? base.changePct).toFixed(2));
      return {
        ...base,
        price,
        change,
        changePct,
        open: Number((groww.open ?? base.open).toFixed(2)),
        high: Number((groww.high ?? base.high).toFixed(2)),
        low: Number((groww.low ?? base.low).toFixed(2)),
        prevClose: Number((groww.close ?? base.prevClose).toFixed(2)),
        date: formatMarketTimestamp(groww.tsInMillis),
      };
    }

    return base;
  });

  // Fetch all 16 NSE stocks in batches of 6
  const updatedStocks: StockItem[] = [...cachedSnapshot.stocks];
  let liveStocksHit = 0;

  for (let start = 0; start < STOCKS_DATA.length; start += 6) {
    const batch = STOCKS_DATA.slice(start, start + 6);
    const results = await Promise.all(
      batch.map((stock) => fetchYahooChart(`${stock.symbol}.NS`)),
    );

    results.forEach((chart, offset) => {
      const idx = start + offset;
      const base = STOCKS_DATA[idx];
      if (!chart?.meta?.regularMarketPrice) return;
      liveStocksHit++;
      const price = Number(chart.meta.regularMarketPrice.toFixed(2));
      const prevClose = Number(
        (chart.meta.chartPreviousClose ?? chart.meta.previousClose ?? price).toFixed(2),
      );
      const change = Number((price - prevClose).toFixed(2));
      const changePct = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : base.changePct;
      const quote = chart.indicators?.quote?.[0];
      const series = downsampleSeries(quote?.close ?? [], base.series);

      updatedStocks[idx] = {
        ...base,
        price,
        change,
        changePct,
        high52W: chart.meta.fiftyTwoWeekHigh ? Number(chart.meta.fiftyTwoWeekHigh.toFixed(2)) : base.high52W,
        low52W: chart.meta.fiftyTwoWeekLow ? Number(chart.meta.fiftyTwoWeekLow.toFixed(2)) : base.low52W,
        series,
      };
    });
  }

  let nextFiiHistory = cachedSnapshot.fiiDiiHistory;
  if (fiiResult && fiiResult.length > 0) {
    nextFiiHistory = fiiResult;
    lastFiiFetchMs = nowMs;
  }

  const nextSectors = buildUpdatedSectors(updatedStocks);
  const isLive = liveIndicesHit > 0 || liveStocksHit > 0 || Boolean(fiiResult);

  if (isLive) {
    lastQuotesFetchMs = nowMs;
  }

  cachedSnapshot = {
    indices: updatedIndices,
    stocks: updatedStocks,
    fiiDiiHistory: nextFiiHistory,
    sectors: nextSectors,
    sourceSummary: isLive
      ? `NSE/BSE Live (${liveIndicesHit} indices, ${liveStocksHit} stocks${nextFiiHistory !== FII_DII_HISTORY ? ', daily FII/DII' : ''})`
      : 'Reference Market Snapshot (Upstream unavailable)',
    isLive,
    lastUpdated: new Date().toISOString(),
  };

  return cachedSnapshot;
}

export async function getLiveMarketSnapshot(forceRefresh = false): Promise<LiveMarketSnapshot> {
  const isFresh = Date.now() - lastQuotesFetchMs < 20000 && cachedSnapshot.isLive;
  if (!forceRefresh && isFresh) {
    return cachedSnapshot;
  }
  if (inFlightPromise) {
    return inFlightPromise;
  }
  inFlightPromise = performLiveRefresh().finally(() => {
    inFlightPromise = null;
  });
  return inFlightPromise;
}

export function getCachedMarketSnapshot(): LiveMarketSnapshot {
  return cachedSnapshot;
}
