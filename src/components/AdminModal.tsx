import React, { useEffect, useState } from 'react';
import { ShieldCheck, LogOut, Loader2, DatabaseBackup, Download, Trash2, Wrench } from 'lucide-react';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Select } from './ui/select';
import { api } from '../lib/api';
import type { AdminConfig } from '../types';

type AdminModalProps = {
  open: boolean;
  onClose: () => void;
  onUpdated: () => void;
  onLogout: () => void;
};

export function AdminModal({ open, onClose, onUpdated, onLogout }: AdminModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [cfg, setCfg] = useState<AdminConfig | null>(null);

  const [shopName, setShopName] = useState('Momora');
  const [shopTagline, setShopTagline] = useState('');
  const [businessType, setBusinessType] = useState('cafe');
  const [activeProvider, setActiveProvider] = useState('gemini');
  const [geminiModel, setGeminiModel] = useState('gemini-3.5-flash-lite');
  const [geminiLiveModel, setGeminiLiveModel] = useState('gemini-3.8-live');
  const [geminiKey, setGeminiKey] = useState('');
  const [sarvamKey, setSarvamKey] = useState('');
  const [groqKey, setGroqKey] = useState('');
  const [groqModel, setGroqModel] = useState('llama-3.3-70b-versatile');
  const [colabUrl, setColabUrl] = useState('');
  const [colabSttUrl, setColabSttUrl] = useState('');
  const [colabModel, setColabModel] = useState('qwen2.5:7b');
  const [newPin, setNewPin] = useState('');
  const [confirmReset, setConfirmReset] = useState<'' | 'clear_activity' | 'reseed_menu'>('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setMsg('');
    setNewPin('');
    setConfirmReset('');
    setShowAdvanced(false);
    setGeminiKey('');
    setSarvamKey('');
    setGroqKey('');
    api<AdminConfig>('admin/config')
      .then((data) => {
        setCfg(data);
        setShopName(data.shop?.name || 'Momora');
        setShopTagline(data.shop?.tagline || '');
        setBusinessType(data.shop?.business_type || 'cafe');
        setActiveProvider(data.active_provider || 'gemini');
        setGeminiModel(data.gemini_model || 'gemini-3.5-flash-lite');
        setGeminiLiveModel(data.gemini_live_model || 'gemini-3.8-live');
        setGroqModel(data.groq_model || 'llama-3.3-70b-versatile');
        setColabUrl(data.colab_url || '');
        setColabSttUrl(data.colab_stt_url || '');
        setColabModel(data.colab_model || 'qwen2.5:7b');
      })
      .catch((e) => setMsg((e as Error).message))
      .finally(() => setLoading(false));
  }, [open]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      await api(
        'admin/config',
        {
          shop_name: shopName,
          shop_tagline: shopTagline,
          business_type: businessType,
          active_provider: activeProvider,
          gemini_model: geminiModel,
          gemini_live_model: geminiLiveModel,
          ...(geminiKey.trim() ? { gemini_api_key: geminiKey.trim() } : {}),
          ...(sarvamKey.trim() ? { sarvam_api_key: sarvamKey.trim() } : {}),
          ...(groqKey.trim() ? { groq_api_key: groqKey.trim() } : {}),
          groq_model: groqModel,
          colab_url: colabUrl,
          colab_stt_url: colabSttUrl,
          colab_model: colabModel,
          ...(newPin.trim() ? { new_pin: newPin.trim() } : {}),
        },
        'PUT'
      );
      setMsg('Saved server configuration.');
      onUpdated();
      onClose();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      mode="modal"
      title="Backend Admin & AI Config"
      description="All API keys, models, and shop settings are stored securely on the server."
    >
      {loading ? (
        <div className="flex items-center justify-center py-8 text-sm text-stone-500 gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading config…
        </div>
      ) : (
        <form className="space-y-4 text-sm" onSubmit={handleSave}>
          {msg && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">{msg}</div>
          )}

          <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">Shop Profile</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Shop Name</label>
                <Input value={shopName} onChange={(e) => setShopName(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Business Type</label>
                <Select value={businessType} onChange={(e) => setBusinessType(e.target.value)}>
                  <option value="cafe">Cafe / Momos</option>
                  <option value="bakery">Bakery</option>
                  <option value="kirana">General / Kirana</option>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Tagline / Location</label>
              <Input value={shopTagline} onChange={(e) => setShopTagline(e.target.value)} placeholder="Pure Veg Café · Law Gate" />
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">Auto-Backup (Hourly + 7-Day Compressed)</div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  const res = await api<{
                    at: string;
                    cloud?: { provider?: string; configured?: boolean; synced?: boolean; bucket?: string; repo?: string; path?: string; error?: string };
                  }>('admin/backup', {});
                  const c = res.cloud;
                  if (c?.synced) {
                    const target = c.bucket ? `${c.bucket}/${c.path}` : `${c.repo}/${c.path}`;
                    setMsg(`Local + ${c.provider === 'supabase' ? 'Supabase' : 'GitHub'} synced (${target}) at ${new Date(res.at).toLocaleTimeString()}.`);
                  } else if (c && !c.configured) {
                    setMsg(`Local backup saved. Cloud skipped: ${c.error}`);
                  } else if (c?.error) {
                    setMsg(`Local backup saved, Cloud failed: ${c.error}`);
                  } else {
                    setMsg(`Compressed backup saved (${new Date(res.at).toLocaleTimeString()}).`);
                  }
                }}
              >
                <DatabaseBackup className="h-3.5 w-3.5" />
                Backup Now
              </Button>
              <a
                href="/api/admin/backup"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-xs font-medium text-stone-800 hover:bg-stone-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download .sqlite.gz
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? 'Saving…' : 'Save Settings'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="text-red-700 border-red-200 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              Lock / Logout
            </Button>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              title="System & AI Settings"
              aria-label="Toggle advanced system settings"
              className={`rounded-lg p-2 transition-colors cursor-pointer ${
                showAdvanced ? 'bg-zinc-950 text-yellow-400' : 'text-stone-300 hover:text-stone-600 hover:bg-stone-100'
              }`}
            >
              <Wrench className="h-4 w-4" />
            </button>
          </div>

          {showAdvanced && (
            <div className="space-y-3 border-t border-stone-200 pt-3">
              <div className="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-zinc-900" /> Server-Side AI & Models
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">Command Provider</label>
                    <Select value={activeProvider} onChange={(e) => setActiveProvider(e.target.value)}>
                      <option value="gemini">Google Gemini</option>
                      <option value="sarvam">Sarvam + Gemini</option>
                      <option value="groq">Groq Whisper + LLM</option>
                      <option value="colab">Custom SLM / OpenAI</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">Gemini Live Model</label>
                    <Input value={geminiLiveModel} onChange={(e) => setGeminiLiveModel(e.target.value)} placeholder="gemini-3.8-live" />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">Gemini Command Model</label>
                  <Input value={geminiModel} onChange={(e) => setGeminiModel(e.target.value)} placeholder="gemini-3.5-flash-lite" />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">
                    Gemini API Key {cfg?.has_gemini_key ? `(Active: ${cfg.gemini_key_preview})` : '(Not set)'}
                  </label>
                  <Input
                    type="password"
                    placeholder="Paste new key to update…"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">
                      Sarvam Key {cfg?.has_sarvam_key ? `(${cfg.sarvam_key_preview})` : '(Optional)'}
                    </label>
                    <Input type="password" placeholder="Optional…" value={sarvamKey} onChange={(e) => setSarvamKey(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">
                      Groq Key {cfg?.has_groq_key ? `(${cfg.groq_key_preview})` : '(Optional)'}
                    </label>
                    <Input type="password" placeholder="Optional…" value={groqKey} onChange={(e) => setGroqKey(e.target.value)} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">Custom SLM / OpenAI URL</label>
                    <Input type="url" placeholder="https://.../v1" value={colabUrl} onChange={(e) => setColabUrl(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-stone-700">Custom SLM Model</label>
                    <Input placeholder="qwen2.5:7b" value={colabModel} onChange={(e) => setColabModel(e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
                <label className="text-xs font-medium text-stone-700">Change Shop PIN (leave blank to keep current)</label>
                <Input
                  type="password"
                  inputMode="numeric"
                  placeholder="New PIN (4+ chars)"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                />
              </div>

              <div className="space-y-2 rounded-xl border border-red-200 bg-red-50/50 p-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-red-800">Clean / Reset Shop Data</div>
                <p className="text-[11px] text-stone-600">
                  Clear demo orders/sales before going live, or reset to the clean 64-item Momora menu (0 fake sales).
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={confirmReset === 'clear_activity' ? 'destructive' : 'outline'}
                    disabled={saving}
                    onClick={async () => {
                      if (confirmReset !== 'clear_activity') {
                        setConfirmReset('clear_activity');
                        return;
                      }
                      setSaving(true);
                      try {
                        await api('admin/reset', { mode: 'clear_activity' });
                        setConfirmReset('');
                        setMsg('Cleared all orders, sales & customers (Menu & Offers kept).');
                        onUpdated();
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {confirmReset === 'clear_activity' ? 'Confirm Clear Activity?' : 'Clear Sales & Orders'}
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant={confirmReset === 'reseed_menu' ? 'destructive' : 'outline'}
                    disabled={saving}
                    onClick={async () => {
                      if (confirmReset !== 'reseed_menu') {
                        setConfirmReset('reseed_menu');
                        return;
                      }
                      setSaving(true);
                      try {
                        await api('admin/reset', { mode: 'reseed_menu' });
                        setConfirmReset('');
                        setMsg('Reset to clean 64-item Momora menu (0 demo sales).');
                        onUpdated();
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {confirmReset === 'reseed_menu' ? 'Confirm Clean Menu Reset?' : 'Clean Reset (Menu Only)'}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </form>
      )}
    </Dialog>
  );
}
