import React, { useEffect, useState } from 'react';
import { TrendingUp, CalendarDays, Award, Receipt, AlertTriangle, Package } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import { api } from '../lib/api';
import { money } from '../lib/format';
import type { ReportsData } from '../types';

const brandColors = ['bg-emerald-800', 'bg-emerald-600', 'bg-teal-600', 'bg-amber-600', 'bg-stone-600', 'bg-stone-400'];

export function ReportsView() {
  const [reports, setReports] = useState<ReportsData | null>(null);
  const [error, setError] = useState('');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    api<ReportsData>('reports')
      .then((data) => {
        if (active) setReports(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-red-700">{error}</CardContent>
      </Card>
    );
  }

  if (!reports) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-stone-500">Loading shop reports…</CardContent>
      </Card>
    );
  }

  const daily = reports.daily || [];
  const maxDayTotal = Math.max(1, ...daily.map((d) => d.total));
  const totalBrandRevenue = (reports.brandBreakdown || []).reduce((sum, b) => sum + b.revenue, 0) || 1;
  const maxProductRev = Math.max(1, ...(reports.topProducts || []).map((p) => p.revenue));

  // Build SVG polyline points for 14-day revenue trend
  const svgW = 560;
  const svgH = 160;
  const padX = 18;
  const padY = 16;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padY * 2;
  const points = daily.map((d, idx) => {
    const x = daily.length > 1 ? padX + (idx / (daily.length - 1)) * plotW : padX + plotW / 2;
    const y = padY + plotH - (d.total / maxDayTotal) * plotH;
    return { x, y, ...d };
  });
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
      : '';

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-stone-500 flex items-center justify-between">
              <span>Today’s Sales</span>
              <TrendingUp className="h-4 w-4 text-emerald-700" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-stone-900">{money(reports.today.total)}</div>
            <p className="mt-1 text-xs text-stone-500">{reports.today.count} saved bills today</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-stone-500 flex items-center justify-between">
              <span>Last 7 Days</span>
              <CalendarDays className="h-4 w-4 text-emerald-700" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-stone-900">{money(reports.week.total)}</div>
            <p className="mt-1 text-xs text-stone-500">{reports.week.count} bills this week</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-stone-500 flex items-center justify-between">
              <span>30-Day Revenue</span>
              <Award className="h-4 w-4 text-emerald-700" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-stone-900">{money(reports.month.total)}</div>
            <p className="mt-1 text-xs text-stone-500">
              {reports.month.count} bills · Avg {money(reports.avgBill || 0)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-stone-500 flex items-center justify-between">
              <span>Catalog & Alerts</span>
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-stone-900">{reports.totalProducts} items</div>
            <p className="mt-1 text-xs text-amber-700 font-medium">
              {reports.lowStockCount} low-stock items (≤ 5 units)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row: 14-Day Revenue Trend + Brand Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>14-Day Revenue & Order Volume</CardTitle>
                <p className="text-xs text-stone-500">Hover any point to inspect daily revenue and bill count</p>
              </div>
              {hoveredIdx !== null && points[hoveredIdx] && (
                <Badge variant="secondary" className="text-xs px-3 py-1">
                  {points[hoveredIdx].day} · {money(points[hoveredIdx].total)} ({points[hoveredIdx].count}{' '}
                  {points[hoveredIdx].count === 1 ? 'bill' : 'bills'})
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {daily.length === 0 ? (
              <p className="text-sm text-stone-500 py-8 text-center">No sales recorded yet.</p>
            ) : (
              <>
                <div className="w-full overflow-hidden" onMouseLeave={() => setHoveredIdx(null)}>
                  <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-44" role="img" aria-label="14-day sales revenue trend">
                    <defs>
                      <linearGradient id="revArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#065f46" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#065f46" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    <line x1={padX} y1={padY + plotH} x2={svgW - padX} y2={padY + plotH} stroke="#e7e5e4" strokeWidth="1" />
                    <line x1={padX} y1={padY + plotH / 2} x2={svgW - padX} y2={padY + plotH / 2} stroke="#f5f5f4" strokeDasharray="4 4" strokeWidth="1" />
                    {areaPath && <path d={areaPath} fill="url(#revArea)" />}
                    {linePath && <path d={linePath} fill="none" stroke="#065f46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
                    {hoveredIdx !== null && points[hoveredIdx] && (
                      <line
                        x1={points[hoveredIdx].x}
                        y1={padY}
                        x2={points[hoveredIdx].x}
                        y2={padY + plotH}
                        stroke="#10b981"
                        strokeDasharray="3 3"
                        strokeWidth="1.5"
                      />
                    )}
                    {points.map((pt, idx) => {
                      const active = hoveredIdx === idx;
                      return (
                        <g key={pt.day} onMouseEnter={() => setHoveredIdx(idx)} className="cursor-pointer">
                          <rect
                            x={pt.x - plotW / (points.length * 2)}
                            y={0}
                            width={plotW / points.length}
                            height={svgH}
                            fill="transparent"
                          />
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={active ? 6 : 4}
                            fill={active ? '#065f46' : '#ffffff'}
                            stroke="#065f46"
                            strokeWidth="2"
                          />
                        </g>
                      );
                    })}
                  </svg>
                </div>
                <div className="flex items-center justify-between text-[11px] text-stone-500 px-1">
                  <span>{daily[0]?.day}</span>
                  <span>Peak: {money(maxDayTotal)}</span>
                  <span>{daily[daily.length - 1]?.day}</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Brand / Category Share</CardTitle>
            <p className="text-xs text-stone-500">Top brands by 30-day revenue</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {(reports.brandBreakdown || []).length === 0 ? (
              <p className="text-sm text-stone-500 py-8 text-center">No brand sales data yet.</p>
            ) : (
              <>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-stone-100">
                  {reports.brandBreakdown.map((b, i) => {
                    const pct = Math.max(3, Math.round((b.revenue / totalBrandRevenue) * 100));
                    return (
                      <div
                        key={b.brand}
                        className={`${brandColors[i % brandColors.length]} h-full`}
                        style={{ width: `${pct}%` }}
                        title={`${b.brand}: ${money(b.revenue)}`}
                      />
                    );
                  })}
                </div>
                <div className="space-y-2.5">
                  {reports.brandBreakdown.map((b, i) => {
                    const pct = Math.round((b.revenue / totalBrandRevenue) * 100);
                    return (
                      <div key={b.brand} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${brandColors[i % brandColors.length]}`} />
                          <span className="font-medium text-stone-800 truncate">{b.brand}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-stone-400">{pct}%</span>
                          <span className="font-semibold text-stone-900">{money(b.revenue)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Top Selling Products + Low Stock Watchlist */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-emerald-700" />
              <span>Top Selling Products (30 Days)</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {reports.topProducts.length === 0 ? (
              <p className="text-sm text-stone-500 py-6 text-center">Save a few bills to see top-selling items.</p>
            ) : (
              <div className="space-y-3">
                {reports.topProducts.map((item, idx) => {
                  const pct = Math.max(6, Math.round((item.revenue / maxProductRev) * 100));
                  return (
                    <div key={item.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <Badge variant={idx === 0 ? 'default' : 'outline'} className="w-6 justify-center px-0">
                            {idx + 1}
                          </Badge>
                          <span className="truncate font-medium text-stone-900">{item.name}</span>
                          <span className="text-xs text-stone-400 shrink-0">
                            ({item.quantity} {item.unit})
                          </span>
                        </div>
                        <span className="font-semibold text-stone-900 shrink-0">{money(item.revenue)}</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-stone-100 overflow-hidden">
                        <div className="h-full rounded-full bg-emerald-700/85" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-4 w-4 text-amber-600" />
              <span>Low Stock Watchlist</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(reports.lowStock || []).length === 0 ? (
              <p className="text-sm text-emerald-800 py-6 text-center">All products are well stocked!</p>
            ) : (
              <div className="divide-y divide-stone-100">
                {reports.lowStock.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-stone-900">{item.name}</div>
                      <div className="text-xs text-stone-500">{money(item.price)} / {item.unit}</div>
                    </div>
                    <Badge variant={item.available <= 0 ? 'destructive' : 'warning'}>
                      {item.available} {item.unit}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
