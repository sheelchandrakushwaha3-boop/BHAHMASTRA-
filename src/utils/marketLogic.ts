import type {
  IndexQuote,
  InstitutionalFlowDay,
  ScanPresetId,
  StockItem,
} from '../types/market';

export const WATCHLIST_STORAGE_KEY = 'brahmastra_watchlist_v1';
export const NOTES_STORAGE_KEY = 'brahmastra_notes_v1';

export type StockFilterTab = 'all' | 'gainers' | 'losers' | 'volume' | 'delivery';
export type StockSortField = 'changePct' | 'price' | 'marketCapCr' | 'volumeRatio' | 'pe' | 'symbol';

export function formatINR(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '₹0.00';
  return (
    '₹' +
    value.toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  );
}

export function formatNumberIN(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0.00';
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCrores(valueCr: number, showSign = false): string {
  if (!Number.isFinite(valueCr)) return '0 Cr.';
  const sign = showSign && valueCr > 0 ? '+' : '';
  return `${sign}${valueCr.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} Cr.`;
}

export function formatSignedChange(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0.00';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function matchesScanPreset(stock: StockItem, scanId: ScanPresetId): boolean {
  switch (scanId) {
    case 'rsi_momentum':
      return stock.rsi > 65;
    case 'rsi_oversold':
      return stock.rsi < 40;
    case 'near_52w_high':
      return stock.high52W > 0 && (stock.high52W - stock.price) / stock.high52W <= 0.08;
    case 'high_delivery':
      return stock.deliveryPct > 65;
    case 'high_roe':
      return stock.roe > 20;
    case 'value_pe':
      return stock.pe > 0 && stock.pe < 25;
  }
}

export function filterStocks(
  stocks: StockItem[],
  options: {
    search?: string;
    sector?: string;
    filterTab?: StockFilterTab;
    scanId?: ScanPresetId | null;
  },
): StockItem[] {
  const q = (options.search ?? '').trim().toLowerCase();
  const sector = options.sector && options.sector !== 'All' ? options.sector : null;
  const filterTab = options.filterTab ?? 'all';
  const scanId = options.scanId ?? null;

  return stocks.filter((stock) => {
    if (q) {
      const hay = `${stock.symbol} ${stock.name} ${stock.sector}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (sector && stock.sector !== sector) {
      return false;
    }
    if (filterTab === 'gainers' && stock.changePct <= 0) return false;
    if (filterTab === 'losers' && stock.changePct >= 0) return false;
    if (filterTab === 'volume' && stock.volumeRatio < 1.5) return false;
    if (filterTab === 'delivery' && stock.deliveryPct < 60) return false;
    if (scanId && !matchesScanPreset(stock, scanId)) return false;
    return true;
  });
}

export function sortStocks(
  stocks: StockItem[],
  sortBy: StockSortField = 'changePct',
  direction: 'asc' | 'desc' = 'desc',
): StockItem[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...stocks].sort((a, b) => {
    if (sortBy === 'symbol') {
      return a.symbol.localeCompare(b.symbol) * factor;
    }
    return (a[sortBy] - b[sortBy]) * factor;
  });
}

export interface SipProjection {
  totalInvested: number;
  estimatedReturns: number;
  maturityValue: number;
  wealthMultiplier: number;
}

export function calculateSipProjection(
  monthlyAmount: number,
  annualReturnPct: number,
  years: number,
): SipProjection {
  const safeMonthly = Math.max(0, monthlyAmount);
  const safeYears = Math.max(1, Math.round(years));
  const months = safeYears * 12;
  const totalInvested = safeMonthly * months;

  if (safeMonthly === 0) {
    return { totalInvested: 0, estimatedReturns: 0, maturityValue: 0, wealthMultiplier: 1 };
  }

  const monthlyRate = annualReturnPct / 12 / 100;
  let maturityValue: number;
  if (monthlyRate === 0) {
    maturityValue = totalInvested;
  } else {
    maturityValue =
      safeMonthly *
      ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) *
      (1 + monthlyRate);
  }

  const roundedMaturity = Math.round(maturityValue);
  const estimatedReturns = Math.max(0, roundedMaturity - totalInvested);
  const wealthMultiplier = Number((roundedMaturity / totalInvested).toFixed(2));

  return {
    totalInvested,
    estimatedReturns,
    maturityValue: roundedMaturity,
    wealthMultiplier,
  };
}

export function calculateWatchlistSummary(
  watchlistSymbols: string[],
  stocks: StockItem[],
): {
  count: number;
  gainersCount: number;
  losersCount: number;
  avgChangePct: number;
} {
  const tracked = stocks.filter((s) => watchlistSymbols.includes(s.symbol));
  if (tracked.length === 0) {
    return { count: 0, gainersCount: 0, losersCount: 0, avgChangePct: 0 };
  }
  const gainersCount = tracked.filter((s) => s.changePct > 0).length;
  const losersCount = tracked.filter((s) => s.changePct < 0).length;
  const avgChangePct = Number(
    (tracked.reduce((acc, s) => acc + s.changePct, 0) / tracked.length).toFixed(2),
  );
  return { count: tracked.length, gainersCount, losersCount, avgChangePct };
}

export function toggleWatchlistSymbol(current: string[], symbol: string): string[] {
  const normalized = symbol.trim().toUpperCase();
  if (!normalized) return current;
  if (current.includes(normalized)) {
    return current.filter((item) => item !== normalized);
  }
  return [normalized, ...current];
}

export function loadWatchlist(defaultSymbols: string[] = ['RELIANCE', 'HDFCBANK', 'HAL']): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return defaultSymbols;
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return defaultSymbols;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) {
      return parsed;
    }
    return defaultSymbols;
  } catch {
    return defaultSymbols;
  }
}

export function saveWatchlist(symbols: string[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(symbols));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function buildMarketContextSummary(
  indices: IndexQuote[],
  latestFlow: InstitutionalFlowDay | undefined,
  stocks: StockItem[],
): string {
  const nifty = indices.find((i) => i.id === 'nifty');
  const sensex = indices.find((i) => i.id === 'sensex');
  const bankNifty = indices.find((i) => i.id === 'banknifty');
  const vix = indices.find((i) => i.id === 'indiavix');

  const gainers = sortStocks(stocks, 'changePct', 'desc')
    .slice(0, 3)
    .map((s) => `${s.symbol} (${formatSignedChange(s.changePct)}%)`)
    .join(', ');
  const losers = sortStocks(stocks, 'changePct', 'asc')
    .slice(0, 3)
    .map((s) => `${s.symbol} (${formatSignedChange(s.changePct)}%)`)
    .join(', ');

  return [
    nifty ? `NIFTY 50: ${nifty.price} (${formatSignedChange(nifty.change)} / ${formatSignedChange(nifty.changePct)}%) on ${nifty.date}` : '',
    sensex ? `SENSEX: ${sensex.price} (${formatSignedChange(sensex.change)} / ${formatSignedChange(sensex.changePct)}%)` : '',
    bankNifty ? `BANKNIFTY: ${bankNifty.price} (${formatSignedChange(bankNifty.changePct)}%)` : '',
    vix ? `INDIA VIX: ${vix.price} (${formatSignedChange(vix.changePct)}%)` : '',
    latestFlow ? `Institutional Flows (${latestFlow.fullDate}): FII Cash ${formatCrores(latestFlow.fiiCashCr, true)}, DII Cash ${formatCrores(latestFlow.diiCashCr, true)}` : '',
    `Top Gainers: ${gainers}`,
    `Top Losers: ${losers}`,
  ]
    .filter(Boolean)
    .join('\n');
}
