import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Info,
  Lock,
  Megaphone,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import {
  FII_DII_HISTORY,
  INDICES_DATA,
  SECTORS_LIST,
  STOCKS_DATA,
} from '../data/marketData';
import type {
  ExploreModuleId,
  IndexQuote,
  InstitutionalFlowDay,
  SectorItem,
  StockItem,
  TradeCall,
} from '../types/market';
import {
  formatCrores,
  formatINR,
  formatNumberIN,
  formatSignedChange,
  sortStocks,
} from '../utils/marketLogic';
import { formatCallTime } from '../utils/tradeCallLogic';
import { FiiFlowBarChart, SparklineChart } from './Charts';
import { ExploreTileIcon } from './ExploreIcons';

export interface ExploreTileDef {
  id: ExploreModuleId;
  label: string;
  isNew?: boolean;
}

export const EXPLORE_TILES: ExploreTileDef[] = [
  { id: 'indices', label: 'Indices' },
  { id: 'investment_cases', label: 'Investment Cases' },
  { id: 'trending_stocks', label: 'Trending Stocks' },
  { id: 'news_updates', label: 'News & Updates' },
  { id: 'results', label: 'Results', isNew: true },
  { id: 'deals', label: 'Deals' },
  { id: 'fii_dii', label: 'FII / DII Activity' },
  { id: 'sectors', label: 'Sectors' },
  { id: 'insights', label: 'Brahmastra Insights' },
  { id: 'ipo', label: 'IPO' },
  { id: 'investors', label: 'Investors' },
  { id: 'sme_zone', label: 'SME Zone' },
];

interface MarketOverviewProps {
  indices?: IndexQuote[];
  stocks?: StockItem[];
  fiiDiiHistory?: InstitutionalFlowDay[];
  sectors?: SectorItem[];
  marketSourceSummary?: string;
  marketIsLive?: boolean;
  marketLastUpdated?: string;
  refreshingMarket?: boolean;
  onRefreshMarket?: () => void;
  recentCalls?: TradeCall[];
  unreadCallsCount?: number;
  isAuthenticated?: boolean;
  clientLabel?: string | null;
  onOpenLogin?: () => void;
  onOpenCalls?: () => void;
  onOpenExplore: (moduleId: ExploreModuleId) => void;
  onSelectStock: (stock: StockItem) => void;
  onSubmitAiQuery: (query: string) => void;
}

