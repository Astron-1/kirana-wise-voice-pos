import React from 'react';
import { Clock, CheckCircle2, PlusCircle, Banknote, Smartphone } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { money } from '../lib/format';
import type { OrderRecord, Product } from '../types';

type RunningOrdersStripProps = {
  orders: OrderRecord[];
  activeOrderId: string | null;
  getProduct: (id: string) => Product | undefined;
  locked: boolean;
  onSelectOrder: (order: OrderRecord) => void;
  onMarkReady: (order: OrderRecord) => void;
  onSettleOrder: (order: OrderRecord, paymentMode: 'cash' | 'upi') => void;
  onViewOrderBook?: () => void;
};

export function RunningOrdersStrip({
  orders,
  activeOrderId,
  getProduct,
  locked,
  onSelectOrder,
  onMarkReady,
  onSettleOrder,
  onViewOrderBook,
}: RunningOrdersStripProps) {
  if (!orders.length) {
    return (
      <section aria-label="Running orders" className="rounded-2xl border border-dashed border-stone-300 bg-white/70 px-4 py-3 text-xs text-stone-500 flex items-center justify-between">
        <span>No active running orders right now. Add items below to start an Order Book ticket or Direct Sell.</span>
      </section>
    );
  }

  const visible = orders.slice(0, 5);

  return (
    <section aria-label="Running orders" className="space-y-2.5">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-stone-900">Running Orders</h2>
          <Badge variant="secondary" className="text-[11px]">
            {orders.length} active
          </Badge>
        </div>
        {onViewOrderBook && (
          <button
            type="button"
            onClick={onViewOrderBook}
            className="text-xs font-semibold text-zinc-900 hover:underline cursor-pointer"
          >
            Open Order Book →
          </button>
        )}
      </div>

      <div className="flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory sm:grid sm:grid-cols-2 xl:grid-cols-3 sm:overflow-visible">
        {visible.map((order) => {
          const isSelected = activeOrderId === order.id;
          const isReady = order.status === 'ready';
          const subtotal = order.lines.reduce((sum, l) => {
            const p = getProduct(l.id);
            return sum + Math.round((l.unitPrice ?? p?.price ?? 0) * l.quantity);
          }, 0);
          const total = Math.max(0, subtotal - (order.discount || 0));

          const summary = order.lines
            .slice(0, 3)
            .map((l) => {
              const p = getProduct(l.id);
              return `${l.quantity}× ${p?.name || 'Item'}`;
            })
            .join(', ');
          const extraCount = order.lines.length > 3 ? ` +${order.lines.length - 3} more` : '';

          return (
            <div
              key={order.id}
              className={`min-w-[260px] sm:min-w-0 snap-start rounded-2xl border p-3.5 transition-all bg-white shadow-xs flex flex-col justify-between gap-3 ${
                isSelected
                  ? 'border-zinc-950 ring-2 ring-yellow-300'
                  : isReady
                  ? 'border-yellow-400 bg-yellow-50/40'
                  : 'border-stone-200'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-zinc-950 px-2 text-xs font-bold text-yellow-400">
                      #{order.token_no}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-stone-900">
                        {order.label || `Order #${order.token_no}`}
                      </div>
                    </div>
                  </div>
                  <Badge variant={isReady ? 'default' : 'warning'} className="shrink-0 text-[10px]">
                    {isReady ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                    {isReady ? 'Ready' : 'Preparing'}
                  </Badge>
                </div>

                <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                  {summary}
                  {extraCount}
                </p>
              </div>

              <div className="space-y-2 pt-1 border-t border-stone-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-stone-500">{order.lines.length} items</span>
                  <strong className="text-base font-bold text-stone-900">{money(total)}</strong>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={isSelected ? 'default' : 'outline'}
                    disabled={locked}
                    onClick={() => onSelectOrder(order)}
                    className="h-8 px-2 text-[11px]"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    {isSelected ? 'Editing' : 'Edit'}
                  </Button>

                  {!isReady ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={locked}
                      onClick={() => onMarkReady(order)}
                      className="h-8 px-2 text-[11px]"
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
                      className="h-8 px-2 text-[11px]"
                    >
                      <Banknote className="h-3.5 w-3.5" />
                      Cash
                    </Button>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    disabled={locked}
                    onClick={() => onSettleOrder(order, 'upi')}
                    className="h-8 px-2 text-[11px]"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    UPI
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
