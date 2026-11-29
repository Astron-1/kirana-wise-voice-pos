import React from 'react';
import { Plus, Search, ChevronLeft, ChevronRight, PackagePlus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Select } from './ui/select';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import type { Line, Product } from '../types';
import { available, money } from '../lib/format';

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
          <CardTitle>Product Catalog</CardTitle>
          <span className="text-xs font-medium text-stone-500">
            {totalMatches ? `${start}–${end} of ${totalMatches}` : '0 products'}
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="relative sm:col-span-7">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <Input
              type="search"
              aria-label="Find a product"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search namak, Tata, 500 ml…"
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-5">
            <Select
              aria-label="Company"
              value={brand}
              onChange={(e) => onBrandChange(e.target.value)}
            >
              <option value="">All companies</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {visibleProducts.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {visibleProducts.map((p) => {
              const inBill = billLines.find((l) => l.id === p.id)?.quantity || 0;
              const stockLeft = available(p);
              const disabled = locked || stockLeft <= inBill;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onAddItem(p)}
                  aria-label={`Add ${p.name} to bill`}
                  className="group flex items-center gap-3 rounded-xl border border-stone-200 bg-white p-3 text-left transition-all hover:border-emerald-600/50 hover:bg-emerald-50/40 cursor-pointer disabled:opacity-45 disabled:cursor-default"
                >
                  {p.photo ? (
                    <img src={p.photo} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover border border-stone-200" />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-xs font-semibold text-stone-500">
                      {p.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    {p.brand && (
                      <div className="truncate text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                        {p.brand}
                      </div>
                    )}
                    <div className="truncate text-sm font-semibold text-stone-900">{p.name}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-stone-500">
                      <span className="font-medium text-stone-700">
                        {money(p.price)}/{p.unit}
                      </span>
                      <span>·</span>
                      <span className={stockLeft <= 2 ? 'text-amber-700 font-medium' : ''}>
                        {stockLeft} {p.unit} left
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-900 group-hover:bg-emerald-900 group-hover:text-white transition-colors">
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
