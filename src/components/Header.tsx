import React, { useState } from 'react';
import { Volume2, VolumeX, Store, BarChart3, Package, ReceiptText, ShoppingBag, Settings2, Info, Radio, Tag, Sparkles, Printer, Users, ClipboardList } from 'lucide-react';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { AdminModal } from './AdminModal';
import { money } from '../lib/format';

export type TabKey = 'Counter' | 'Orders' | 'Inventory' | 'Offers' | 'Sales' | 'Customers' | 'Reports';

type HeaderProps = {
  shopName?: string;
  tab: TabKey;
  onTabChange: (tab: TabKey) => void;
  todayPaise: number;
  sound: boolean;
  onToggleSound: () => void;
  liveActive: boolean;
  adminOpen: boolean;
  onAdminOpenChange: (open: boolean) => void;
  onAdminUpdated: () => void;
  onLogout: () => void;
};

const tabs: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'Counter', label: 'Home', icon: ShoppingBag },
  { key: 'Orders', label: 'Order Book', icon: ClipboardList },
  { key: 'Inventory', label: 'Menu', icon: Package },
  { key: 'Offers', label: 'Offers', icon: Tag },
  { key: 'Sales', label: 'Sales', icon: ReceiptText },
  { key: 'Customers', label: 'Customers', icon: Users },
  { key: 'Reports', label: 'Reports', icon: BarChart3 },
];

export function Header({
  shopName = 'Momora',
  tab,
  onTabChange,
  todayPaise,
  sound,
  onToggleSound,
  liveActive,
  adminOpen,
  onAdminOpenChange,
  onAdminUpdated,
  onLogout,
}: HeaderProps) {
  const [guideOpen, setGuideOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-950 text-yellow-400 font-bold shadow-xs">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-zinc-950">{shopName}</span>
                <span className="hidden rounded-full bg-yellow-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-950 border border-yellow-300 sm:inline-block">
                  Cafe POS
                </span>
              </div>
              <p className="text-xs text-stone-500">
                Today’s sales: <strong className="text-zinc-950">{money(todayPaise)}</strong>
              </p>
            </div>
          </div>

          <nav
            className="hidden sm:flex sm:w-auto sm:items-center gap-1 rounded-xl bg-stone-100 p-1"
            aria-label="Main navigation"
          >
            {tabs.map(({ key, label, icon: Icon }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={liveActive}
                  aria-pressed={active}
                  onClick={() => onTabChange(key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    active ? 'bg-zinc-950 text-yellow-400 shadow-xs' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Button
              variant={sound ? 'secondary' : 'outline'}
              size="sm"
              aria-label="Spoken replies"
              aria-pressed={sound}
              onClick={onToggleSound}
              className="h-9"
            >
              {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              <span className="hidden md:inline">{sound ? 'Sound on' : 'Sound off'}</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => onAdminOpenChange(true)}
              title="Backend Admin & AI Config"
              aria-label="Backend Admin Settings"
              className="h-9"
            >
              <Settings2 className="h-4 w-4" />
              <span className="hidden sm:inline">Admin</span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setGuideOpen(true)}
              title="Features & Guide"
              aria-label="Features and Guide"
              className="h-9 shadow-xs"
            >
              <Info className="h-4 w-4 shrink-0 text-zinc-950" />
              <span className="font-semibold">Guide</span>
            </Button>
          </div>
        </div>
      </header>

      <AdminModal
        open={adminOpen}
        onClose={() => onAdminOpenChange(false)}
        onUpdated={onAdminUpdated}
        onLogout={onLogout}
      />

      <Dialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        mode="modal"
        title={`${shopName} — Voice POS Guide`}
        description="Hands-free cafe billing, menu management, and sales."
      >
        <div className="space-y-2.5 text-sm text-stone-700">
          <div className="flex items-start gap-3 rounded-xl bg-yellow-50/70 border border-yellow-300 p-3">
            <Radio className="h-4 w-4 text-zinc-900 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-zinc-950">Full AI Live Mode</div>
              <p className="text-xs text-stone-600">
                Start Live Mode to take orders hands-free in Hindi, Hinglish, or English—or use the single-command mic anytime.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-stone-50 border border-stone-200 p-3">
            <Tag className="h-4 w-4 text-zinc-900 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-stone-900">Voice Billing & Combos</div>
              <p className="text-xs text-stone-600">
                Say <em>“Do half veg steam aur ek hot coffee”</em> or <em>“Ek Friends Combo add karo”</em>.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-stone-50 border border-stone-200 p-3">
            <Sparkles className="h-4 w-4 text-zinc-900 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-stone-900">Spoken Nicknames</div>
              <p className="text-xs text-stone-600">
                Save local nicknames on any menu item so your team can speak naturally.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-stone-50 border border-stone-200 p-3">
            <Printer className="h-4 w-4 text-zinc-900 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-stone-900">Receipts & WhatsApp</div>
              <p className="text-xs text-stone-600">
                Print bills or share itemized receipts directly on WhatsApp from <strong>Sales</strong>.
              </p>
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
