import React, { useEffect } from 'react';
import { Bookmark, Sparkles, TrendingDown, TrendingUp, X } from 'lucide-react';
import type { StockItem } from '../types/market';
import { formatCrores, formatINR, formatSignedChange } from '../utils/marketLogic';
import { SparklineChart } from './Charts';

interface StockDetailModalProps {
  stock: StockItem | null;
  isWatched: boolean;
  onToggleWatch: (symbol: string) => void;
  onAskAi: (prompt: string) => void;
  onClose: () => void;
}

export const StockDetailModal: React.FC<StockDetailModalProps> = ({
  stock,
  isWatched,
  onToggleWatch,
  onAskAi,
  onClose,
}) => {
  useEffect(() => {
    if (!stock) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [stock, onClose]);

  if (!stock) return null;

  const isPositive = stock.change >= 0;
  const rangeSpan = stock.high52W - stock.low52W || 1;
  const rangePct = Math.min(100, Math.max(0, ((stock.price - stock.low52W) / rangeSpan) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>NSE</span>
              <span aria-hidden="true">·</span>
              <span>{stock.sector}</span>
            </div>
            <h2 id="stock-detail-title" className="text-lg font-bold text-slate-900 truncate mt-0.5">
              {stock.symbol} — {stock.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${stock.symbol} details`}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {formatINR(stock.price)}
              </div>
              <div
                className={`mt-1 inline-flex items-center gap-1.5 text-sm font-medium font-mono tabular-nums ${
                  isPositive ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {isPositive ? (
                  <TrendingUp className="w-4 h-4" />
                ) : (
                  <TrendingDown className="w-4 h-4" />
                )}
                <span>
                  {formatSignedChange(stock.change)} ({formatSignedChange(stock.changePct)}%)
                </span>
              </div>
            </div>
            <div className="w-40 shrink-0">
              <SparklineChart data={stock.series} positive={isPositive} width={160} height={60} />
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">{stock.about}</p>

          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5 font-mono tabular-nums">
              <span>52W Low: {formatINR(stock.low52W)}</span>
              <span>52W High: {formatINR(stock.high52W)}</span>
            </div>
            <div className="relative h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 rounded-full"
                style={{ width: `${rangePct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-xs text-slate-500">Market Cap</div>
              <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {formatCrores(stock.marketCapCr)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-xs text-slate-500">P/E Ratio</div>
              <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {stock.pe.toFixed(1)}x
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-xs text-slate-500">ROE</div>
              <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {stock.roe.toFixed(1)}%
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-xs text-slate-500">14D RSI</div>
              <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {stock.rsi.toFixed(1)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-xs text-slate-500">Delivery %</div>
              <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {stock.deliveryPct.toFixed(1)}%
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-xs text-slate-500">Volume Surge</div>
              <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {stock.volumeRatio.toFixed(2)}x
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 px-5 py-4 border-t border-slate-100 bg-slate-50/70">
          <button
            type="button"
            onClick={() => onToggleWatch(stock.symbol)}
            className={`flex-1 min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              isWatched
                ? 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                : 'bg-white text-slate-900 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isWatched ? 'fill-amber-500 text-amber-600' : ''}`} />
            <span>{isWatched ? 'In My Watchlist' : 'Add to Watchlist'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onAskAi(`Provide a technical & fundamental overview of ${stock.symbol} (${stock.name}) at ₹${stock.price} with RSI ${stock.rsi} and P/E ${stock.pe}.`);
            }}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-[#155EEF] text-white hover:bg-[#1049BE] flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>Ask Brahmastra AI</span>
          </button>
        </div>
      </div>
    </div>
  );
};
