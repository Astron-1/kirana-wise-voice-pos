import React, { useState } from 'react';
import { Volume2, VolumeX, Store, BarChart3, Package, ReceiptText, ShoppingBag, KeyRound, Info, Radio, Tag, Sparkles, Printer } from 'lucide-react';
import { Button } from './ui/button';
import { Select } from './ui/select';
import { Input } from './ui/input';
import { Dialog } from './ui/dialog';
import { money } from '../lib/format';
import { getStoredKeys, setStoredKeys } from '../lib/api';

export type TabKey = 'Counter' | 'Inventory' | 'Sales' | 'Reports';

type HeaderProps = {
  tab: TabKey;
  onTabChange: (tab: TabKey) => void;
  todayPaise: number;
  provider: string;
  geminiModel: string;
  onProviderChange: (provider: string, geminiModel?: string) => void;
  sound: boolean;
  onToggleSound: () => void;
  locked: boolean;
  liveActive: boolean;
  keysOpen: boolean;
  onKeysOpenChange: (open: boolean) => void;
  onKeysUpdated?: () => void;
};

const tabs: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'Counter', label: 'Counter', icon: ShoppingBag },
  { key: 'Inventory', label: 'Inventory', icon: Package },
  { key: 'Sales', label: 'Sales', icon: ReceiptText },
  { key: 'Reports', label: 'Reports', icon: BarChart3 },
];

