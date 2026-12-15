import React, { useMemo, useState } from 'react';
import { Bookmark, SlidersHorizontal } from 'lucide-react';
import { SCAN_PRESETS, STOCKS_DATA } from '../data/marketData';
import type { ScanPresetId, StockItem } from '../types/market';
import { filterStocks, formatINR, formatSignedChange, sortStocks } from '../utils/marketLogic';

interface AnalyticsViewProps {
  stocks?: StockItem[];
  watchlist: string[];
  onSelectStock: (stock: StockItem) => void;
  onToggleWatch: (symbol: string) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  stocks = STOCKS_DATA,
  watchlist,
  onSelectStock,
  onToggleWatch,
}) => {
  const [activeScan, setActiveScan] = useState<ScanPresetId>('rsi_momentum');
  const [sectorFilter, setSectorFilter] = useState<string>('All');

  const sectors = useMemo(() => {
    const uniq = Array.from(new Set(stocks.map((s) => s.sector)));
    return ['All', ...uniq];
  }, [stocks]);

  const matchedStocks = useMemo(() => {
    const list = filterStocks(stocks, {
      scanId: activeScan,
      sector: sectorFilter,
    });
    return sortStocks(list, 'changePct', 'desc');
  }, [stocks, activeScan, sectorFilter]);

  const activePreset = SCAN_PRESETS.find((p) => p.id === activeScan) ?? SCAN_PRESETS[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Stock Scans & Analytics</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Run technical, delivery, and fundamental screeners across NSE leaders.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-slate-500" />
          <label htmlFor="analytics-sector-select" className="sr-only">
            Filter by sector
          </label>
          <select
            id="analytics-sector-select"
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-[#155EEF]"
          >
            {sectors.map((sec) => (
              <option key={sec} value={sec}>
                {sec === 'All' ? 'All Sectors' : sec}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Scan Preset Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {SCAN_PRESETS.map((preset) => {
          const isActive = preset.id === activeScan;
          const count = filterStocks(stocks, {
            scanId: preset.id,
            sector: sectorFilter,
          }).length;

          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setActiveScan(preset.id)}
              className={`p-4 rounded-2xl border text-left transition-all ${
                isActive
                  ? 'bg-[#0F3D8A] text-white border-[#0F3D8A] shadow-sm'
                  : 'bg-white text-slate-900 border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className={isActive ? 'text-amber-300 font-semibold' : 'text-slate-500 font-semibold'}>
                  {preset.category}
                </span>
                <span className={`font-mono tabular-nums ${isActive ? 'text-blue-100' : 'text-slate-500'}`}>
                  {count} matches
                </span>
              </div>
              <div className="text-sm font-bold mt-1">{preset.title}</div>
              <div className={`text-xs mt-1 ${isActive ? 'text-blue-100/90' : 'text-slate-500'}`}>
                {preset.ruleSummary}
              </div>
            </button>
          );
        })}
      </div>

      {/* Results Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">{activePreset.title}</h3>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {matchedStocks.length} qualifying stocks
          </span>
        </div>

        {matchedStocks.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm text-slate-500">No stocks in {sectorFilter} match this scan.</p>
            <button
              type="button"
              onClick={() => setSectorFilter('All')}
              className="text-xs font-semibold text-[#155EEF] hover:underline"
            >
              Reset Sector Filter
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Stock</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Price</th>
                  <th className="py-2.5 px-3 font-semibold text-right">1D %</th>
                  <th className="py-2.5 px-3 font-semibold text-right">RSI (14)</th>
                  <th className="py-2.5 px-3 font-semibold text-right hidden sm:table-cell">Delivery %</th>
                  <th className="py-2.5 px-3 font-semibold text-right hidden sm:table-cell">ROE %</th>
                  <th className="py-2.5 px-3 font-semibold text-right hidden md:table-cell">P/E</th>
                  <th className="py-2.5 pl-3 font-semibold text-right">Watch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {matchedStocks.map((stock) => {
                  const watched = watchlist.includes(stock.symbol);
                  const isPos = stock.changePct >= 0;
                  return (
                    <tr key={stock.symbol} className="hover:bg-slate-50">
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() => onSelectStock(stock)}
                          className="text-left group"
                        >
                          <div className="text-sm font-semibold text-slate-900 group-hover:text-[#155EEF]">
                            {stock.symbol}
                          </div>
                          <div className="text-xs text-slate-500">{stock.sector}</div>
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
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold text-slate-800">
                        {stock.rsi.toFixed(1)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700 hidden sm:table-cell">
                        {stock.deliveryPct.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700 hidden sm:table-cell">
                        {stock.roe.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700 hidden md:table-cell">
                        {stock.pe.toFixed(1)}x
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
    </div>
  );
};