export const MarketOverview: React.FC<MarketOverviewProps> = ({
  indices = INDICES_DATA,
  stocks = STOCKS_DATA,
  fiiDiiHistory = FII_DII_HISTORY,
  sectors = SECTORS_LIST,
  marketSourceSummary,
  marketIsLive = false,
  marketLastUpdated,
  refreshingMarket = false,
  onRefreshMarket,
  recentCalls = [],
  unreadCallsCount = 0,
  isAuthenticated = false,
  clientLabel = null,
  onOpenLogin,
  onOpenCalls,
  onOpenExplore,
  onSelectStock,
  onSubmitAiQuery,
}) => {
  const [carouselSlide, setCarouselSlide] = useState<0 | 1 | 2>(0);
  const [slide0Tab, setSlide0Tab] = useState<'nifty' | 'sensex'>('nifty');
  const [slide1Tab, setSlide1Tab] = useState<'banknifty' | 'indiavix'>('banknifty');
  const [slide2Tab, setSlide2Tab] = useState<'midcap' | 'smallcap'>('midcap');
  const [exploreExpanded, setExploreExpanded] = useState(true);
  const [aiQuery, setAiQuery] = useState('');

  const activeIndexId =
    carouselSlide === 0
      ? slide0Tab
      : carouselSlide === 1
        ? slide1Tab
        : slide2Tab;

  const activeIndex =
    indices.find((item) => item.id === activeIndexId) ?? indices[0] ?? INDICES_DATA[0];
  const latestFlow =
    fiiDiiHistory[fiiDiiHistory.length - 1] ?? FII_DII_HISTORY[FII_DII_HISTORY.length - 1];

  const topGainers = sortStocks(stocks, 'changePct', 'desc').slice(0, 4);
  const topLosers = sortStocks(stocks, 'changePct', 'asc').slice(0, 4);

  const visibleTiles = exploreExpanded ? EXPLORE_TILES : EXPLORE_TILES.slice(0, 8);

  const handleAiFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = aiQuery.trim();
    if (!trimmed) {
      onSubmitAiQuery('Analyze today’s NIFTY 50 movement and FII/DII cash flow trend');
      return;
    }
    onSubmitAiQuery(trimmed);
    setAiQuery('');
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Desktop Grid: Indices Card + Brahmastra AI Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        {/* Indices & Institutional Flow Card */}
        <section className="lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">Indices</h2>
              <span
                title={marketSourceSummary ?? 'Live NSE/BSE feed'}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                  marketIsLive
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                {marketIsLive ? 'Live NSE' : 'Baseline'}
                {marketLastUpdated ? ` · ${formatCallTime(marketLastUpdated)}` : ''}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onRefreshMarket && (
                <button
                  type="button"
                  onClick={onRefreshMarket}
                  disabled={refreshingMarket}
                  aria-label="Refresh live NSE market data"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-[#155EEF] bg-white border border-slate-200 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingMarket ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Live Sync</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenExplore('indices')}
                className="text-sm font-semibold text-[#155EEF] hover:text-[#0F46B8] transition-colors min-h-[36px] px-2 -mr-2 rounded-lg whitespace-nowrap"
              >
                View All
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5 flex-1 flex flex-col justify-between">
            {/* Slide Switcher Tabs */}
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-6" role="tablist" aria-label="Market indices">
                {carouselSlide === 0 && (
                  <>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={slide0Tab === 'nifty'}
                      onClick={() => setSlide0Tab('nifty')}
                      className={`pb-2 -mb-[11px] text-sm font-semibold transition-colors whitespace-nowrap border-b-2 ${
                        slide0Tab === 'nifty'
                          ? 'text-slate-900 border-slate-900'
                          : 'text-slate-500 border-transparent hover:text-slate-800'
                      }`}
                    >
                      NIFTY
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={slide0Tab === 'sensex'}
                      onClick={() => setSlide0Tab('sensex')}
                      className={`pb-2 -mb-[11px] text-sm font-semibold transition-colors whitespace-nowrap border-b-2 ${
                        slide0Tab === 'sensex'
                          ? 'text-slate-900 border-slate-900'
                          : 'text-slate-500 border-transparent hover:text-slate-800'
                      }`}
                    >
                      SENSEX
                    </button>
                  </>
                )}
                {carouselSlide === 1 && (
                  <>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={slide1Tab === 'banknifty'}
                      onClick={() => setSlide1Tab('banknifty')}
                      className={`pb-2 -mb-[11px] text-sm font-semibold transition-colors whitespace-nowrap border-b-2 ${
                        slide1Tab === 'banknifty'
                          ? 'text-slate-900 border-slate-900'
                          : 'text-slate-500 border-transparent hover:text-slate-800'
                      }`}
                    >
                      BANKNIFTY
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={slide1Tab === 'indiavix'}
                      onClick={() => setSlide1Tab('indiavix')}
                      className={`pb-2 -mb-[11px] text-sm font-semibold transition-colors whitespace-nowrap border-b-2 ${
                        slide1Tab === 'indiavix'
                          ? 'text-slate-900 border-slate-900'
                          : 'text-slate-500 border-transparent hover:text-slate-800'
                      }`}
                    >
                      INDIA VIX
                    </button>
                  </>
                )}
                {carouselSlide === 2 && (
                  <>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={slide2Tab === 'midcap'}
                      onClick={() => setSlide2Tab('midcap')}
                      className={`pb-2 -mb-[11px] text-sm font-semibold transition-colors whitespace-nowrap border-b-2 ${
                        slide2Tab === 'midcap'
                          ? 'text-slate-900 border-slate-900'
                          : 'text-slate-500 border-transparent hover:text-slate-800'
                      }`}
                    >
                      MIDCAP 100
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={slide2Tab === 'smallcap'}
                      onClick={() => setSlide2Tab('smallcap')}
                      className={`pb-2 -mb-[11px] text-sm font-semibold transition-colors whitespace-nowrap border-b-2 ${
                        slide2Tab === 'smallcap'
                          ? 'text-slate-900 border-slate-900'
                          : 'text-slate-500 border-transparent hover:text-slate-800'
                      }`}
                    >
                      SMALLCAP 100
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous index slide"
                  onClick={() =>
                    setCarouselSlide((prev) => (prev === 0 ? 2 : ((prev - 1) as 0 | 1 | 2)))
                  }
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next index slide"
                  onClick={() =>
                    setCarouselSlide((prev) => (prev === 2 ? 0 : ((prev + 1) as 0 | 1 | 2)))
                  }
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Active Index Quote + Sparkline */}
            <div className="py-3.5 sm:py-4 flex items-center justify-between gap-3 border-b border-slate-100">
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                  <span className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {formatNumberIN(activeIndex.price)}
                  </span>
                  <span
                    className={`text-xs sm:text-base font-semibold font-mono tabular-nums ${
                      activeIndex.change >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    ({formatSignedChange(activeIndex.change)})
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                  <span>{activeIndex.date}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatSignedChange(activeIndex.changePct)}%
                  </span>
                </div>
              </div>
              <div className="w-28 sm:w-44 shrink-0">
                <SparklineChart
                  data={activeIndex.series}
                  positive={activeIndex.change >= 0}
                  width={160}
                  height={54}
                />
              </div>
            </div>

            {/* Bottom Half of Indices Card: FII Cash / DII Cash / Breadth */}
            {carouselSlide === 0 && (
              <button
                type="button"
                onClick={() => onOpenExplore('fii_dii')}
                className="pt-4 w-full text-left flex items-center justify-between gap-4 group hover:bg-slate-50/70 -mx-2 px-2 pb-1 rounded-xl transition-colors"
              >
                <div className="min-w-[140px]">
                  <div className="text-sm font-semibold text-slate-800 group-hover:text-[#155EEF] transition-colors">
                    FII Cash
                  </div>
                  <div
                    className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 ${
                      latestFlow.fiiCashCr >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatCrores(latestFlow.fiiCashCr)}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{latestFlow.fullDate}</div>
                </div>
                <div className="flex-1 max-w-[230px]">
                  <FiiFlowBarChart days={fiiDiiHistory} metric="fiiCashCr" />
                </div>
              </button>
            )}

            {carouselSlide === 1 && (
              <button
                type="button"
                onClick={() => onOpenExplore('fii_dii')}
                className="pt-4 w-full text-left flex items-center justify-between gap-4 group hover:bg-slate-50/70 -mx-2 px-2 pb-1 rounded-xl transition-colors"
              >
                <div className="min-w-[140px]">
                  <div className="text-sm font-semibold text-slate-800 group-hover:text-[#155EEF] transition-colors">
                    DII Cash
                  </div>
                  <div
                    className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 ${
                      latestFlow.diiCashCr >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatCrores(latestFlow.diiCashCr, true)}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{latestFlow.fullDate}</div>
                </div>
                <div className="flex-1 max-w-[230px]">
                  <FiiFlowBarChart days={fiiDiiHistory} metric="diiCashCr" />
                </div>
              </button>
            )}

            {carouselSlide === 2 && (
              <div className="pt-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-800">Market Breadth</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {activeIndex.name} Constituents
                  </div>
                </div>
                <div className="flex-1 max-w-[240px]">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
                    <span className="text-emerald-700 font-semibold">
                      Adv {activeIndex.advances}
                    </span>
                    <span className="text-rose-700 font-semibold">
                      Dec {activeIndex.declines}
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-rose-100 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-600"
                      style={{
                        width: `${
                          activeIndex.advances + activeIndex.declines > 0
                            ? (activeIndex.advances /
                                (activeIndex.advances + activeIndex.declines)) *
                              100
                            : 50
                        }%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Carousel Pagination Dots */}
          <div className="flex items-center justify-center gap-2 mt-3">
            {([0, 1, 2] as const).map((idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Show market summary slide ${idx + 1}`}
                onClick={() => setCarouselSlide(idx)}
                className={`h-2 rounded-full transition-all ${
                  carouselSlide === idx ? 'w-5 bg-[#155EEF]' : 'w-2 bg-slate-300 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>
        </section>

        {/* Brahmastra AI Assistant Banner */}
        <section className="lg:col-span-5 flex flex-col">
          <div className="hidden lg:flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-slate-900">AI Market Analyst</h2>
            <span className="text-xs font-medium text-slate-500">Powered by Gemini</span>
          </div>

          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#081F4D] via-[#13469E] to-[#2374E1] text-white p-5 flex-1 flex flex-col justify-between shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-[72%]">
                <div className="text-xs font-medium text-amber-300 tracking-wide">
                  BRAHMASTRA INTELLIGENCE
                </div>
                <h3 className="text-lg sm:text-xl font-bold leading-snug text-balance">
                  Brahmastra AI Assistant
                </h3>
                <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
                  Instant thesis on NIFTY levels, FII/DII flows, sector rotation, and NSE stock scans.
                </p>
              </div>
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-amber-400/50 bg-[#07142B] shrink-0 shadow-md">
                <img
                  src="/assets/aistudio/10_ba6263f1.jpeg"
                  alt="BRAHMASTRA Crest"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <form onSubmit={handleAiFormSubmit} className="mt-5">
              <label htmlFor="home-ai-search" className="sr-only">
                Ask Brahmastra AI Assistant
              </label>
              <div className="flex items-center bg-white rounded-xl p-1.5 shadow-sm">
                <Search className="w-4 h-4 text-slate-400 ml-2.5 shrink-0" aria-hidden="true" />
                <input
                  id="home-ai-search"
                  type="text"
                  value={aiQuery}
                  onChange={(e) => setAiQuery(e.target.value)}
                  placeholder="Ask about NIFTY, FII flows, or any NSE stock..."
                  className="flex-1 min-w-0 px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Ask AI
                </button>
              </div>
            </form>

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-blue-100/90">
              <button
                type="button"
                onClick={() => onSubmitAiQuery('Why did FII sell ₹444 Cr while NIFTY gained 202 pts?')}
                className="hover:text-amber-200 underline underline-offset-2 text-left"
              >
                NIFTY vs FII divergence
              </button>
              <button
                type="button"
                onClick={() => onSubmitAiQuery('Which sectors show strongest momentum today?')}
                className="hover:text-amber-200 underline underline-offset-2 text-left"
              >
                Top sector momentum
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Client Calls & Information Block */}
      <section
        aria-label="Client Calls & Information Block"
        className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0F3D8A]/10 text-[#0F3D8A] flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 truncate">
                  Client Calls &amp; Information
                </h2>
                {isAuthenticated && clientLabel && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                    <UserCheck className="w-3 h-3" />
                    <span>{clientLabel}</span>
                  </span>
                )}
                {isAuthenticated && unreadCallsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-bold font-mono tabular-nums leading-none">
                    {unreadCallsCount} new
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate">
                Live Admin messages, market updates, and trade calls received in real time.
              </p>
            </div>
          </div>

          {!isAuthenticated ? (
            <button
              type="button"
              onClick={onOpenLogin ?? onOpenCalls}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Client Login (OTP)</span>
            </button>
          ) : (
            onOpenCalls && (
              <button
                type="button"
                onClick={onOpenCalls}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Open Inbox
              </button>
            )
          )}
        </div>

        {!isAuthenticated ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-xs text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#0F3D8A] shrink-0 mt-0.5" />
              <span>
                Sign in with your <strong>Client ID</strong>, <strong>Mobile Number &amp; OTP</strong> to view live Trade Calls and Admin Updates.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenLogin ?? onOpenCalls}
              className="text-[#155EEF] font-semibold hover:underline whitespace-nowrap shrink-0 text-left sm:text-right"
            >
              Verify with OTP →
            </button>
          </div>
        ) : recentCalls.length === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-xs text-slate-600 flex items-center justify-between gap-3">
            <span>No live calls or Admin messages yet. Incoming alerts appear here automatically.</span>
            {onOpenCalls && (
              <button
                type="button"
                onClick={onOpenCalls}
                className="text-[#155EEF] font-semibold hover:underline whitespace-nowrap shrink-0"
              >
                Go to Desk →
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {recentCalls.slice(0, 3).map((item) => {
              const isInfo = item.kind === 'info';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={onOpenCalls}
                  className="text-left rounded-xl border border-slate-200 hover:border-[#155EEF]/50 hover:bg-slate-50/70 p-3.5 transition-all flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          isInfo
                            ? 'bg-sky-50 text-sky-700 border border-sky-200'
                            : item.action === 'BUY'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {isInfo && <Info className="w-3 h-3" />}
                        {isInfo ? 'INFO' : item.action}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {formatCallTime(item.createdAt)}
                      </span>
                    </div>

                    <div className="text-sm font-bold text-slate-900 truncate">
                      {item.symbol}
                    </div>

                    {item.message && (
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {item.message}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500 truncate">
                      {item.blockName ?? 'Client Calls & Info Inbox'}
                    </span>
                    {!isInfo ? (
                      <span className="font-mono tabular-nums font-semibold text-slate-800 shrink-0">
                        Entry {formatINR(item.entryPrice)} · TGT {formatINR(item.targetPrice)}
                      </span>
                    ) : (
                      <span className="font-semibold text-[#0F3D8A] shrink-0">
                        {item.advisorName}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Explore Market 12-Tile Grid */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">Explore Market</h2>
          <button
            type="button"
            onClick={() => setExploreExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#155EEF] hover:text-[#0F46B8] min-h-[36px] px-2 rounded-lg transition-colors"
            aria-expanded={exploreExpanded}
          >
            <span>{exploreExpanded ? 'Less' : 'More'}</span>
            {exploreExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-6 gap-y-5 gap-x-2 sm:gap-x-4">
          {visibleTiles.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() => onOpenExplore(tile.id)}
              className="relative flex flex-col items-center text-center p-2 rounded-xl hover:bg-slate-50 active:scale-[0.98] transition-all min-h-[84px] group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF]"
            >
              {tile.isNew && (
                <span className="absolute top-1 right-1 sm:right-3 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md leading-none">
                  New
                </span>
              )}
              <div className="w-11 h-11 flex items-center justify-center mb-1.5 transition-transform group-hover:-translate-y-0.5">
                <ExploreTileIcon id={tile.id} />
              </div>
              <span className="text-xs font-medium text-slate-700 group-hover:text-slate-950 leading-tight">
                {tile.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Market Movers & Sector Pulse (Balanced Multi-Column Desktop Row) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-slate-900">Market Movers</h2>
            <button
              type="button"
              onClick={() => onOpenExplore('trending_stocks')}
              className="text-xs font-semibold text-[#155EEF] hover:text-[#0F46B8]"
            >
              All Stocks
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <div className="text-xs font-semibold text-emerald-700 mb-2 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Top Gainers</span>
              </div>
              <div className="divide-y divide-slate-100">
                {topGainers.map((stock) => (
                  <button
                    key={stock.symbol}
                    type="button"
                    onClick={() => onSelectStock(stock)}
                    className="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 px-1.5 -mx-1.5 rounded-lg transition-colors"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-sm font-semibold text-slate-900">{stock.symbol}</div>
                      <div className="text-xs text-slate-500 truncate">{stock.sector}</div>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div className="text-sm font-semibold text-slate-900">
                        {formatINR(stock.price)}
                      </div>
                      <div className="text-xs font-medium text-emerald-600">
                        {formatSignedChange(stock.changePct)}%
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-rose-700 mb-2 flex items-center gap-1.5">
                <TrendingDown className="w-3.5 h-3.5" />
                <span>Top Losers</span>
              </div>
              <div className="divide-y divide-slate-100">
                {topLosers.map((stock) => (
                  <button
                    key={stock.symbol}
                    type="button"
                    onClick={() => onSelectStock(stock)}
                    className="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 px-1.5 -mx-1.5 rounded-lg transition-colors"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-sm font-semibold text-slate-900">{stock.symbol}</div>
                      <div className="text-xs text-slate-500 truncate">{stock.sector}</div>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div className="text-sm font-semibold text-slate-900">
                        {formatINR(stock.price)}
                      </div>
                      <div className="text-xs font-medium text-rose-600">
                        {formatSignedChange(stock.changePct)}%
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-slate-900">Sector Momentum</h2>
            <button
              type="button"
              onClick={() => onOpenExplore('sectors')}
              className="text-xs font-semibold text-[#155EEF] hover:text-[#0F46B8]"
            >
              All Sectors
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {sectors.slice(0, 5).map((sector) => {
              const isPos = sector.change1D >= 0;
              return (
                <button
                  key={sector.id}
                  type="button"
                  onClick={() => onOpenExplore('sectors')}
                  className="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 px-1.5 -mx-1.5 rounded-lg transition-colors"
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {sector.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {sector.advances} Adv / {sector.declines} Dec · Top: {sector.topStock}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-semibold font-mono tabular-nums shrink-0 ${
                      isPos ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatSignedChange(sector.change1D)}%
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
