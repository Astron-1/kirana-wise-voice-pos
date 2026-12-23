import React, { useState } from 'react';
import { Lock, Store, Loader2 } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { api } from '../lib/api';

type LoginScreenProps = {
  shopName: string;
  tagline?: string;
  onSuccess: () => void;
};

export function LoginScreen({ shopName, tagline, onSuccess }: LoginScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pin.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await api('auth/login', { pin: pin.trim() });
      onSuccess();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f6f3] flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-6 shadow-lg space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-950 text-yellow-400 shadow-sm">
            <Store className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-950">{shopName || 'Momora'}</h1>
          {tagline && <p className="text-xs text-stone-500">{tagline}</p>}
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-1.5">
            <label htmlFor="shop-pin" className="text-sm font-medium text-stone-700 flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-zinc-900" />
              Enter Shop PIN
            </label>
            <Input
              id="shop-pin"
              type="password"
              inputMode="numeric"
              autoFocus
              required
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="h-12 text-center text-lg tracking-[0.35em]"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700 border border-red-200">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full h-12 text-base rounded-xl" disabled={busy || !pin.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {busy ? 'Unlocking…' : 'Unlock Counter'}
          </Button>
        </form>

        <p className="text-center text-[11px] text-stone-400">
          Stays signed in on this device. Change PIN anytime in Backend Admin.
        </p>
      </div>
    </div>
  );
}
