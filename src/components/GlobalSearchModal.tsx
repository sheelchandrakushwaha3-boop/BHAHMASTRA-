import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { INDICES_DATA, STOCKS_DATA } from '../data/marketData';
import type { IndexQuote, StockItem } from '../types/market';
import { formatINR, formatNumberIN, formatSignedChange } from '../utils/marketLogic';

interface GlobalSearchModalProps {
  open: boolean;
  indices?: IndexQuote[];
  stocks?: StockItem[];
  onClose: () => void;
  onSelectStock: (stock: StockItem) => void;
  onOpenIndices: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  indices = INDICES_DATA,
  stocks = STOCKS_DATA,
  onClose,
  onSelectStock,
  onOpenIndices,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const matchedStocks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return stocks.slice(0, 6);
    return stocks.filter((s) =>
      `${s.symbol} ${s.name} ${s.sector}`.toLowerCase().includes(q),
    );
  }, [stocks, query]);

  const matchedIndices = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return indices.slice(0, 2);
    return indices.filter((i) =>
      `${i.symbol} ${i.name}`.toLowerCase().includes(q),
    );
  }, [indices, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 backdrop-blur-[2px] pt-16 px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Search NSE stocks and indices"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stocks (RELIANCE, TCS, HAL) or indices..."
            aria-label="Search stocks or indices"
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-3 space-y-4">
          {matchedIndices.length > 0 && (
            <div>
              <div className="px-2 text-xs font-semibold text-slate-500 mb-1">Indices</div>
              <div className="divide-y divide-slate-100">
                {matchedIndices.map((idx) => (
                  <button
                    key={idx.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenIndices();
                    }}
                    className="w-full px-2 py-2.5 flex items-center justify-between hover:bg-slate-50 rounded-xl text-left"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">{idx.name}</div>
                      <div className="text-xs text-slate-500">{idx.exchange}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-semibold text-slate-900">
                        {formatNumberIN(idx.price)}
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          idx.changePct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatSignedChange(idx.changePct)}%
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="px-2 text-xs font-semibold text-slate-500 mb-1">Stocks</div>
            {matchedStocks.length === 0 ? (
              <div className="px-2 py-6 text-center text-sm text-slate-500">
                No matching stocks found for "{query}".
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {matchedStocks.map((stock) => (
                  <button
                    key={stock.symbol}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectStock(stock);
                    }}
                    className="w-full px-2 py-2.5 flex items-center justify-between hover:bg-slate-50 rounded-xl text-left"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">{stock.symbol}</div>
                      <div className="text-xs text-slate-500">
                        {stock.name} · {stock.sector}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-semibold text-slate-900">
                        {formatINR(stock.price)}
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          stock.changePct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatSignedChange(stock.changePct)}%
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
