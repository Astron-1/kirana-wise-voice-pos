import React, { useEffect, useState } from 'react';
import { ReceiptText, ChevronLeft, ChevronRight, Search, Printer, Share2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import { Dialog } from './ui/dialog';
import { api } from '../lib/api';
import { money } from '../lib/format';
import { printReceipt } from '../lib/printReceipt';
import type { Product, SaleRecord } from '../types';

type SalesViewProps = {
  products: Product[];
  receiptId: string;
  openReceiptSeq?: number;
  onOpenReceiptHandled?: () => void;
  printRequest?: { id?: string; seq: number } | null;
  onPrintHandled?: () => void;
};

export function SalesView({
  products,
  receiptId,
  openReceiptSeq = 0,
  onOpenReceiptHandled,
  printRequest,
  onPrintHandled,
}: SalesViewProps) {
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState('');
  const [result, setResult] = useState<{ sales: SaleRecord[]; hasMore: boolean } | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<SaleRecord | null>(null);

  useEffect(() => {
    let active = true;
    setResult(null);
    setError('');
    api<{ sales: SaleRecord[]; hasMore: boolean }>('sales?page=' + page)
      .then((data) => {
        if (!active) return;
        setResult(data);
        const targetId = printRequest?.id && printRequest.id !== 'latest' ? printRequest.id : receiptId;
        if (printRequest && Date.now() - printRequest.seq < 10000) {
          const match = (targetId ? data.sales.find((s) => s.id === targetId) : null) || data.sales[0];
          if (match) {
            setSelected(match);
            setTimeout(() => printReceipt(match, products), 100);
          }
          onPrintHandled?.();
        } else if (openReceiptSeq > 0 && receiptId) {
          const match = data.sales.find((s) => s.id === receiptId);
          if (match) setSelected(match);
          onOpenReceiptHandled?.();
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [page, openReceiptSeq, printRequest?.seq]);

  const filteredSales =
    result?.sales.filter((s) => {
      if (!filter.trim()) return true;
      const q = filter.trim().toLowerCase();
      return s.id.toLowerCase().includes(q) || s.day.toLowerCase().includes(q);
    }) || [];

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Saved Receipts & Bills</CardTitle>
              <p className="text-xs text-stone-500">Click any receipt to view its full itemized breakdown.</p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <Input
                type="search"
                placeholder="Filter by date or bill #…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="pl-9 h-9"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          )}
          {!result && !error && <p className="text-sm text-stone-500 py-6 text-center">Loading sales…</p>}
          {result && !filteredSales.length && (
            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/70 p-8 text-center text-sm text-stone-500">
              No saved sales found.
            </div>
          )}

          {filteredSales.length > 0 && (
            <div className="divide-y divide-stone-100 rounded-xl border border-stone-200 overflow-hidden">
              {filteredSales.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelected(s)}
                  className="flex w-full items-center justify-between gap-4 bg-white px-4 py-3.5 text-left hover:bg-emerald-50/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-900">
                      <ReceiptText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-stone-900">#{s.id.slice(-8)}</span>
                        <Badge variant="outline" className="text-[11px]">
                          {s.lines.length} {s.lines.length === 1 ? 'item' : 'items'}
                        </Badge>
                        {s.id === receiptId && <Badge variant="secondary">Latest</Badge>}
                      </div>
                      <p className="text-xs text-stone-500">{s.day}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-stone-900">{money(s.total)}</div>
                    <span className="text-xs text-emerald-800 font-medium">View bill →</span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {(page > 0 || result?.hasMore) && (
            <nav aria-label="Sales pages" className="flex items-center justify-between border-t border-stone-200 pt-3">
              <span className="text-xs text-stone-500">Page {page + 1}</span>
              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="sm" disabled={!page} onClick={() => setPage(page - 1)}>
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={!result?.hasMore} onClick={() => setPage(page + 1)}>
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </nav>
          )}
        </CardContent>
      </Card>

      {/* Rich Receipt Modal */}
      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        mode="modal"
        title={selected ? `Receipt #${selected.id.slice(-8)}` : 'Receipt'}
        description={selected ? `Saved on ${selected.day} · Full ID: ${selected.id}` : undefined}
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-xl border border-stone-200 divide-y divide-stone-100">
              {selected.lines.map((l, i) => {
                const p = products.find((prod) => prod.id === l.id);
                const lineTotal = p ? Math.round(p.price * l.quantity) : null;
                return (
                  <div key={i} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <div className="font-medium text-stone-900">{p?.name || l.id}</div>
                      <div className="text-xs text-stone-500">
                        {l.quantity} {p?.unit || ''} {p ? `× ${money(p.price)}` : ''}
                      </div>
                    </div>
                    <div className="font-semibold text-stone-900">{lineTotal !== null ? money(lineTotal) : '—'}</div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-3 border border-emerald-200">
              <span className="font-semibold text-emerald-950">Total Paid</span>
              <strong className="text-xl font-bold text-emerald-950">{money(selected.total)}</strong>
            </div>

            <div className="flex flex-wrap gap-2 pt-1 print:hidden">
              <Button variant="outline" className="flex-1" onClick={() => printReceipt(selected, products)}>
                <Printer className="h-4 w-4" />
                Print receipt
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  const lines = selected.lines
                    .map((l) => {
                      const p = products.find((prod) => prod.id === l.id);
                      const rate = l.unitPrice ?? p?.price ?? 0;
                      const lt = p ? money(Math.round(rate * l.quantity)) : '';
                      return `• ${p?.name || l.id}: ${l.quantity} ${p?.unit || ''} ${lt ? `(${lt})` : ''}`;
                    })
                    .join('\n');
                  const text = `Kirana Wise Receipt #${selected.id.slice(-8)} (${selected.day})\n${lines}\nTotal: ${money(selected.total)}`;
                  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
                }}
              >
                <Share2 className="h-4 w-4" />
                Share on WhatsApp
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