export function Header({
  tab,
  onTabChange,
  todayPaise,
  provider,
  geminiModel,
  onProviderChange,
  sound,
  onToggleSound,
  locked,
  liveActive,
  keysOpen,
  onKeysOpenChange,
  onKeysUpdated,
}: HeaderProps) {
  const [guideOpen, setGuideOpen] = useState(false);
  const initial = getStoredKeys();
  const [geminiKey, setGeminiKey] = useState(initial.geminiKey);
  const [sarvamKey, setSarvamKey] = useState(initial.sarvamKey);
  const [colabUrl, setColabUrl] = useState(initial.colabUrl);
  const [colabSttUrl, setColabSttUrl] = useState(initial.colabSttUrl);
  const [colabModel, setColabModel] = useState(initial.colabModel);
  const [savedFlag, setSavedFlag] = useState(Boolean(initial.geminiKey || initial.colabUrl));

  function handleSaveKeys(e: React.FormEvent) {
    e.preventDefault();
    setStoredKeys(geminiKey, sarvamKey, colabUrl, colabModel, colabSttUrl);
    setSavedFlag(Boolean(geminiKey.trim() || colabUrl.trim()));
    onKeysUpdated?.();
    onKeysOpenChange(false);
  }

  function handleClearKeys() {
    setGeminiKey('');
    setSarvamKey('');
    setColabUrl('');
    setColabSttUrl('');
    setColabModel('qwen2.5:7b');
    setStoredKeys('', '', '', 'qwen2.5:7b', '');
    setSavedFlag(false);
    onKeysUpdated?.();
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-900 text-white font-bold shadow-xs">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold tracking-tight text-stone-900">Kirana Wise</span>
                <span className="hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 border border-emerald-200 sm:inline-block">
                  Voice-First POS
                </span>
              </div>
              <p className="text-xs text-stone-500">
                Today’s sales: <strong className="text-emerald-900">{money(todayPaise)}</strong>
              </p>
            </div>
          </div>

          <nav
            className="grid w-full grid-cols-4 gap-1 rounded-xl bg-stone-100 p-1 sm:flex sm:w-auto sm:items-center"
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
                  className={`inline-flex flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 sm:flex-row sm:gap-1.5 sm:px-3 sm:text-sm ${
                    active ? 'bg-white text-emerald-950 shadow-xs' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none">
              <label htmlFor="speech-engine" className="sr-only">
                Speech engine
              </label>
              <Select
                id="speech-engine"
                aria-label="Speech engine"
                disabled={locked}
                value={provider === 'gemini' ? `gemini:${geminiModel}` : provider}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v.startsWith('gemini:')) {
                    onProviderChange('gemini', v.slice('gemini:'.length));
                  } else {
                    onProviderChange(v);
                  }
                }}
                className="h-9 w-full min-w-0 text-xs font-medium sm:w-auto sm:min-w-[175px]"
              >
                <optgroup label="Google Gemini (Auto-Fallback)">
                  <option value="gemini:gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Recommended)</option>
                  <option value="gemini:gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (500/day)</option>
                  <option value="gemini:gemini-2.5-flash-lite">Gemini 2.5 Flash Lite</option>
                  <option value="gemini:gemini-3.8-flash">Gemini 3.8 Flash</option>
                  <option value="gemini:gemini-2.5-flash">Gemini 2.5 Flash</option>
                  <option value="gemini:gemma-4-31b-it">Gemma 4 31B (14.4K/day)</option>
                </optgroup>
                <optgroup label="Indian Languages">
                  <option value="sarvam">Sarvam + Gemini</option>
                </optgroup>
                <optgroup label="Experimental">
                  <option value="colab">Custom Runtime (OpenAI · Untested)</option>
                </optgroup>
              </Select>
            </div>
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
              variant={savedFlag ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => onKeysOpenChange(true)}
              title="Bring Your Own API Key (stored in browser only)"
              aria-label="API Key Settings"
              className="h-9"
            >
              <KeyRound className="h-4 w-4" />
              <span className="hidden sm:inline">{savedFlag ? 'Key set' : 'API Key'}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setGuideOpen(true)}
              title="Features & Guide"
              aria-label="Features and Testing Guide"
              className="h-9 border-emerald-300 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 shadow-xs"
            >
              <Info className="h-4 w-4 shrink-0 text-emerald-800" />
              <span className="font-semibold sm:hidden">Guide</span>
              <span className="hidden font-semibold sm:inline">Features & Guide</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Bring Your Own Key (BYOK) Modal */}
      <Dialog
        open={keysOpen}
        onClose={() => onKeysOpenChange(false)}
        mode="modal"
        title="Bring Your Own API Key"
        description="Keys are saved only in your browser (localStorage) and sent per request—never stored on the server."
      >
        <form className="space-y-4" onSubmit={handleSaveKeys}>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Gemini API Key (for Live Mode, Voice & AI tools)</label>
            <Input
              type="password"
              placeholder="AIza..."
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
            />
            <p className="text-xs text-stone-500">
              Free tier available at Google AI Studio. Optional if the server already has <code>GEMINI_API_KEY</code> in <code>.env</code>.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-stone-700">Sarvam API Key (optional Hindi/Hinglish STT & TTS)</label>
            <Input
              type="password"
              placeholder="Optional..."
              value={sarvamKey}
              onChange={(e) => setSarvamKey(e.target.value)}
            />
          </div>

          <div className="border-t border-stone-200 pt-3 space-y-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-stone-700">Custom Runtime URL (Experimental · Still Untested)</label>
              <Input
                type="url"
                placeholder="https://xxxx.trycloudflare.com/v1"
                value={colabUrl}
                onChange={(e) => setColabUrl(e.target.value)}
              />
              <p className="text-xs text-stone-500">
                Any OpenAI-compatible <code>/v1</code> endpoint (e.g. Colab + Ollama + Cloudflare tunnel) that supports function/tool calling. Can also be set via <code>COLAB_OPENAI_URL</code> in <code>.env</code>.
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-stone-700">Custom Runtime Whisper STT URL (optional)</label>
              <Input
                type="url"
                placeholder="https://xxxx.trycloudflare.com"
                value={colabSttUrl}
                onChange={(e) => setColabSttUrl(e.target.value)}
              />
              <p className="text-xs text-stone-500">
                Leave blank if STT and LLM share the same URL above. Otherwise paste your Whisper tunnel URL (<code>/v1/audio/transcriptions</code>).
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-stone-700">Custom Runtime Model</label>
              <Input
                placeholder="qwen2.5:7b"
                value={colabModel}
                onChange={(e) => setColabModel(e.target.value)}
              />
              <p className="text-xs text-stone-500">
                Use a tool-calling capable model such as <code>qwen2.5:7b</code> (recommended) or <code>llama3.1</code>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button type="submit" className="flex-1">
              Save in browser
            </Button>
            <Button type="button" variant="outline" onClick={handleClearKeys}>
              Clear
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Quick Judge / Tester Features & Guide Modal */}
      <Dialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        mode="modal"
        title="Kirana Wise — Features & Guide"
        description="Everything you can do by voice, dictation, or touch—with or without an API key."
      >
        <div className="space-y-2.5 text-sm text-stone-700">
          <div className="flex items-start gap-3 rounded-xl bg-emerald-50/70 border border-emerald-200 p-3">
            <Radio className="h-4 w-4 text-emerald-800 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-emerald-950">Full AI Live Mode & Hotkeys</div>
              <p className="text-xs text-stone-600">
                Tap <strong>Right Ctrl</strong> to start/pause/resume Live Mode (double-tap to end), or <strong>Right Alt</strong> for single-command mic with 1.5s auto-send. Also supports <strong>Wispr Flow</strong> dictation.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-stone-50 border border-stone-200 p-3">
            <Tag className="h-4 w-4 text-emerald-800 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-stone-900">Voice Billing & Smart Discounts</div>
              <p className="text-xs text-stone-600">
                Say <em>“Dedh kilo atta aur 2 Amul Taaza”</em>, or apply per-item/bill discounts by voice: <em>“Cheeni ₹42/kg laga do”</em>, <em>“10% discount de do”</em>, or <em>“Total pe ₹10 kam kar do”</em>.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-stone-50 border border-stone-200 p-3">
            <Sparkles className="h-4 w-4 text-emerald-800 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-stone-900">Shop Spoken Nickname Dictionary</div>
              <p className="text-xs text-stone-600">
                Teach local nicknames: <em>“Red Label Tea ka nickname lal wala rakh do”</em> → next time say <em>“Do lal wala”</em>.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-stone-50 border border-stone-200 p-3">
            <Package className="h-4 w-4 text-emerald-800 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-stone-900">Hands-Free Inventory & Reports</div>
              <p className="text-xs text-stone-600">
                Ask <em>“Kya kam stock hai?”</em>, <em>“Tata salt rate 32 kar do”</em>, or <em>“Aaj kitni sale hui?”</em>—the screen switches automatically with inline visual cards.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-stone-50 border border-stone-200 p-3">
            <Printer className="h-4 w-4 text-emerald-800 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-stone-900">Printable & WhatsApp Receipts (No Key Needed)</div>
              <p className="text-xs text-stone-600">
                91 products & 17 historical bills are pre-seeded. Say <em>“Receipt print karo”</em> or open <strong>Sales</strong> to print or share on WhatsApp. Click <strong>API Key</strong> to bring your own Gemini key.
              </p>
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
