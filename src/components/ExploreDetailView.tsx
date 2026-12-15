import React, { useMemo, useState } from 'react';
import { ArrowLeft, Bookmark, Search, Sparkles } from 'lucide-react';
import {
  BRAHMASTRA_INSIGHTS,
  BULK_BLOCK_DEALS,
  FII_DII_HISTORY,
  INDICES_DATA,
  INVESTMENT_CASES,
  IPO_LIST,
  NEWS_ITEMS,
  QUARTERLY_RESULTS,
  SECTORS_LIST,
  SME_STOCKS,
  STOCKS_DATA,
  SUPERSTAR_INVESTORS,
} from '../data/marketData';
import type {
  ExploreModuleId,
  IndexQuote,
  InstitutionalFlowDay,
  SectorItem,
  StockItem,
} from '../types/market';
import {
  filterStocks,
  formatCrores,
  formatINR,
  formatNumberIN,
  formatSignedChange,
  sortStocks,
  type StockFilterTab,
} from '../utils/marketLogic';
import { FiiFlowBarChart, SparklineChart } from './Charts';

interface ExploreDetailViewProps {
  moduleId: ExploreModuleId;
  indices?: IndexQuote[];
  stocks?: StockItem[];
  fiiDiiHistory?: InstitutionalFlowDay[];
  sectors?: SectorItem[];
  watchlist: string[];
  onBack: () => void;
  onSelectStock: (stock: StockItem) => void;
  onToggleWatch: (symbol: string) => void;
  onAskAi: (prompt: string) => void;
}

const MODULE_TITLES: Record<ExploreModuleId, string> = {
  indices: 'Indian & Sectoral Indices',
  investment_cases: 'Investment Cases',
  trending_stocks: 'Trending Stocks & Movers',
  news_updates: 'News & Market Updates',
  results: 'Quarterly Corporate Results',
  deals: 'Bulk & Block Deals',
  fii_dii: 'FII / DII Institutional Activity',
  sectors: 'Sector Performance',
  insights: 'Brahmastra Research Insights',
  ipo: 'IPO Tracker (Mainboard & SME)',
  investors: 'Superstar Investors',
  sme_zone: 'SME Zone (NSE Emerge & BSE SME)',
};

