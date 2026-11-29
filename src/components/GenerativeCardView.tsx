import React from 'react';
import { TrendingUp, AlertTriangle, ReceiptText, PackageCheck, ArrowRight } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { available, money } from '../lib/format';
import type { GenerativeCard } from '../types';
import type { TabKey } from './Header';

type GenerativeCardViewProps = {
  card: GenerativeCard;
  onNavigate?: (tab: TabKey) => void;
};

export function GenerativeCardView({ card, onNavigate }: GenerativeCardViewProps) {
  if (card.type === 'sales_summary') {
    const r = card.data;
    if (card.focus === 'top_products') {
      const top = (r.topProducts || []).slice(0, 6);
      const maxRev = Math.max(1, ...top.map((p) => p.revenue));
      return (
        <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
              <TrendingUp className="h-4 w-4 text-emerald-700" />
              <span>Top Selling Products (30 Days)</span>
            </div>
            {onNavigate && (
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onNavigate('Reports')}>
                Full Reports <ArrowRight className="h-3 w-3" />
              </Button>
            )}
          </div>
          {top.length === 0 ? (
            <p className="text-xs text-stone-500">No product sales recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {top.map((item, idx) => {
                const pct = Math.max(8, Math.round((item.revenue / maxRev) * 100));
                return (
                  <div key={item.id} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-stone-900 truncate">
                        {idx + 1}. {item.name}{' '}
                        <span className="text-stone-400 font-normal">
                          ({item.quantity} {item.unit})
                        </span>
                      </span>
                      <span className="font-semibold text-stone-900 shrink-0">{money(item.revenue)}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-stone-100 overflow-hidden">
                      <div className="h-full rounded-full bg-emerald-700" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }
    const recentDays = (r.daily || []).slice(-7);
    const maxRev = Math.max(1, ...recentDays.map((d) => d.total));

    return (
      <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
            <TrendingUp className="h-4 w-4 text-emerald-700" />
            <span>Live Sales Snapshot</span>
          </div>
          {onNavigate && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onNavigate('Reports')}>
              Full Reports <ArrowRight className="h-3 w-3" />
            </Button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg bg-emerald-50/70 p-2.5 border border-emerald-100">
            <div className="text-[11px] text-stone-500">Today</div>
            <div className="text-base font-bold text-stone-900">{money(r.today.total)}</div>
            <div className="text-[11px] text-emerald-800">{r.today.count} bills</div>
          </div>
          <div className="rounded-lg bg-stone-50 p-2.5 border border-stone-200/70">
            <div className="text-[11px] text-stone-500">7 Days</div>
            <div className="text-base font-bold text-stone-900">{money(r.week?.total || 0)}</div>
            <div className="text-[11px] text-stone-600">{r.week?.count || 0} bills</div>
          </div>
          <div className="rounded-lg bg-stone-50 p-2.5 border border-stone-200/70">
            <div className="text-[11px] text-stone-500">30 Days</div>
            <div className="text-base font-bold text-stone-900">{money(r.month?.total || 0)}</div>
            <div className="text-[11px] text-stone-600">{r.month?.count || 0} bills</div>
          </div>
        </div>

        {recentDays.length > 0 && (
          <div className="pt-1">
            <div className="mb-1.5 text-[11px] font-medium text-stone-500">Last 7 Days Trend</div>
            <div className="flex items-end gap-1.5 h-16">
              {recentDays.map((d) => {
                const h = Math.max(10, Math.round((d.total / maxRev) * 100));
                return (
                  <div key={d.day} className="flex-1 flex flex-col items-center gap-1" title={`${d.day}: ${money(d.total)}`}>
                    <div className="w-full flex items-end justify-center h-12 bg-stone-100 rounded-md overflow-hidden">
                      <div className="w-full bg-emerald-700 rounded-t-sm transition-all" style={{ height: `${h}%` }} />
                    </div>
                    <span className="text-[10px] text-stone-400">{d.day.slice(5)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (card.type === 'recent_bills') {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
            <ReceiptText className="h-4 w-4 text-emerald-700" />
            <span>Recent Saved Bills</span>
          </div>
          {onNavigate && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onNavigate('Sales')}>
              All Sales <ArrowRight className="h-3 w-3" />
            </Button>
          )}
        </div>
        {card.data.length === 0 ? (
          <p className="text-xs text-stone-500">No recent bills found.</p>
        ) : (
          <div className="divide-y divide-stone-100">
            {card.data.map((b) => (
              <div key={b.id} className="flex items-center justify-between py-2 text-xs">
                <div>
                  <span className="font-semibold text-stone-900">#{b.id.slice(-8)}</span>
                  <span className="ml-2 text-stone-500">{b.day}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">
                    {b.lines.length} items
                  </Badge>
                  <span className="font-bold text-stone-900">{money(b.total)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (card.type === 'low_stock') {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>Low Stock Watchlist</span>
          </div>
          {onNavigate && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onNavigate('Inventory')}>
              Open Inventory <ArrowRight className="h-3 w-3" />
            </Button>
          )}
        </div>
        {card.data.length === 0 ? (
          <p className="text-xs text-emerald-800">All items have healthy stock levels.</p>
        ) : (
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {card.data.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg bg-white px-3 py-2 border border-amber-200/70 text-xs"
              >
                <span className="font-medium text-stone-900 truncate pr-2">{item.name}</span>
                <Badge variant={item.available <= 0 ? 'destructive' : 'warning'} className="shrink-0">
                  {item.available} {item.unit}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (card.type === 'stock_lookup') {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs space-y-2">
        <div className="text-xs font-semibold text-stone-600">
          Catalog Matches for “{card.data.query}”
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {card.data.matches.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2 border border-stone-200/70 text-xs">
              <div className="min-w-0 pr-2">
                <div className="font-medium text-stone-900 truncate">{p.name}</div>
                <div className="text-[11px] text-stone-500">{money(p.price)} / {p.unit}</div>
              </div>
              <Badge variant={available(p) <= 2 ? 'warning' : 'secondary'}>
                {available(p)} {p.unit}
              </Badge>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (card.type === 'inventory_updated') {
    const { operation, item, quantity } = card.data;
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-900 text-white">
            <PackageCheck className="h-4 w-4" />
          </div>
          <div className="text-xs">
            <div className="font-semibold text-emerald-950">{operation}</div>
            {item?.name && (
              <div className="text-stone-700">
                {item.name}
                {quantity ? ` (+${quantity} ${item.unit || ''})` : ''}
                {typeof item.price === 'number' ? ` · ${money(item.price > 500 ? item.price : item.price * 100)}` : ''}
              </div>
            )}
          </div>
        </div>
        {onNavigate && (
          <Button variant="outline" size="sm" className="h-7 text-xs bg-white" onClick={() => onNavigate('Inventory')}>
            View
          </Button>
        )}
      </div>
    );
  }

  return null;
}
