import React, { useMemo, useState } from 'react';
import { MUTUAL_FUNDS } from '../data/marketData';
import type { MutualFundItem } from '../types/market';
import { calculateSipProjection, formatCrores, formatINR } from '../utils/marketLogic';

export const MutualFundsView: React.FC = () => {
  const [category, setCategory] = useState<'All' | MutualFundItem['category']>('All');
  const [horizon, setHorizon] = useState<'1Y' | '3Y' | '5Y'>('3Y');
  const [monthlySip, setMonthlySip] = useState<number>(15000);
  const [expectedRate, setExpectedRate] = useState<number>(14);
  const [years, setYears] = useState<number>(10);

  const sipResult = useMemo(
    () => calculateSipProjection(monthlySip, expectedRate, years),
    [monthlySip, expectedRate, years],
  );

  const filteredFunds = useMemo(() => {
    const list =
      category === 'All'
        ? MUTUAL_FUNDS
        : MUTUAL_FUNDS.filter((f) => f.category === category);

    return [...list].sort((a, b) => {
      const key = horizon === '1Y' ? 'cagr1Y' : horizon === '3Y' ? 'cagr3Y' : 'cagr5Y';
      return b[key] - a[key];
    });
  }, [category, horizon]);

  const investedPct =
    sipResult.maturityValue > 0
      ? Math.round((sipResult.totalInvested / sipResult.maturityValue) * 100)
      : 50;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Mutual Funds & SIP Planner</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Compare direct-growth mutual fund CAGR and model long-term SIP compounding.
        </p>
      </div>

      {/* SIP Calculator */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">SIP Wealth Estimator</h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {sipResult.wealthMultiplier}x Wealth Multiplier
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="sip-monthly-range" className="font-medium text-slate-700">
                  Monthly SIP
                </label>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  {formatINR(monthlySip, 0)}
                </span>
              </div>
              <input
                id="sip-monthly-range"
                type="range"
                min={1000}
                max={100000}
                step={1000}
                value={monthlySip}
                onChange={(e) => setMonthlySip(Number(e.target.value))}
                className="w-full accent-[#155EEF]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="sip-rate-range" className="font-medium text-slate-700">
                    Expected CAGR
                  </label>
                  <span className="font-mono tabular-nums font-bold text-slate-900">
                    {expectedRate}% p.a.
                  </span>
                </div>
                <input
                  id="sip-rate-range"
                  type="range"
                  min={6}
                  max={24}
                  step={0.5}
                  value={expectedRate}
                  onChange={(e) => setExpectedRate(Number(e.target.value))}
                  className="w-full accent-[#155EEF]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="sip-years-range" className="font-medium text-slate-700">
                    Horizon
                  </label>
                  <span className="font-mono tabular-nums font-bold text-slate-900">
                    {years} Years
                  </span>
                </div>
                <input
                  id="sip-years-range"
                  type="range"
                  min={1}
                  max={30}
                  step={1}
                  value={years}
                  onChange={(e) => setYears(Number(e.target.value))}
                  className="w-full accent-[#155EEF]"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-slate-50 rounded-2xl border border-slate-200/80 p-4 space-y-3">
          <div>
            <div className="text-xs text-slate-500">Projected Maturity Value</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#0F3D8A] mt-0.5">
              {formatINR(sipResult.maturityValue, 0)}
            </div>
          </div>

          <div className="h-2.5 w-full rounded-full overflow-hidden bg-emerald-500 flex">
            <div className="bg-slate-400 h-full" style={{ width: `${investedPct}%` }} />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums pt-1">
            <div>
              <div className="text-slate-500 font-sans">Invested Amount</div>
              <div className="font-bold text-slate-900 mt-0.5">
                {formatINR(sipResult.totalInvested, 0)}
              </div>
            </div>
            <div>
              <div className="text-slate-500 font-sans">Est. Wealth Gain</div>
              <div className="font-bold text-emerald-700 mt-0.5">
                +{formatINR(sipResult.estimatedReturns, 0)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Funds Screener */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl">
            {(['All', 'Flexi Cap', 'Large Cap', 'Mid Cap', 'Small Cap', 'ELSS', 'Index'] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    category === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {cat}
                </button>
              ),
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            {(['1Y', '3Y', '5Y'] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizon(h)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  horizon === h ? 'bg-[#0F3D8A] text-white' : 'text-slate-600'
                }`}
              >
                {h} CAGR
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-semibold">Fund Name</th>
                <th className="py-2.5 px-3 font-semibold text-right">NAV</th>
                <th className="py-2.5 px-3 font-semibold text-right">1Y</th>
                <th className="py-2.5 px-3 font-semibold text-right">3Y</th>
                <th className="py-2.5 px-3 font-semibold text-right">5Y</th>
                <th className="py-2.5 pl-3 font-semibold text-right hidden md:table-cell">AUM / TER</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredFunds.map((fund) => (
                <tr key={fund.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-4">
                    <div className="text-sm font-semibold text-slate-900">{fund.name}</div>
                    <div className="text-xs text-slate-500">
                      {fund.category} · {fund.risk} Risk · {fund.rating}★
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-sm text-slate-800">
                    {formatINR(fund.nav)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-sm font-semibold text-emerald-600">
                    +{fund.cagr1Y}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-sm font-semibold text-emerald-700">
                    +{fund.cagr3Y}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-sm font-semibold text-emerald-700">
                    +{fund.cagr5Y}%
                  </td>
                  <td className="py-3 pl-3 text-right font-mono tabular-nums text-xs text-slate-600 hidden md:table-cell">
                    {formatCrores(fund.aumCr)} · {fund.expenseRatio}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