export const ExploreDetailView: React.FC<ExploreDetailViewProps> = ({
  moduleId,
  indices = INDICES_DATA,
  stocks = STOCKS_DATA,
  fiiDiiHistory = FII_DII_HISTORY,
  sectors = SECTORS_LIST,
  watchlist,
  onBack,
  onSelectStock,
  onToggleWatch,
  onAskAi,
}) => {
  const [search, setSearch] = useState('');
  const [stockTab, setStockTab] = useState<StockFilterTab>('all');
  const [newsCat, setNewsCat] = useState<'All' | 'Markets' | 'Corporate' | 'Policy'>('All');
  const [resultVerdict, setResultVerdict] = useState<'All' | 'Beat' | 'In-Line' | 'Miss'>('All');
  const [dealAction, setDealAction] = useState<'All' | 'Buy' | 'Sell'>('All');
  const [ipoStatus, setIpoStatus] = useState<'All' | 'Open' | 'Upcoming' | 'Listed'>('All');

  const filteredStocks = useMemo(() => {
    const filtered = filterStocks(stocks, { search, filterTab: stockTab });
    return sortStocks(filtered, stockTab === 'losers' ? 'changePct' : 'changePct', stockTab === 'losers' ? 'asc' : 'desc');
  }, [stocks, search, stockTab]);

  const openStockBySymbol = (symbol: string) => {
    const match = stocks.find((s) => s.symbol === symbol);
    if (match) onSelectStock(match);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-slate-950 hover:bg-slate-50 text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            {MODULE_TITLES[moduleId]}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onAskAi(`Summarize key trends and opportunities in ${MODULE_TITLES[moduleId]}`)}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          <span>Analyze with AI</span>
        </button>
      </div>

      {/* 1. INDICES */}
      {moduleId === 'indices' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {indices.map((idx) => {
            const isPos = idx.change >= 0;
            return (
              <div
                key={idx.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-xs text-slate-500">
                    {idx.exchange} · {idx.date}
                  </div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">{idx.name}</div>
                  <div className="flex items-baseline gap-2 mt-2 font-mono tabular-nums">
                    <span className="text-xl font-bold text-slate-900">
                      {formatNumberIN(idx.price)}
                    </span>
                    <span className={`text-sm font-semibold ${isPos ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {formatSignedChange(idx.change)} ({formatSignedChange(idx.changePct)}%)
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-2 font-mono tabular-nums">
                    O: {formatNumberIN(idx.open)} · H: {formatNumberIN(idx.high)} · L: {formatNumberIN(idx.low)}
                  </div>
                </div>
                <div className="w-32 shrink-0">
                  <SparklineChart data={idx.series} positive={isPos} width={128} height={50} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 2. TRENDING STOCKS */}
      {moduleId === 'trending_stocks' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'gainers', label: 'Gainers' },
                  { id: 'losers', label: 'Losers' },
                  { id: 'volume', label: 'Volume Shockers' },
                  { id: 'delivery', label: 'High Delivery' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStockTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    stockTab === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter symbol or sector..."
                aria-label="Filter stocks"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
              />
            </div>
          </div>

          {filteredStocks.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No stocks matched your current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-4 font-semibold">Stock</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Price</th>
                    <th className="py-2.5 px-3 font-semibold text-right">1D Change</th>
                    <th className="py-2.5 px-3 font-semibold text-right hidden md:table-cell">Delivery</th>
                    <th className="py-2.5 px-3 font-semibold text-right hidden md:table-cell">Vol Surge</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Watch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStocks.map((stock) => {
                    const isPos = stock.change >= 0;
                    const watched = watchlist.includes(stock.symbol);
                    return (
                      <tr key={stock.symbol} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 pr-4">
                          <button
                            type="button"
                            onClick={() => onSelectStock(stock)}
                            className="text-left group"
                          >
                            <div className="text-sm font-semibold text-slate-900 group-hover:text-[#155EEF]">
                              {stock.symbol}
                            </div>
                            <div className="text-xs text-slate-500">
                              {stock.name} · {stock.sector}
                            </div>
                          </button>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-sm font-semibold text-slate-900">
                          {formatINR(stock.price)}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums text-sm font-semibold ${
                            isPos ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {formatSignedChange(stock.changePct)}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700 hidden md:table-cell">
                          {stock.deliveryPct.toFixed(1)}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700 hidden md:table-cell">
                          {stock.volumeRatio.toFixed(2)}x
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => onToggleWatch(stock.symbol)}
                            aria-label={`${watched ? 'Remove' : 'Add'} ${stock.symbol} watchlist`}
                            className="p-2 rounded-lg hover:bg-slate-100 inline-flex items-center justify-center"
                          >
                            <Bookmark
                              className={`w-4 h-4 ${
                                watched ? 'fill-amber-500 text-amber-600' : 'text-slate-400'
                              }`}
                            />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 3. INVESTMENT CASES */}
      {moduleId === 'investment_cases' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {INVESTMENT_CASES.map((ic) => (
            <div
              key={ic.id}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="text-xs text-slate-500">
                  {ic.horizon} · {ic.risk} Risk · {ic.stocksCount} Stocks
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">{ic.title}</h3>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">{ic.thesis}</p>
              </div>
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-slate-500">3Y CAGR: <strong className="text-emerald-700">+{ic.cagr3Y}%</strong></span>
                  <span className="text-slate-500">Min: <strong className="text-slate-900">{formatINR(ic.minInvest, 0)}</strong></span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ic.constituents.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => openStockBySymbol(sym)}
                      className="text-xs font-semibold text-[#155EEF] hover:underline"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4. NEWS & UPDATES */}
      {moduleId === 'news_updates' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            {(['All', 'Markets', 'Corporate', 'Policy'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setNewsCat(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  newsCat === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="divide-y divide-slate-100">
            {NEWS_ITEMS.filter((n) => newsCat === 'All' || n.category === newsCat).map((news) => (
              <article key={news.id} className="py-4 first:pt-1 last:pb-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">{news.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{news.timestamp}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      news.impact === 'Positive'
                        ? 'text-emerald-700 font-semibold'
                        : news.impact === 'Negative'
                          ? 'text-rose-700 font-semibold'
                          : 'text-slate-600'
                    }
                  >
                    {news.impact} Impact
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">{news.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{news.summary}</p>
                {news.relatedSymbol && (
                  <button
                    type="button"
                    onClick={() => openStockBySymbol(news.relatedSymbol!)}
                    className="text-xs font-semibold text-[#155EEF] hover:underline pt-1"
                  >
                    View {news.relatedSymbol} Quote →
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}

      {/* 5. RESULTS */}
      {moduleId === 'results' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            {(['All', 'Beat', 'In-Line', 'Miss'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setResultVerdict(v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  resultVerdict === v ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Company</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Revenue (Cr.)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Rev YoY</th>
                  <th className="py-2.5 px-3 font-semibold text-right">PAT (Cr.)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">PAT YoY</th>
                  <th className="py-2.5 pl-3 font-semibold text-right">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {QUARTERLY_RESULTS.filter(
                  (r) => resultVerdict === 'All' || r.verdict === resultVerdict,
                ).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        onClick={() => openStockBySymbol(r.symbol)}
                        className="text-left hover:text-[#155EEF]"
                      >
                        <div className="text-sm font-semibold text-slate-900">{r.symbol}</div>
                        <div className="text-xs text-slate-500">{r.quarter} · {r.company}</div>
                      </button>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-sm text-slate-800">
                      {formatNumberIN(r.revenueCr, 0)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums text-sm font-semibold ${
                        r.revenueYoY >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatSignedChange(r.revenueYoY)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-sm text-slate-800">
                      {formatNumberIN(r.patCr, 0)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums text-sm font-semibold ${
                        r.patYoY >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatSignedChange(r.patYoY)}%
                    </td>
                    <td className="py-3 pl-3 text-right text-xs font-semibold">
                      <span
                        className={
                          r.verdict === 'Beat'
                            ? 'text-emerald-700'
                            : r.verdict === 'Miss'
                              ? 'text-rose-700'
                              : 'text-slate-600'
                        }
                      >
                        {r.verdict}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. DEALS */}
      {moduleId === 'deals' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            {(['All', 'Buy', 'Sell'] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setDealAction(a)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  dealAction === a ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {a}
              </button>
            ))}
          </div>
          <div className="divide-y divide-slate-100">
            {BULK_BLOCK_DEALS.filter((d) => dealAction === 'All' || d.action === dealAction).map(
              (deal) => (
                <div
                  key={deal.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openStockBySymbol(deal.symbol)}
                        className="text-sm font-bold text-[#155EEF] hover:underline"
                      >
                        {deal.symbol}
                      </button>
                      <span className="text-xs text-slate-500">
                        {deal.dealType} Deal · {deal.date}
                      </span>
                    </div>
                    <div className="text-xs text-slate-700 mt-0.5">{deal.client}</div>
                  </div>
                  <div className="font-mono tabular-nums text-left sm:text-right">
                    <div
                      className={`text-sm font-bold ${
                        deal.action === 'Buy' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {deal.action} · {formatCrores(deal.valueCr)}
                    </div>
                    <div className="text-xs text-slate-500">
                      {deal.quantityLakhs.toFixed(1)}L shares @ {formatINR(deal.price)}
                    </div>
                  </div>
                </div>
              ),
            )}
          </div>
        </div>
      )}

      {/* 7. FII / DII ACTIVITY */}
      {moduleId === 'fii_dii' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
              <div className="text-sm font-bold text-slate-900">FII Cash Flow (Live Daily)</div>
              <FiiFlowBarChart days={fiiDiiHistory} metric="fiiCashCr" />
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
              <div className="text-sm font-bold text-slate-900">DII Cash Flow (Live Daily)</div>
              <FiiFlowBarChart days={fiiDiiHistory} metric="diiCashCr" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Date</th>
                  <th className="py-2.5 px-3 font-semibold text-right">FII Cash</th>
                  <th className="py-2.5 px-3 font-semibold text-right">DII Cash</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Net Institutional</th>
                  <th className="py-2.5 px-3 font-semibold text-right">FII Idx Fut</th>
                  <th className="py-2.5 px-3 font-semibold text-right hidden sm:table-cell">FII Idx Opt</th>
                  <th className="py-2.5 pl-3 font-semibold text-right hidden md:table-cell">FII Stk Fut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-sm">
                {[...fiiDiiHistory].reverse().map((row) => {
                  const net = row.fiiCashCr + row.diiCashCr;
                  return (
                    <tr key={row.fullDate} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-sans text-slate-900 font-medium whitespace-nowrap">
                        {row.fullDate}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-semibold ${
                          row.fiiCashCr >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatCrores(row.fiiCashCr, true)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-semibold ${
                          row.diiCashCr >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatCrores(row.diiCashCr, true)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-semibold ${
                          net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatCrores(net, true)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right ${
                          row.fiiFuturesCr >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatCrores(row.fiiFuturesCr, true)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right hidden sm:table-cell ${
                          (row.fiiIdxOptCr ?? 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {typeof row.fiiIdxOptCr === 'number' ? formatCrores(row.fiiIdxOptCr, true) : '—'}
                      </td>
                      <td
                        className={`py-3 pl-3 text-right hidden md:table-cell ${
                          (row.fiiStkFutCr ?? 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {typeof row.fiiStkFutCr === 'number' ? formatCrores(row.fiiStkFutCr, true) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 8. SECTORS */}
      {moduleId === 'sectors' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-semibold">Sector</th>
                <th className="py-2.5 px-3 font-semibold text-right">1D %</th>
                <th className="py-2.5 px-3 font-semibold text-right">1W %</th>
                <th className="py-2.5 px-3 font-semibold text-right">1M %</th>
                <th className="py-2.5 px-3 font-semibold text-right">Adv / Dec</th>
                <th className="py-2.5 pl-3 font-semibold text-right">Leader</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sectors.map((sec) => (
                <tr key={sec.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-4 text-sm font-semibold text-slate-900">{sec.name}</td>
                  <td
                    className={`py-3 px-3 text-right font-mono tabular-nums text-sm font-semibold ${
                      sec.change1D >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatSignedChange(sec.change1D)}%
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono tabular-nums text-sm ${
                      sec.change1W >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatSignedChange(sec.change1W)}%
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono tabular-nums text-sm ${
                      sec.change1M >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatSignedChange(sec.change1M)}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                    {sec.advances} / {sec.declines}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => openStockBySymbol(sec.topStock)}
                      className="text-xs font-semibold text-[#155EEF] hover:underline"
                    >
                      {sec.topStock}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 9. BRAHMASTRA INSIGHTS */}
      {moduleId === 'insights' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {BRAHMASTRA_INSIGHTS.map((ins) => (
            <article
              key={ins.id}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">{ins.author}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ins.readTime}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ins.date}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1.5">{ins.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                  {ins.keyTakeaway}
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <span
                  className={`font-semibold ${
                    ins.stance === 'Bullish'
                      ? 'text-emerald-700'
                      : ins.stance === 'Cautious'
                        ? 'text-rose-700'
                        : 'text-amber-700'
                  }`}
                >
                  Stance: {ins.stance}
                </span>
                <div className="flex items-center gap-2">
                  {ins.symbols.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => openStockBySymbol(sym)}
                      className="font-semibold text-[#155EEF] hover:underline"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* 10. IPO */}
      {moduleId === 'ipo' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            {(['All', 'Open', 'Upcoming', 'Listed'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setIpoStatus(status)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  ipoStatus === status ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {IPO_LIST.filter((i) => ipoStatus === 'All' || i.status === ipoStatus).map((ipo) => (
              <div
                key={ipo.id}
                className="p-4 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{ipo.board} · {ipo.dates}</span>
                    <span
                      className={`font-semibold ${
                        ipo.status === 'Open'
                          ? 'text-emerald-700'
                          : ipo.status === 'Upcoming'
                            ? 'text-amber-700'
                            : 'text-slate-700'
                      }`}
                    >
                      {ipo.status}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 mt-1">
                    {ipo.company}
                  </h3>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums pt-2 border-t border-slate-100">
                  <div>
                    <div className="text-slate-500 font-sans">Price Band</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{ipo.priceBand}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-sans">Subscription</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {ipo.subscriptionX > 0 ? `${ipo.subscriptionX}x` : 'Pending'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-sans">Est. GMP</div>
                    <div className="font-semibold text-emerald-700 mt-0.5">+{ipo.gmpPct}%</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 11. SUPERSTAR INVESTORS */}
      {moduleId === 'investors' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SUPERSTAR_INVESTORS.map((inv) => (
            <div
              key={inv.id}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{inv.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{inv.style}</p>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-sm font-bold text-slate-900">
                    {formatCrores(inv.netWorthCr)}
                  </div>
                  <div className="text-xs text-slate-500">{inv.holdingsCount} Holdings</div>
                </div>
              </div>
              <p className="text-xs text-slate-600">{inv.latestMove}</p>
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <div className="text-xs font-semibold text-slate-500">Top Holdings</div>
                <div className="flex flex-wrap gap-3">
                  {inv.topHoldings.map((h) => (
                    <button
                      key={h.symbol}
                      type="button"
                      onClick={() => openStockBySymbol(h.symbol)}
                      className="text-xs font-mono tabular-nums text-[#155EEF] hover:underline font-semibold"
                    >
                      {h.symbol} ({h.stakePct}%)
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 12. SME ZONE */}
      {moduleId === 'sme_zone' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-semibold">SME Company</th>
                <th className="py-2.5 px-3 font-semibold text-right">Price</th>
                <th className="py-2.5 px-3 font-semibold text-right">1D %</th>
                <th className="py-2.5 px-3 font-semibold text-right">MCap (Cr.)</th>
                <th className="py-2.5 px-3 font-semibold text-right">P/E</th>
                <th className="py-2.5 pl-3 font-semibold text-right">ROE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {SME_STOCKS.map((sme) => (
                <tr key={sme.symbol} className="hover:bg-slate-50">
                  <td className="py-3 pr-4">
                    <div className="text-sm font-semibold text-slate-900">{sme.symbol}</div>
                    <div className="text-xs text-slate-500">
                      {sme.name} · {sme.exchange}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-sm font-semibold text-slate-900">
                    {formatINR(sme.price)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono tabular-nums text-sm font-semibold ${
                      sme.changePct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatSignedChange(sme.changePct)}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-sm text-slate-700">
                    {formatNumberIN(sme.marketCapCr, 0)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                    {sme.pe.toFixed(1)}x
                  </td>
                  <td className="py-3 pl-3 text-right font-mono tabular-nums text-xs text-slate-700">
                    {sme.roe.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
