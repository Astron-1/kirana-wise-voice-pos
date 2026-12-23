import React from 'react';
import { PackagePlus, Pencil, Search, ChevronLeft, ChevronRight, Power } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Select } from './ui/select';
import { Badge } from './ui/badge';
import { Dialog } from './ui/dialog';
import type { Product, Unit } from '../types';
import { available, money } from '../lib/format';

export type ProductFormState = {
  id?: string;
  name: string;
  brand: string;
  category?: string;
  custom_aliases?: string;
  unit: Unit | string;
  price: string;
  stock: string;
  photo: string;
};

type InventoryViewProps = {
  products: Product[];
  visibleProducts: Product[];
  totalMatches: number;
  currentPage: number;
  lastPage: number;
  pageSize: number;
  search: string;
  brand: string;
  brands: string[];
  locked: boolean;
  sheetMode: 'closed' | 'add' | 'edit' | 'receive';
  form: ProductFormState;
  receipt: { id: string; quantity: string };
  onSearchChange: (val: string) => void;
  onBrandChange: (val: string) => void;
  onPageChange: (page: number) => void;
  onOpenAdd: () => void;
  onOpenEdit: (p: Product) => void;
  onOpenReceive: (p?: Product) => void;
  onToggleAvailability?: (p: Product) => void;
  onCloseSheet: () => void;
  onFormChange: (next: ProductFormState) => void;
  onSubmitProduct: () => void;
  onReceiptChange: (next: { id: string; quantity: string }) => void;
  onSubmitReceipt: () => void;
  onPhotoError: (msg: string) => void;
  getProduct: (id: string) => Product | undefined;
};

