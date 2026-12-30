import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface TrendDatum {
  label: string;
  value: number;
  delta?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: { payload: TrendDatum }[];
  unitPrefix?: string;
  unitSuffix?: string;
}

const FloatingTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  unitPrefix = '',
  unitSuffix = '',
}) => {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div
      className="rounded-[14px] px-3.5 py-2.5 bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl space-y-0.5"
    >
      <div className="text-[11px] font-medium text-[var(--hx-text-muted)]">{d.label}</div>
      <div className="text-[14px] font-bold text-[var(--hx-text-primary)] tabular-nums">
        {unitPrefix}
        {d.value.toLocaleString()}
        {unitSuffix}
      </div>
      {d.delta && (
        <div className="text-[11px] font-semibold text-[var(--hx-accent-primary)] tabular-nums">
          {d.delta}
        </div>
      )}
    </div>
  );
};

export interface TrendChartProps {
  data: TrendDatum[];
  height?: number;
  unitPrefix?: string;
  unitSuffix?: string;
  accent?: 'primary' | 'amber' | 'success';
  gradientId?: string;
}

export const TrendChart: React.FC<TrendChartProps> = ({
  data,
  height = 200,
  unitPrefix = '',
  unitSuffix = '',
  accent = 'primary',
  gradientId = 'hx-trend-fill',
}) => {
  const strokeColor =
    accent === 'amber'
      ? '#F59E0B'
      : accent === 'success'
      ? '#2DD4BF'
      : '#18B8E6';

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 8, left: 8, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={0.28} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 4"
            vertical={false}
            stroke="rgba(148, 179, 214, 0.10)"
          />
          <YAxis
            hide
            domain={[(min: number) => Math.floor(min * 0.88), (max: number) => Math.ceil(max * 1.06)]}
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#6B7E9A', fontSize: 11 }}
            dy={8}
            minTickGap={24}
          />
          <Tooltip
            cursor={{ stroke: strokeColor, strokeWidth: 1, strokeDasharray: '4 4' }}
            content={<FloatingTooltip unitPrefix={unitPrefix} unitSuffix={unitSuffix} />}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={strokeColor}
            strokeWidth={2.25}
            fill={`url(#${gradientId})`}
            activeDot={{
              r: 5,
              fill: '#F1F5FB',
              stroke: strokeColor,
              strokeWidth: 2.5,
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};
