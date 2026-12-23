import React, { useState } from 'react';
import { Clock, CheckCircle2, PlusCircle, Banknote, Smartphone, Check, Minus, Plus, Sparkles } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { money } from '../lib/format';
import type { OrderRecord, Product } from '../types';

type OrderBookViewProps = {
  orders: OrderRecord[];
  products: Product[];
  activeOrderId: string | null;
  getProduct: (id: string) => Product | undefined;
  locked: boolean;
  onSelectOrder: (order: OrderRecord) => void;
  onToggleItemServed: (order: OrderRecord, lineIndex: number) => void;
  onChangeItemQty: (order: OrderRecord, lineIndex: number, delta: number) => void;
  onQuickAddAddon: (order: OrderRecord, productId: string) => void;
  onMarkReady: (order: OrderRecord) => void;
  onMarkAllReady: () => void;
  onSettleOrder: (order: OrderRecord, paymentMode: 'cash' | 'upi') => void;
};

export function OrderBookView({
  orders,
  products,
  activeOrderId,
  getProduct,
  locked,
  onSelectOrder,
  onToggleItemServed,
  onChangeItemQty,
  onQuickAddAddon,
  onMarkReady,
  onMarkAllReady,
  onSettleOrder,
}: OrderBookViewProps) {
  const [filter, setFilter] = useState<'all' | 'preparing' | 'ready'>('all');
  const [addonOpenId, setAddonOpenId] = useState<string | null>(null);
  const filtered = orders.filter((o) => (filter === 'all' ? true : o.status === filter));
  const preparingCount = orders.filter((o) => o.status === 'preparing').length;

  const quickAddons = products
    .filter(
      (p) =>
        p.available !== false &&
        (/chutney|mayo|coffee|coke|fries/i.test(p.name) || /dips|beverages/i.test(p.category || ''))
    )
    .slice(0, 6);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            { key: 'all' as const, label: `All (${orders.length})` },
            { key: 'preparing' as const, label: `Preparing (${preparingCount})` },
            { key: 'ready' as const, label: `Ready (${orders.filter((o) => o.status === 'ready').length})` },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                filter === f.key
                  ? 'bg-zinc-950 text-yellow-400 border-zinc-950'
                  : 'bg-white text-stone-600 border-stone-200 hover:border-yellow-400'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {preparingCount > 0 && (
          <Button type="button" size="sm" variant="secondary" disabled={locked} onClick={onMarkAllReady} className="h-8 text-xs">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Mark All Done ({preparingCount})
          </Button>
        )}
      </div>

      {!filtered.length ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
          No running orders here. Say <em>“Ek half veg steam aur hot coffee order book mein daalo”</em> or add items on Home.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((order) => {
            const isSelected = activeOrderId === order.id;
            const isReady = order.status === 'ready';
            const subtotal = order.lines.reduce((sum, l) => {
              const p = getProduct(l.id);
              return sum + Math.round((l.unitPrice ?? p?.price ?? 0) * l.quantity);
            }, 0);
            const total = Math.max(0, subtotal - (order.discount || 0));
            const servedCount = order.lines.filter((l) => l.served).length;
            const addonsOpen = addonOpenId === order.id;

            return (
              <div
                key={order.id}
                className={`rounded-2xl border p-4 bg-white shadow-xs flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'border-zinc-950 ring-2 ring-yellow-300'
                    : isReady
                    ? 'border-yellow-400 bg-yellow-50/40'
                    : 'border-stone-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-xl bg-zinc-950 px-2.5 text-sm font-bold text-yellow-400">
                        #{order.token_no}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-stone-900">
                          {order.label || `Order #${order.token_no}`}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {servedCount}/{order.lines.length} served
                        </div>
                      </div>
                    </div>
                    <Badge variant={isReady ? 'default' : 'warning'} className="shrink-0 text-[11px]">
                      {isReady ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {isReady ? 'Pay Ready' : 'Preparing'}
                    </Badge>
                  </div>

                  {/* Interactive items: tap check for Served (keeps price), -/+ to edit qty */}
                  <div className="divide-y divide-stone-100 rounded-xl border border-stone-100 bg-stone-50/60 px-2.5">
                    {order.lines.map((line, idx) => {
                      const p = getProduct(line.id);
                      const rate = line.unitPrice ?? p?.price ?? 0;
                      const lineTotal = Math.round(rate * line.quantity);
                      return (
                        <div key={`${line.id}-${idx}`} className="flex items-center justify-between gap-2 py-2 text-xs">
                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => onToggleItemServed(order, idx)}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                            title="Tap to mark served / unserved"
                          >
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                line.served
                                  ? 'bg-zinc-950 border-zinc-900 text-white'
                                  : 'bg-white border-stone-300'
                              }`}
                            >
                              {line.served && <Check className="h-3 w-3" />}
                            </span>
                            <span className={`truncate ${line.served ? 'line-through text-stone-400' : 'text-stone-800 font-medium'}`}>
                              {p?.name || 'Item'}
                            </span>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => onChangeItemQty(order, idx, -1)}
                              aria-label="Decrease quantity"
                              className="flex h-6 w-6 items-center justify-center rounded border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-5 text-center font-semibold text-stone-900">{line.quantity}</span>
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => onChangeItemQty(order, idx, 1)}
                              aria-label="Increase quantity"
                              className="flex h-6 w-6 items-center justify-center rounded border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <span className="ml-1.5 w-12 text-right font-semibold text-stone-700">{money(lineTotal)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick Add-ons Tray */}
                  {addonsOpen && quickAddons.length > 0 && (
                    <div className="rounded-xl border border-yellow-300 bg-yellow-50/40 p-2 space-y-1.5">
                      <div className="text-[11px] font-semibold text-zinc-950 flex items-center gap-1">
                        <Sparkles className="h-3 w-3" /> Quick Add-ons
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {quickAddons.map((addon) => (
                          <button
                            key={addon.id}
                            type="button"
                            disabled={locked}
                            onClick={() => onQuickAddAddon(order, addon.id)}
                            className="rounded-full border border-yellow-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-950 hover:bg-yellow-100 cursor-pointer"
                          >
                            + {addon.name} ({money(addon.price)})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-2 border-t border-stone-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-stone-500">Order Total</span>
                    <strong className="text-lg font-bold text-stone-900">{money(total)}</strong>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={locked}
                      onClick={() => onSelectOrder(order)}
                      className="h-9 px-2 text-xs"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      Menu
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={addonsOpen ? 'secondary' : 'outline'}
                      disabled={locked}
                      onClick={() => setAddonOpenId(addonsOpen ? null : order.id)}
                      className="h-9 px-2 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add-on
                    </Button>
                    {!isReady ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={locked}
                        onClick={() => onMarkReady(order)}
                        className="h-9 px-2 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Done
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={locked}
                        onClick={() => onSettleOrder(order, 'cash')}
                        className="h-9 px-2 text-xs"
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        Cash
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {!isReady && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={locked}
                        onClick={() => onSettleOrder(order, 'cash')}
                        className="h-9 text-xs"
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        Pay Cash
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      disabled={locked}
                      onClick={() => onSettleOrder(order, 'upi')}
                      className={`h-9 text-xs ${isReady ? 'col-span-2' : ''}`}
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      Pay UPI
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
