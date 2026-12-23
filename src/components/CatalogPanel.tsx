import React from 'react';
import { Plus, Search, ChevronLeft, ChevronRight, PackagePlus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import type { Line, Product } from '../types';
import { money } from '../lib/format';

type CatalogPanelProps = {
  products: Product[];
  visibleProducts: Product[];
  totalMatches: number;
  currentPage: number;
  lastPage: number;
  pageSize: number;
  search: string;
  brand: string;
  brands: string[];
  billLines: Line[];
  locked: boolean;
  onSearchChange: (value: string) => void;
  onBrandChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onAddItem: (product: Product) => void;
  onGoToAddProduct: () => void;
};

export function CatalogPanel({
  products,
  visibleProducts,
  totalMatches,
  currentPage,
  lastPage,
  pageSize,
  search,
  brand,
  brands,
  billLines,
  locked,
  onSearchChange,
  onBrandChange,
  onPageChange,
  onAddItem,
  onGoToAddProduct,
}: CatalogPanelProps) {
  const start = currentPage * pageSize + 1;
  const end = Math.min((currentPage + 1) * pageSize, totalMatches);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Menu</CardTitle>
          <span className="text-xs font-medium text-stone-500">
            {totalMatches ? `${start}–${end} of ${totalMatches}` : '0 items'}
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input
            type="search"
            aria-label="Find a menu item"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search momos, coffee, fries, combo…"
            className="pl-9 h-10"
          />
        </div>

        {brands.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => onBrandChange('')}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                !brand ? 'bg-zinc-950 text-yellow-400 border-zinc-950' : 'bg-white text-stone-600 border-stone-200 hover:border-yellow-400'
              }`}
            >
              All
            </button>
            {brands.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => onBrandChange(b)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                  brand === b ? 'bg-zinc-950 text-yellow-400 border-zinc-950' : 'bg-white text-stone-600 border-stone-200 hover:border-yellow-400'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        )}

        {visibleProducts.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {visibleProducts.map((p) => {
              const inBill = billLines.find((l) => l.id === p.id)?.quantity || 0;
              const isSoldOut = p.available === false;
              const disabled = locked || isSoldOut;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onAddItem(p)}
                  aria-label={`Add ${p.name} to bill`}
                  className="group flex items-start gap-3 rounded-xl border border-stone-200 bg-white p-3 text-left transition-all hover:border-zinc-900/50 hover:bg-yellow-50/40 cursor-pointer disabled:opacity-45 disabled:cursor-default"
                >
                  {p.photo ? (
                    <img src={p.photo} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover border border-stone-200" />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-xs font-semibold text-stone-500">
                      {p.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    {(p.category || p.brand) && (
                      <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-900">
                        {p.category || p.brand}
                      </div>
                    )}
                    <div className="text-sm font-semibold leading-snug break-words text-stone-900">{p.name}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                      <span className="font-medium text-stone-700">
                        {money(p.price)}/{p.unit}
                      </span>
                      {isSoldOut && (
                        <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 border border-red-200">
                          Sold Out
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-yellow-50 text-zinc-950 group-hover:bg-zinc-950 group-hover:text-white transition-colors">
                      <Plus className="h-4 w-4" />
                    </span>
                    {inBill > 0 && (
                      <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                        {inBill}
                      </Badge>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/60 p-8 text-center">
            <p className="text-sm text-stone-600">
              {products.length ? 'No matching products found.' : 'Your catalog is empty.'}
            </p>
            {!products.length && (
              <Button className="mt-3" onClick={onGoToAddProduct}>
                <PackagePlus className="h-4 w-4" />
                Add your first product
              </Button>
            )}
          </div>
        )}

        {lastPage > 0 && (
          <div className="flex items-center justify-between border-t border-stone-200 pt-3">
            <span className="text-xs text-stone-500">
              Page {currentPage + 1} of {lastPage + 1}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                aria-label="Previous products"
                disabled={!currentPage}
                onClick={() => onPageChange(currentPage - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                aria-label="Next products"
                disabled={currentPage === lastPage}
                onClick={() => onPageChange(currentPage + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
