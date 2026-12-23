import React, { useState } from 'react';
import { Tag, Plus, Pencil, Trash2, Power } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Input } from './ui/input';
import { Select } from './ui/select';
import { Dialog } from './ui/dialog';
import { money } from '../lib/format';
import { api } from '../lib/api';
import type { OfferRecord } from '../types';

type OffersViewProps = {
  offers: OfferRecord[];
  onOffersUpdated: (offers: OfferRecord[]) => void;
};

type OfferForm = {
  id?: string;
  title: string;
  offer_type: 'combo' | 'bogo' | 'threshold' | 'percent';
  description: string;
  price: string;
  discount_paise: string;
  discount_percent: string;
  min_order_paise: string;
  active: boolean;
};

const blankOffer: OfferForm = {
  title: '',
  offer_type: 'combo',
  description: '',
  price: '',
  discount_paise: '',
  discount_percent: '',
  min_order_paise: '',
  active: true,
};

export function OffersView({ offers, onOffersUpdated }: OffersViewProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [form, setForm] = useState<OfferForm>(blankOffer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function openNew() {
    setForm(blankOffer);
    setError('');
    setSheetOpen(true);
  }

  function openEdit(o: OfferRecord) {
    setForm({
      id: o.id,
      title: o.title,
      offer_type: o.offer_type,
      description: o.description,
      price: o.price ? String(o.price / 100) : '',
      discount_paise: o.discount_paise ? String(o.discount_paise / 100) : '',
      discount_percent: o.discount_percent ? String(o.discount_percent) : '',
      min_order_paise: o.min_order_paise ? String(o.min_order_paise / 100) : '',
      active: o.active,
    });
    setError('');
    setSheetOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api<{ offers: OfferRecord[] }>('offers', {
        id: form.id,
        title: form.title,
        offer_type: form.offer_type,
        description: form.description,
        price: Number(form.price || 0),
        discount_paise: Number(form.discount_paise || 0),
        discount_percent: Number(form.discount_percent || 0),
        min_order_paise: Number(form.min_order_paise || 0),
        active: form.active,
      });
      onOffersUpdated(res.offers);
      setSheetOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(o: OfferRecord) {
    const res = await api<{ offers: OfferRecord[] }>('offers', {
      id: o.id,
      title: o.title,
      offer_type: o.offer_type,
      description: o.description,
      price: o.price / 100,
      discount_paise: o.discount_paise / 100,
      discount_percent: o.discount_percent,
      min_order_paise: o.min_order_paise / 100,
      items: o.items,
      active: !o.active,
    });
    onOffersUpdated(res.offers);
  }

  async function handleDelete(id: string) {
    const res = await api<{ offers: OfferRecord[] }>(`offers/${id}`, undefined, 'DELETE');
    onOffersUpdated(res.offers);
  }

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Combos & Offers</CardTitle>
              <p className="text-xs text-stone-500">Manage combo deals, threshold discounts, and seasonal specials.</p>
            </div>
            <Button size="sm" onClick={openNew}>
              <Plus className="h-4 w-4" />
              Add Offer
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {!offers.length ? (
            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center text-sm text-stone-500">
              No offers configured yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {offers.map((o) => (
                <div
                  key={o.id}
                  className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                    o.active ? 'bg-white border-stone-200' : 'bg-stone-50 border-stone-200 opacity-70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-stone-900">{o.title}</span>
                        <Badge variant={o.active ? 'default' : 'outline'} className="text-[10px] uppercase">
                          {o.offer_type}
                        </Badge>
                      </div>
                      {o.description && <p className="text-xs text-stone-600 mt-1">{o.description}</p>}
                    </div>
                    <div className="text-right shrink-0">
                      {o.price > 0 && <div className="font-bold text-zinc-950">{money(o.price)}</div>}
                      {o.discount_paise > 0 && <div className="font-bold text-zinc-950">-{money(o.discount_paise)}</div>}
                      {o.discount_percent > 0 && <div className="font-bold text-zinc-950">{o.discount_percent}% OFF</div>}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-stone-100 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={o.active ? 'secondary' : 'outline'}
                      onClick={() => toggleActive(o)}
                      className="h-8 text-xs"
                    >
                      <Power className="h-3.5 w-3.5" />
                      {o.active ? 'Active' : 'Paused'}
                    </Button>
                    <div className="flex items-center gap-1">
                      <Button type="button" size="sm" variant="ghost" onClick={() => openEdit(o)} className="h-8 px-2.5 text-xs">
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDelete(o.id)}
                        className="h-8 px-2 text-xs text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        mode="sheet"
        title={form.id ? 'Edit Offer / Combo' : 'New Offer / Combo'}
      >
        <form className="space-y-4" onSubmit={handleSave}>
          {error && <p className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700">{error}</p>}
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Title</label>
            <Input required placeholder="e.g. Friends Combo" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Offer Type</label>
            <Select
              value={form.offer_type}
              onChange={(e) => setForm({ ...form, offer_type: e.target.value as OfferForm['offer_type'] })}
            >
              <option value="combo">Fixed Price Combo</option>
              <option value="threshold">Min Order ₹ Off</option>
              <option value="bogo">Buy X Get Y</option>
              <option value="percent">Percent Discount</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Description</label>
            <Input
              placeholder="e.g. 8 pcs Veg Fried Momos + Salted Fries"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          {form.offer_type === 'combo' && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-stone-700">Combo Price (₹)</label>
              <Input type="number" min={0} step={1} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </div>
          )}

          {form.offer_type === 'threshold' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-stone-700">Min Order (₹)</label>
                <Input
                  type="number"
                  min={0}
                  value={form.min_order_paise}
                  onChange={(e) => setForm({ ...form, min_order_paise: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-stone-700">Discount (₹)</label>
                <Input
                  type="number"
                  min={0}
                  value={form.discount_paise}
                  onChange={(e) => setForm({ ...form, discount_paise: e.target.value })}
                />
              </div>
            </div>
          )}

          {form.offer_type === 'percent' && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-stone-700">Percent Off (%)</label>
              <Input
                type="number"
                min={1}
                max={100}
                value={form.discount_percent}
                onChange={(e) => setForm({ ...form, discount_percent: e.target.value })}
              />
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button type="submit" className="flex-1" disabled={busy}>
              <Tag className="h-4 w-4" />
              {busy ? 'Saving…' : 'Save Offer'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
