import React from 'react';
import { PackagePlus, ArrowDownToLine, Pencil, Search, ChevronLeft, ChevronRight } from 'lucide-react';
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
  onOpenReceive,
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
              <CardTitle>Shop Inventory</CardTitle>
              <p className="text-xs text-stone-500">
                {totalMatches ? `Showing ${start}–${end} of ${totalMatches} products` : '0 products'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" disabled={locked || !products.length} onClick={() => onOpenReceive()}>
                <ArrowDownToLine className="h-4 w-4" />
                Receive stock
              </Button>
              <Button size="sm" disabled={locked} onClick={onOpenAdd}>
                <PackagePlus className="h-4 w-4" />
                Add product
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
                aria-label="Find a product"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search namak, Tata, 500 ml…"
                className="pl-9"
              />
            </div>
            <div className="sm:col-span-5">
              <Select aria-label="Company" value={brand} onChange={(e) => onBrandChange(e.target.value)}>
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
            <div className="overflow-x-auto rounded-xl border border-stone-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wider text-stone-500 border-b border-stone-200">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 hidden sm:table-cell">Company</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 bg-white">
                  {visibleProducts.map((p) => {
                    const qty = available(p);
                    const lowStock = qty <= 2;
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
                              <div className="font-medium text-stone-900 truncate max-w-[220px] sm:max-w-xs">
                                {p.name}
                              </div>
                              <div className="text-xs text-stone-400 sm:hidden">{p.brand || 'General'}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-stone-600 hidden sm:table-cell">
                          {p.brand || <span className="text-stone-400">—</span>}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-stone-900 whitespace-nowrap">
                          {money(p.price)} <span className="text-xs font-normal text-stone-500">/ {p.unit}</span>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <Badge variant={qty <= 0 ? 'destructive' : lowStock ? 'warning' : 'secondary'}>
                            {qty} {p.unit}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={locked}
                              onClick={() => onOpenReceive(p)}
                              aria-label={`Receive ${p.name}`}
                            >
                              +Stock
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={locked}
                              onClick={() => onOpenEdit(p)}
                              aria-label={`Edit ${p.name}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span className="hidden md:inline">Edit</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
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

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Company or brand</label>
            <Input
              placeholder="e.g. Tata"
              value={form.brand}
              onChange={(e) => onFormChange({ ...form, brand: e.target.value })}
            />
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
                {['packet', 'piece', 'kg'].map((u) => (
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
