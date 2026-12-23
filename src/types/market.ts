export type MainTab = 'market' | 'analytics' | 'calls' | 'ai' | 'my_space' | 'mf' | 'menu';

export type ExploreModuleId =
  | 'indices'
  | 'investment_cases'
  | 'trending_stocks'
  | 'news_updates'
  | 'results'
  | 'deals'
  | 'fii_dii'
  | 'sectors'
  | 'insights'
  | 'ipo'
  | 'investors'
  | 'sme_zone';

export interface IndexQuote {
  id: string;
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  price: number;
  change: number;
  changePct: number;
  date: string;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  series: number[];
  advances: number;
  declines: number;
}

export interface InstitutionalFlowDay {
  dayLabel: string;
  fullDate: string;
  fiiCashCr: number;
  diiCashCr: number;
  fiiFuturesCr: number;
  fiiIdxOptCr?: number;
  fiiStkFutCr?: number;
}

export interface StockItem {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  change: number;
  changePct: number;
  marketCapCr: number;
  pe: number;
  roe: number;
  rsi: number;
  deliveryPct: number;
  volumeRatio: number;
  high52W: number;
  low52W: number;
  series: number[];
  about: string;
}

export interface SectorItem {
  id: string;
  name: string;
  change1D: number;
  change1W: number;
  change1M: number;
  advances: number;
  declines: number;
  topStock: string;
  pe: number;
}

export interface InvestmentCaseItem {
  id: string;
  title: string;
  horizon: string;
  cagr3Y: number;
  minInvest: number;
  risk: 'Low' | 'Moderate' | 'High';
  stocksCount: number;
  constituents: string[];
  thesis: string;
}

export interface NewsItem {
  id: string;
  title: string;
  category: 'Markets' | 'Corporate' | 'Macro' | 'Policy';
  timestamp: string;
  impact: 'Positive' | 'Negative' | 'Neutral';
  relatedSymbol?: string;
  summary: string;
}

export interface ResultItem {
  id: string;
  symbol: string;
  company: string;
  quarter: string;
  revenueCr: number;
  revenueYoY: number;
  patCr: number;
  patYoY: number;
  ebitdaMargin: number;
  verdict: 'Beat' | 'In-Line' | 'Miss';
}

export interface DealItem {
  id: string;
  symbol: string;
  client: string;
  dealType: 'Bulk' | 'Block';
  action: 'Buy' | 'Sell';
  quantityLakhs: number;
  price: number;
  valueCr: number;
  date: string;
}

export interface InsightItem {
  id: string;
  title: string;
  author: string;
  readTime: string;
  date: string;
  stance: 'Bullish' | 'Neutral' | 'Cautious';
  keyTakeaway: string;
  symbols: string[];
}

export interface IpoItem {
  id: string;
  company: string;
  board: 'Mainboard' | 'SME';
  status: 'Open' | 'Upcoming' | 'Listed';
  priceBand: string;
  issueSizeCr: number;
  subscriptionX: number;
  gmpPct: number;
  dates: string;
}

export interface SuperstarInvestorItem {
  id: string;
  name: string;
  style: string;
  netWorthCr: number;
  holdingsCount: number;
  topHoldings: { symbol: string; stakePct: number; valueCr: number }[];
  latestMove: string;
}

export interface SmeStockItem {
  symbol: string;
  name: string;
  exchange: 'NSE Emerge' | 'BSE SME';
  sector: string;
  price: number;
  changePct: number;
  marketCapCr: number;
  pe: number;
  roe: number;
}

export interface MutualFundItem {
  id: string;
  name: string;
  amc: string;
  category: 'Flexi Cap' | 'Large Cap' | 'Mid Cap' | 'Small Cap' | 'ELSS' | 'Index';
  nav: number;
  cagr1Y: number;
  cagr3Y: number;
  cagr5Y: number;
  expenseRatio: number;
  aumCr: number;
  risk: 'Moderate' | 'High' | 'Very High';
  rating: number;
}

export type ScanPresetId =
  | 'rsi_momentum'
  | 'rsi_oversold'
  | 'near_52w_high'
  | 'high_delivery'
  | 'high_roe'
  | 'value_pe';

export interface ScanPreset {
  id: ScanPresetId;
  title: string;
  category: 'Technical' | 'Delivery' | 'Fundamental';
  ruleSummary: string;
}

export type TradeCallKind = 'call' | 'info';
export type TradeCallAction = 'BUY' | 'SELL';
export type TradeCallSegment = 'Intraday' | 'F&O' | 'Cash' | 'Positional';
export type TradeCallStatus = 'Active' | 'Target Hit' | 'SL Hit' | 'Closed' | 'Info';

export interface CallBlock {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface TradeCall {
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

export interface LiveMarketSnapshot {
  indices: IndexQuote[];
  stocks: StockItem[];
  fiiDiiHistory: InstitutionalFlowDay[];
  sectors: SectorItem[];
  sourceSummary: string;
  isLive: boolean;
  lastUpdated: string;
}

export interface ClientAccount {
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

export interface AuthSession {
  token: string;
  role: 'client' | 'admin';
  clientId?: string;
  name: string;
  phone?: string;
  email?: string;
  allowedBlockIds: string[];
}

export interface PendingOtpRequest {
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
