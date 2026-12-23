import React, { useState } from 'react';
import { Pencil, Trash2, RotateCcw, ReceiptText, Tag, X, ClipboardList, Banknote, Smartphone, UserPlus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import type { CustomerRecord, DraftBill, Line, OrderRecord, Product } from '../types';
import { available, money } from '../lib/format';

type BillPanelProps = {
  bill: DraftBill;
  activeOrder: OrderRecord | null;
  orderLabel: string;
  onOrderLabelChange: (val: string) => void;
  selectedCustomer: CustomerRecord | null;
  customers: CustomerRecord[];
  onSelectCustomer: (c: CustomerRecord | null) => void;
  onQuickCreateCustomer: (name: string, phone: string) => Promise<void>;
  canUndo: boolean;
  onUndo: () => void;
  getProduct: (id: string) => Product | undefined;
  editing: { id: string; quantity: string } | null;
  onStartEdit: (line: Line) => void;
  onEditChange: (quantity: string) => void;
  onApplyEdit: (line: Line) => void;
  onCancelEdit: () => void;
  onRemoveLine: (id: string) => void;
  onClearDiscount: () => void;
  decision: string;
  onSaveDirect: (paymentMode: 'cash' | 'upi') => void;
  onSaveToOrderBook: () => void;
  onCancelOrderEdit: () => void;
  onDiscard: () => void;
  onKeepEditing: () => void;
  locked: boolean;
  editLocked: boolean;
  liveActive: boolean;
  total: number;
  lastReceipt: string;
  onViewLastReceipt: () => void;
};

export function BillPanel({
  bill,
  activeOrder,
  orderLabel,
  onOrderLabelChange,
  selectedCustomer,
  customers,
  onSelectCustomer,
  onQuickCreateCustomer,
  canUndo,
  onUndo,
  getProduct,
  editing,
  onStartEdit,
  onEditChange,
  onApplyEdit,
  onCancelEdit,
  onRemoveLine,
  onClearDiscount,
  decision,
  onSaveDirect,
  onSaveToOrderBook,
  onCancelOrderEdit,
  onDiscard,
  onKeepEditing,
  locked,
  editLocked,
  liveActive,
  total,
  lastReceipt,
  onViewLastReceipt,
}: BillPanelProps) {
  const [custOpen, setCustOpen] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');

  return (
    <Card id="current-bill" tabIndex={-1} className="lg:sticky lg:top-20 border-stone-200 shadow-sm">
      <CardHeader className="border-b border-stone-100 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <CardTitle>{activeOrder ? `Order #${activeOrder.token_no}` : 'New Order / Counter'}</CardTitle>
              {activeOrder && (
                <Badge variant="default" className="text-[10px]">
                  Running
                </Badge>
              )}
            </div>
            <p className="text-xs text-stone-500">
              {bill.lines.length} {bill.lines.length === 1 ? 'item' : 'items'}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {activeOrder && (
              <Button variant="ghost" size="sm" disabled={editLocked} onClick={onCancelOrderEdit}>
                New
              </Button>
            )}
            {canUndo && (
              <Button variant="ghost" size="sm" disabled={editLocked} onClick={onUndo} title="Undo last change">
                <RotateCcw className="h-3.5 w-3.5" />
                Undo
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3.5 pt-4">
        {/* Optional Table / Parcel Label & Optional Customer */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Input
              aria-label="Table or parcel label"
              placeholder="Table / Parcel / Name (optional)"
              value={orderLabel}
              onChange={(e) => onOrderLabelChange(e.target.value)}
              className="h-9 text-xs"
            />
            <Button
              type="button"
              variant={selectedCustomer ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setCustOpen((v) => !v)}
              title="Attach optional customer"
              className="h-9 shrink-0 px-2.5 text-xs"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{selectedCustomer ? selectedCustomer.name || selectedCustomer.phone : 'Customer'}</span>
            </Button>
          </div>

          {selectedCustomer && (
            <div className="flex items-center justify-between rounded-lg bg-yellow-50 px-2.5 py-1.5 text-xs text-zinc-950 border border-yellow-300">
              <span>
                Customer: <strong>{selectedCustomer.name || selectedCustomer.phone}</strong>
                {selectedCustomer.name && selectedCustomer.phone ? ` (${selectedCustomer.phone})` : ''}
              </span>
              <button type="button" onClick={() => onSelectCustomer(null)} className="p-0.5 hover:bg-yellow-100 rounded cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {custOpen && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5 space-y-2">
              {customers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                  {customers.slice(0, 8).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSelectCustomer(c);
                        setCustOpen(false);
                      }}
                      className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] hover:border-yellow-400 cursor-pointer"
                    >
                      {c.name || c.phone}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <Input
                  placeholder="Name (optional)"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="h-8 text-xs bg-white"
                />
                <Input
                  placeholder="Mobile (optional)"
                  inputMode="tel"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  className="h-8 text-xs bg-white"
                />
              </div>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 flex-1 text-xs"
                  disabled={!custName.trim() && !custPhone.trim()}
                  onClick={async () => {
                    await onQuickCreateCustomer(custName.trim(), custPhone.trim());
                    setCustName('');
                    setCustPhone('');
                    setCustOpen(false);
                  }}
                >
                  Save & Attach
                </Button>
                <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setCustOpen(false)}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </div>

        {!bill.lines.length ? (
          <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/70 p-5 text-center text-xs text-stone-500">
            Order is empty. Speak in Live Mode or tap items from the menu.
          </div>
        ) : (
          <div className="divide-y divide-stone-100 max-h-[340px] overflow-y-auto pr-1">
            {bill.lines.map((line) => {
              const p = getProduct(line.id);
              const name = p?.name || 'Unavailable product';
              const activeRate = line.unitPrice ?? p?.price ?? 0;
              const hasCustomRate = line.unitPrice !== undefined && p && line.unitPrice !== p.price;
              const lineTotal = Math.round(activeRate * line.quantity);
              const isEditing = editing?.id === line.id;

              return (
                <div key={line.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-sm text-stone-900 break-words">{name}</span>
                        {hasCustomRate && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                            <Tag className="h-2.5 w-2.5" /> Custom rate
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-stone-500">
                        {line.quantity} {p?.unit} × {money(activeRate)}
                        {hasCustomRate && <span className="ml-1.5 line-through text-stone-400">{money(p!.price)}</span>}
                      </div>
                    </div>
                    <div className="text-sm font-semibold text-stone-900">{money(lineTotal)}</div>
                  </div>

                  {isEditing ? (
                    <form
                      className="mt-2 flex items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        onApplyEdit(line);
                      }}
                    >
                      <Input
                        aria-label={`Quantity for ${name}`}
                        autoFocus
                        required
                        type="number"
                        min={p?.unit === 'kg' ? 0.001 : 1}
                        step={p?.unit === 'kg' ? 0.001 : 1}
                        max={p ? available(p) : undefined}
                        value={editing.quantity}
                        onChange={(e) => onEditChange(e.target.value)}
                        className="h-8 w-24 text-xs"
                      />
                      <Button type="submit" size="sm" disabled={locked}>
                        Apply
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={onCancelEdit}>
                        Cancel
                      </Button>
                    </form>
                  ) : (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        disabled={editLocked || !p}
                        title={liveActive ? 'End conversation and edit quantity' : undefined}
                        aria-label={`Edit quantity for ${name}`}
                        onClick={() => onStartEdit(line)}
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2.5 text-xs text-red-700 hover:bg-red-50 hover:text-red-800"
                        disabled={editLocked}
                        title={liveActive ? 'End conversation and remove item' : undefined}
                        aria-label={`Remove ${name}`}
                        onClick={() => onRemoveLine(line.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {decision && (
          <div className="rounded-xl border border-yellow-300 bg-yellow-50 p-3 space-y-2">
            <p className="text-sm font-semibold text-zinc-950">
              {decision === 'finish' ? 'Save this bill?' : 'Start a new bill?'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={locked} onClick={() => onSaveDirect('cash')}>
                Save Direct Sale
              </Button>
              {decision === 'new_bill' && (
                <Button size="sm" variant="destructive" disabled={locked} onClick={onDiscard}>
                  Discard draft
                </Button>
              )}
              <Button size="sm" variant="outline" disabled={locked} onClick={onKeepEditing}>
                Keep editing
              </Button>
            </div>
          </div>
        )}

        <div className="border-t border-stone-200 pt-3.5 space-y-2.5">
          {Boolean(bill.discount) && (
            <div className="flex items-center justify-between text-xs text-zinc-900 bg-yellow-50/80 rounded-lg px-3 py-1.5 border border-yellow-300">
              <span className="font-medium">Discount</span>
              <div className="flex items-center gap-1.5">
                <strong>-{money(bill.discount || 0)}</strong>
                <button
                  type="button"
                  onClick={onClearDiscount}
                  disabled={editLocked}
                  aria-label="Clear bill discount"
                  className="rounded p-0.5 hover:bg-yellow-100 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}
          <div className="flex items-baseline justify-between">
            <span className="text-base font-medium text-stone-600">Total</span>
            <strong className="text-2xl font-bold tracking-tight text-stone-900">{money(total)}</strong>
          </div>

          <Button
            variant="secondary"
            className="w-full h-11 text-sm font-semibold"
            disabled={!bill.lines.length || locked || Boolean(editing)}
            onClick={onSaveToOrderBook}
          >
            <ClipboardList className="h-4 w-4" />
            {activeOrder ? `Update Order #${activeOrder.token_no}` : 'Save to Order Book (Running)'}
          </Button>

          <div className="grid grid-cols-2 gap-2">
            <Button
              className="h-11 text-sm"
              disabled={!bill.lines.length || locked || Boolean(editing)}
              onClick={() => onSaveDirect('cash')}
            >
              <Banknote className="h-4 w-4" />
              Direct Cash
            </Button>
            <Button
              className="h-11 text-sm"
              disabled={!bill.lines.length || locked || Boolean(editing)}
              onClick={() => onSaveDirect('upi')}
            >
              <Smartphone className="h-4 w-4" />
              Direct UPI
            </Button>
          </div>

          {lastReceipt && (
            <Button variant="outline" className="w-full h-9 text-xs" disabled={locked} onClick={onViewLastReceipt}>
              <ReceiptText className="h-3.5 w-3.5" />
              View last receipt
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
