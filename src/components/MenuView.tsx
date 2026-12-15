import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { ExploreModuleId, MainTab } from '../types/market';
import { EXPLORE_TILES } from './MarketOverview';
import { ExploreTileIcon } from './ExploreIcons';

interface MenuViewProps {
  onOpenExplore: (id: ExploreModuleId) => void;
  onNavigateTab: (tab: MainTab) => void;
}

export const MenuView: React.FC<MenuViewProps> = ({
  onOpenExplore,
  onNavigateTab,
}) => {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 flex items-center gap-4">
        <div className="w-16 h-16 rounded-2xl overflow-hidden border border-amber-400/50 bg-[#07142B] shrink-0">
          <img
            src="/assets/aistudio/10_ba6263f1.jpeg"
            alt="BRAHMASTRA Logo"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900">BRAHMASTRA</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Indian Equity Research, Institutional Flow Tracking & AI Market Intelligence
          </p>
        </div>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200/90 p-5">
        <h3 className="text-base font-bold text-slate-900 mb-3">Quick Workspaces</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              { tab: 'market', title: 'Market Pulse', desc: 'Indices, FII/DII flows & market movers' },
              { tab: 'calls', title: 'Trade Calls & Record', desc: 'Send live calls, track outcomes & client alerts' },
              { tab: 'analytics', title: 'Technical & Fundamental Scans', desc: 'RSI breakouts, high delivery & ROE screens' },
              { tab: 'ai', title: 'Brahmastra AI Assistant', desc: 'Interactive Gemini-powered equity analyst' },
              { tab: 'mf', title: 'Mutual Funds & SIP Planner', desc: 'Direct-growth fund CAGR & wealth projection' },
            ] as const
          ).map((item) => (
            <button
              key={item.tab}
              type="button"
              onClick={() => onNavigateTab(item.tab)}
              className="p-3.5 rounded-xl border border-slate-200 hover:border-[#155EEF] hover:bg-slate-50 text-left flex items-center justify-between transition-colors"
            >
              <div>
                <div className="text-sm font-bold text-slate-900">{item.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          ))}
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200/90 p-5">
        <h3 className="text-base font-bold text-slate-900 mb-3">All Market Modules</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {EXPLORE_TILES.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() => onOpenExplore(tile.id)}
              className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 hover:border-slate-300 hover:bg-slate-50 text-left transition-colors"
            >
              <div className="w-8 h-8 shrink-0 flex items-center justify-center">
                <ExploreTileIcon id={tile.id} />
              </div>
              <span className="text-xs font-semibold text-slate-800">{tile.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