export function InventoryView({
  products,
  visibleProducts,
  totalMatches,
  currentPage,
  lastPage,
  pageSize,
  search,
  brand,
  brands,
  locked,
  sheetMode,
  form,
  receipt,
  onSearchChange,
  onBrandChange,
  onPageChange,
  onOpenAdd,
  onOpenEdit,
  onToggleAvailability,
  onCloseSheet,
  onFormChange,
  onSubmitProduct,
  onReceiptChange,
  onSubmitReceipt,
  onPhotoError,
  getProduct,
}: InventoryViewProps) {
  const start = currentPage * pageSize + 1;
  const end = Math.min((currentPage + 1) * pageSize, totalMatches);
  const selectedReceiveProduct = getProduct(receipt.id);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Cafe Menu</CardTitle>
              <p className="text-xs text-stone-500">
                {totalMatches ? `Showing ${start}–${end} of ${totalMatches} menu items` : '0 menu items'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={locked} onClick={onOpenAdd}>
                <PackagePlus className="h-4 w-4" />
                Add menu item
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-7">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <Input
                type="search"
                aria-label="Find a menu item"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search momos, coffee, fries…"
                className="pl-9"
              />
            </div>
            <div className="sm:col-span-5">
              <Select aria-label="Category" value={brand} onChange={(e) => onBrandChange(e.target.value)}>
                <option value="">All categories</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {visibleProducts.length > 0 ? (
            <>
              {/* Mobile-First Cards (< md) */}
              <div className="grid grid-cols-1 gap-2.5 md:hidden">
                {visibleProducts.map((p) => {
                  const qty = available(p);
                  const isAvailable = p.available !== false && qty > 0;
                  return (
                    <div key={p.id} className="rounded-xl border border-stone-200 bg-white p-3 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {p.photo ? (
                            <img src={p.photo} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover border border-stone-200" />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-xs font-semibold text-stone-500">
                              {p.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-sm leading-snug break-words text-stone-900">{p.name}</div>
                            <div className="text-xs text-stone-500">
                              {p.category || p.brand || 'Menu'} · <strong className="text-stone-800">{money(p.price)}</strong>/{p.unit}
                            </div>
                          </div>
                        </div>
                        <Badge variant={isAvailable ? 'secondary' : 'destructive'} className="shrink-0 text-[10px]">
                          {isAvailable ? 'Available' : 'Sold Out'}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-2">
                        {onToggleAvailability && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={locked}
                            onClick={() => onToggleAvailability(p)}
                            className="h-8 flex-1 text-xs"
                          >
                            <Power className="h-3.5 w-3.5" />
                            {isAvailable ? 'Mark Sold Out' : 'Mark Available'}
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={locked}
                          onClick={() => onOpenEdit(p)}
                          className="h-8 px-3 text-xs"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop / Landscape Table (md+) */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-stone-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wider text-stone-500 border-b border-stone-200">
                    <tr>
                      <th className="px-4 py-3">Menu Item</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 bg-white">
                    {visibleProducts.map((p) => {
                      const qty = available(p);
                      const isAvailable = p.available !== false && qty > 0;
                      return (
                        <tr key={p.id} className="hover:bg-stone-50/80 transition-colors">
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-3">
                              {p.photo ? (
                                <img
                                  src={p.photo}
                                  alt=""
                                  className="h-9 w-9 shrink-0 rounded-lg object-cover border border-stone-200"
                                />
                              ) : (
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-xs font-semibold text-stone-500">
                                  {p.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-medium text-stone-900 truncate max-w-xs">{p.name}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-stone-600">{p.category || p.brand || <span className="text-stone-400">—</span>}</td>
                          <td className="px-4 py-2.5 font-medium text-stone-900 whitespace-nowrap">
                            {money(p.price)} <span className="text-xs font-normal text-stone-500">/ {p.unit}</span>
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <Badge variant={isAvailable ? 'secondary' : 'destructive'}>
                              {isAvailable ? 'Available' : 'Sold Out'}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {onToggleAvailability && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={locked}
                                  onClick={() => onToggleAvailability(p)}
                                  aria-label={`Toggle availability for ${p.name}`}
                                >
                                  <Power className="h-3.5 w-3.5" />
                                  <span>{isAvailable ? 'Pause' : 'Enable'}</span>
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={locked}
                                onClick={() => onOpenEdit(p)}
                                aria-label={`Edit ${p.name}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/70 p-8 text-center">
              <p className="text-sm text-stone-600">No matching products.</p>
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

      {/* Non-blocking Slide-over Sheet so the product list remains visible */}
      <Dialog
        open={sheetMode === 'add' || sheetMode === 'edit'}
        onClose={onCloseSheet}
        mode="sheet"
        title={sheetMode === 'edit' ? 'Edit product' : 'Add a product'}
        description="The product list stays visible on the left so you can avoid duplicates."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitProduct();
          }}
        >
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Product name and pack size</label>
            <Input
              required
              placeholder="e.g. Salt 1 kg"
              value={form.name}
              onChange={(e) => onFormChange({ ...form, name: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-stone-700">Category</label>
              <Input
                placeholder="e.g. Steamed Momos"
                value={form.category || ''}
                onChange={(e) => onFormChange({ ...form, category: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-stone-700">Brand (optional)</label>
              <Input
                placeholder="e.g. Momora"
                value={form.brand}
                onChange={(e) => onFormChange({ ...form, brand: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Spoken nicknames (comma-separated)</label>
            <Input
              placeholder="e.g. lal wala, chhoti chai"
              value={form.custom_aliases || ''}
              onChange={(e) => onFormChange({ ...form, custom_aliases: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-stone-700">Selling unit</label>
              <Select value={form.unit} onChange={(e) => onFormChange({ ...form, unit: e.target.value })}>
                {['plate', 'half', 'full', 'cup', 'bottle', 'bowl', 'combo', 'piece', 'packet', 'kg'].map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-stone-700">Price per unit (₹)</label>
              <Input
                required
                type="number"
                min={0.01}
                step={0.01}
                value={form.price}
                onChange={(e) => onFormChange({ ...form, price: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">
              {sheetMode === 'edit' ? 'Current stock' : 'Opening stock'} ({form.unit})
            </label>
            <Input
              required
              type="number"
              min={0}
              step={form.unit === 'kg' ? 0.001 : 1}
              value={form.stock}
              onChange={(e) => onFormChange({ ...form, stock: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Product photo (optional)</label>
            <Input
              type="file"
              accept="image/jpeg,image/webp,image/png"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (f.size > 2000000) {
                  onPhotoError('Choose a photo under 2 MB.');
                  return;
                }
                const r = new FileReader();
                r.onload = () => onFormChange({ ...form, photo: String(r.result) });
                r.readAsDataURL(f);
              }}
            />
            {form.photo && (
              <img
                src={form.photo}
                alt="Product preview"
                className="mt-2 h-16 w-16 rounded-lg object-cover border border-stone-200"
              />
            )}
          </div>

          <div className="flex gap-2 pt-2">
            <Button type="submit" className="flex-1" disabled={locked}>
              {sheetMode === 'edit' ? 'Save changes' : 'Add product'}
            </Button>
            <Button type="button" variant="outline" onClick={onCloseSheet}>
              Cancel
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={sheetMode === 'receive'}
        onClose={onCloseSheet}
        mode="sheet"
        title="Receive stock"
        description="Add incoming stock to an existing catalog product."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitReceipt();
          }}
        >
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Product</label>
            <Select
              required
              value={receipt.id}
              onChange={(e) => onReceiptChange({ ...receipt, id: e.target.value })}
            >
              <option value="">Select product</option>
              {products.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name} ({available(p)} {p.unit} in stock)
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">
              Quantity received {selectedReceiveProduct ? `(${selectedReceiveProduct.unit})` : ''}
            </label>
            <Input
              required
              type="number"
              min={selectedReceiveProduct?.unit === 'kg' ? 0.001 : 1}
              step={selectedReceiveProduct?.unit === 'kg' ? 0.001 : 1}
              value={receipt.quantity}
              onChange={(e) => onReceiptChange({ ...receipt, quantity: e.target.value })}
            />
          </div>

          <div className="flex gap-2 pt-2">
            <Button type="submit" className="flex-1" disabled={locked}>
              Confirm delivery
            </Button>
            <Button type="button" variant="outline" onClick={onCloseSheet}>
              Cancel
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
