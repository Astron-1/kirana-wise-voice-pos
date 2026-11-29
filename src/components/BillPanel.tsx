import React from 'react';
import { Pencil, Trash2, RotateCcw, ReceiptText, CheckCircle2, Tag, X } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import type { DraftBill, Line, Product } from '../types';
import { available, money } from '../lib/format';

type BillPanelProps = {
  bill: DraftBill;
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
  onSave: () => void;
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
  onSave,
  onDiscard,
  onKeepEditing,
  locked,
  editLocked,
  liveActive,
  total,
  lastReceipt,
  onViewLastReceipt,
}: BillPanelProps) {
  return (
    <Card id="current-bill" tabIndex={-1} className="lg:sticky lg:top-20 border-stone-200 shadow-sm">
      <CardHeader className="border-b border-stone-100 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle>Current Bill</CardTitle>
            <p className="text-xs text-stone-500">
              {bill.lines.length} {bill.lines.length === 1 ? 'item' : 'items'} in draft
            </p>
          </div>
          {canUndo && (
            <Button variant="ghost" size="sm" disabled={editLocked} onClick={onUndo} title="Undo last bill change">
              <RotateCcw className="h-3.5 w-3.5" />
              Undo
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {!bill.lines.length ? (
          <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/70 p-6 text-center text-sm text-stone-500">
            Your bill is empty. Speak an order or tap products from the catalog.
          </div>
        ) : (
          <div className="divide-y divide-stone-100 max-h-[380px] overflow-y-auto pr-1">
            {bill.lines.map((line) => {
              const p = getProduct(line.id);
              const name = p?.name || 'Unavailable product';
              const activeRate = line.unitPrice ?? p?.price ?? 0;
              const hasCustomRate = line.unitPrice !== undefined && p && line.unitPrice !== p.price;
              const lineTotal = Math.round(activeRate * line.quantity);
              const isEditing = editing?.id === line.id;

              return (
                <div key={line.id} className="py-3 first:pt-0 last:pb-0">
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
                        {hasCustomRate && (
                          <span className="ml-1.5 line-through text-stone-400">{money(p!.price)}</span>
                        )}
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
                    <div className="mt-2 flex items-center gap-1.5">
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
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-2">
            <p className="text-sm font-semibold text-emerald-950">
              {decision === 'finish' ? 'Save this bill?' : 'Start a new bill?'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={locked} onClick={onSave}>
                Save current bill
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

        <div className="border-t border-stone-200 pt-4 space-y-3">
          {Boolean(bill.discount) && (
            <div className="flex items-center justify-between text-xs text-emerald-800 bg-emerald-50/80 rounded-lg px-3 py-1.5 border border-emerald-200">
              <span className="font-medium">Bill Discount</span>
              <div className="flex items-center gap-1.5">
                <strong>-{money(bill.discount || 0)}</strong>
                <button
                  type="button"
                  onClick={onClearDiscount}
                  disabled={editLocked}
                  aria-label="Clear bill discount"
                  className="rounded p-0.5 hover:bg-emerald-100 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}
          <div className="flex items-baseline justify-between">
            <span className="text-base font-medium text-stone-600">Total</span>
            <strong className="text-3xl font-bold tracking-tight text-stone-900">{money(total)}</strong>
          </div>

          <Button
            className="w-full h-11 text-base"
            disabled={!bill.lines.length || locked || Boolean(editing)}
            onClick={onSave}
          >
            <CheckCircle2 className="h-5 w-5" />
            Save sale
          </Button>

          {lastReceipt && (
            <Button variant="outline" className="w-full" disabled={locked} onClick={onViewLastReceipt}>
              <ReceiptText className="h-4 w-4" />
              View last receipt
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
