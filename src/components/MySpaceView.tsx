import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { STOCKS_DATA } from '../data/marketData';
import type { StockItem } from '../types/market';
import {
  calculateWatchlistSummary,
  formatINR,
  formatSignedChange,
  NOTES_STORAGE_KEY,
} from '../utils/marketLogic';

interface MySpaceViewProps {
  stocks?: StockItem[];
  watchlist: string[];
  onSelectStock: (stock: StockItem) => void;
  onToggleWatch: (symbol: string) => void;
}

export const MySpaceView: React.FC<MySpaceViewProps> = ({
  stocks = STOCKS_DATA,
  watchlist,
  onSelectStock,
  onToggleWatch,
}) => {
  const [selectedAdd, setSelectedAdd] = useState<string>('');
  const [notes, setNotes] = useState<string>(() => {
    try {
      return window.localStorage.getItem(NOTES_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(NOTES_STORAGE_KEY, notes);
    } catch {
      // Ignore storage errors
    }
  }, [notes]);

  const watchedStocks = useMemo(
    () =>
      watchlist
        .map((sym) => stocks.find((s) => s.symbol === sym))
        .filter((s): s is StockItem => Boolean(s)),
    [stocks, watchlist],
  );

  const availableToAdd = useMemo(
    () => stocks.filter((s) => !watchlist.includes(s.symbol)),
    [stocks, watchlist],
  );

  const summary = useMemo(
    () => calculateWatchlistSummary(watchlist, stocks),
    [stocks, watchlist],
  );

  const handleAddStock = (e: React.FormEvent) => {
    e.preventDefault();
    const target = selectedAdd || availableToAdd[0]?.symbol;
    if (!target) return;
    onToggleWatch(target);
    setSelectedAdd('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Brahmastra Watchlist</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Track your priority NSE stocks and personal research notes across sessions.
          </p>
        </div>

        {availableToAdd.length > 0 && (
          <form onSubmit={handleAddStock} className="flex items-center gap-2">
            <label htmlFor="add-watchlist-select" className="sr-only">
              Select stock to add to watchlist
            </label>
            <select
              id="add-watchlist-select"
              value={selectedAdd || availableToAdd[0].symbol}
              onChange={(e) => setSelectedAdd(e.target.value)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-[#155EEF]"
            >
              {availableToAdd.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Stock</span>
            </button>
          </form>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
          <div className="text-xs text-slate-500">Tracked Stocks</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.count}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
          <div className="text-xs text-slate-500">Advancing</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 mt-1">
            {summary.gainersCount}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
          <div className="text-xs text-slate-500">Declining</div>
          <div className="text-xl font-bold font-mono tabular-nums text-rose-600 mt-1">
            {summary.losersCount}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
          <div className="text-xs text-slate-500">Avg Move</div>
          <div
            className={`text-xl font-bold font-mono tabular-nums mt-1 ${
              summary.avgChangePct >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {formatSignedChange(summary.avgChangePct)}%
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 p-5">
          <h3 className="text-base font-bold text-slate-900 mb-3">Saved Stocks</h3>

          {watchedStocks.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Your watchlist is empty. Select a stock above or click the bookmark icon anywhere in Market or Analytics.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {watchedStocks.map((stock) => {
                const isPos = stock.changePct >= 0;
                return (
                  <div
                    key={stock.symbol}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectStock(stock)}
                      className="text-left min-w-0 flex-1 group"
                    >
                      <div className="text-sm font-bold text-slate-900 group-hover:text-[#155EEF]">
                        {stock.symbol}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {stock.name} · {stock.sector}
                      </div>
                    </button>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-sm font-semibold text-slate-900">
                        {formatINR(stock.price)}
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          isPos ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatSignedChange(stock.change)} ({formatSignedChange(stock.changePct)}%)
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleWatch(stock.symbol)}
                      aria-label={`Remove ${stock.symbol} from watchlist`}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="brahmastra-research-notes" className="text-base font-bold text-slate-900">
                Trading Journal
              </label>
              {savedNotice && <span className="text-xs text-emerald-700 font-medium">Saved</span>}
            </div>
            <textarea
              id="brahmastra-research-notes"
              rows={7}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setSavedNotice(true);
              }}
              placeholder="Write your support levels, entry thesis, or earnings reminders here..."
              className="w-full p-3 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF] resize-y"
            />
          </div>
          <p className="text-xs text-slate-500">
            Watchlist and notes are stored locally on this device.
          </p>
        </section>
      </div>
    </div>
  );
};
