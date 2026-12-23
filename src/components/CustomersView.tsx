import React, { useState } from 'react';
import { Users, Plus, Search, Phone, Award, ChevronLeft, ChevronRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import { Dialog } from './ui/dialog';
import { api } from '../lib/api';
import type { CustomerRecord } from '../types';

type CustomersViewProps = {
  customers: CustomerRecord[];
  onCustomersUpdated: () => void;
};

export function CustomersView({ customers, onCustomersUpdated }: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = 18;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
  });
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('customers', { name: name.trim(), phone: phone.trim(), notes: notes.trim() });
      setName('');
      setPhone('');
      setNotes('');
      setOpen(false);
      onCustomersUpdated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Customers (Optional)</CardTitle>
              <p className="text-xs text-stone-500">Save regular customers by name or mobile—ready for future loyalty points.</p>
            </div>
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Customer
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <Input
              type="search"
              placeholder="Search by name or mobile…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              className="pl-9"
            />
          </div>

          {!visible.length ? (
            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center text-sm text-stone-500">
              No customers saved yet. Customers are completely optional—add regulars anytime.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((c) => (
                <div key={c.id} className="rounded-xl border border-stone-200 bg-white p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-yellow-50 text-zinc-950">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {c.tag_id && (
                          <span className="rounded bg-zinc-950 px-1.5 py-0.5 text-[10px] font-bold text-yellow-400">
                            {c.tag_id}
                          </span>
                        )}
                        <span className="font-semibold text-sm text-stone-900 truncate">{c.name || 'Guest'}</span>
                      </div>
                      {c.phone && (
                        <div className="text-xs text-stone-500 flex items-center gap-1">
                          <Phone className="h-3 w-3" /> {c.phone}
                        </div>
                      )}
                    </div>
                  </div>
                  <Badge variant="secondary" className="shrink-0 text-[11px]">
                    <Award className="h-3 w-3" />
                    {c.points} pts
                  </Badge>
                </div>
              ))}
            </div>
          )}

          {lastPage > 0 && (
            <div className="flex items-center justify-between border-t border-stone-200 pt-3">
              <span className="text-xs text-stone-500">
                Page {currentPage + 1} of {lastPage + 1} ({filtered.length} total)
              </span>
              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="sm" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </Button>
                <Button variant="outline" size="sm" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        mode="sheet"
        title="Add Customer"
        description="Enter a name, mobile number, or both."
      >
        <form className="space-y-4" onSubmit={handleSave}>
          {error && <p className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700">{error}</p>}
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Name (optional if mobile entered)</label>
            <Input placeholder="e.g. Rahul" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Mobile Number (optional if name entered)</label>
            <Input type="tel" inputMode="tel" placeholder="e.g. 9876543210" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Notes (optional)</label>
            <Input placeholder="e.g. Extra spicy chutney" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex gap-2 pt-2">
            <Button type="submit" className="flex-1" disabled={busy || (!name.trim() && !phone.trim())}>
              {busy ? 'Saving…' : 'Save Customer'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
