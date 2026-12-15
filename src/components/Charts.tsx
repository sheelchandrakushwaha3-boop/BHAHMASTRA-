import React from 'react';
import type { InstitutionalFlowDay } from '../types/market';

interface SparklineChartProps {
  data: number[];
  positive: boolean;
  height?: number;
  width?: number;
  showNodes?: boolean;
}

export const SparklineChart: React.FC<SparklineChartProps> = ({
  data,
  positive,
  height = 56,
  width = 148,
  showNodes = true,
}) => {
  if (!data || data.length < 2) return null;

  const padX = 6;
  const padY = 8;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;

  const points = data.map((val, idx) => {
    const x = padX + (idx / (data.length - 1)) * (width - padX * 2);
    const y = height - padY - ((val - min) / span) * (height - padY * 2);
    return { x, y, val };
  });

  const polylinePoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const strokeColor = positive ? '#475569' : '#DC2626';
  const nodeColor = positive ? '#475569' : '#DC2626';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto overflow-visible select-none"
      role="img"
      aria-label="Index trend line chart"
    >
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polylinePoints}
      />
      {showNodes &&
        points.map((p, idx) => (
          <circle
            key={idx}
            cx={p.x}
            cy={p.y}
            r={idx === points.length - 1 ? 3 : 2.3}
            fill={idx === points.length - 1 ? (positive ? '#059669' : '#DC2626') : nodeColor}
          />
        ))}
    </svg>
  );
};

interface FiiFlowBarChartProps {
  days: InstitutionalFlowDay[];
  metric?: 'fiiCashCr' | 'diiCashCr';
}

export const FiiFlowBarChart: React.FC<FiiFlowBarChartProps> = ({
  days,
  metric = 'fiiCashCr',
}) => {
  if (!days || days.length === 0) return null;

  const values = days.map((d) => d[metric]);
  const maxAbs = Math.max(...values.map((v) => Math.abs(v)), 100);
  const barAreaHalf = 20;

  return (
    <div className="w-full select-none" role="img" aria-label="Institutional daily cash flow bars">
      <div className="relative flex items-center justify-between gap-1 h-[54px]">
        {/* Baseline */}
        <div
          className="absolute left-0 right-0 top-1/2 h-px bg-slate-200 pointer-events-none"
          aria-hidden="true"
        />
        {days.map((day) => {
          const val = day[metric];
          const isPositive = val >= 0;
          const heightPx = Math.max(2, Math.round((Math.abs(val) / maxAbs) * barAreaHalf));

          return (
            <div
              key={day.dayLabel}
              className="relative flex-1 flex flex-col items-center justify-center h-full group"
              title={`${day.fullDate}: ${val > 0 ? '+' : ''}${val.toFixed(2)} Cr.`}
            >
              {isPositive ? (
                <div className="flex flex-col items-center justify-end h-1/2 w-full">
                  <div
                    className="w-full max-w-[14px] bg-emerald-600 rounded-t-[1px] transition-opacity group-hover:opacity-80"
                    style={{ height: `${heightPx}px` }}
                  />
                </div>
              ) : (
                <div className="h-1/2 w-full" />
              )}

              {!isPositive ? (
                <div className="flex flex-col items-center justify-start h-1/2 w-full">
                  <div
                    className="w-full max-w-[14px] bg-rose-600 rounded-b-[1px] transition-opacity group-hover:opacity-80"
                    style={{ height: `${heightPx}px` }}
                  />
                </div>
              ) : (
                <div className="h-1/2 w-full" />
              )}
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-1 mt-0.5">
        {days.map((day) => (
          <span
            key={day.dayLabel}
            className="flex-1 text-center text-[10px] font-mono tabular-nums text-slate-600"
          >
            {day.dayLabel}
          </span>
        ))}
      </div>
    </div>
  );
};
