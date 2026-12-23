import React, { useState } from 'react';
import {
  Mic,
  Square,
  Radio,
  Send,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Pause,
  Play,
  X,
  Minimize2,
  Maximize2,
  ChevronUp,
} from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import { GenerativeCardView } from './GenerativeCardView';
import type { GenerativeCard, ToolActivity } from '../types';
import type { TabKey } from './Header';

type VoicePanelProps = {
  tab: TabKey;
  showLiveButton: boolean;
  live: string;
  livePaused: boolean;
  listening: boolean;
  busy: boolean;
  locked: boolean;
  heard: string;
  notice: string;
  text: string;
  onTextChange: (val: string) => void;
  onSendText: () => void;
  onQuickPrompt: (prompt: string) => void;
  onMicClick: () => void;
  onToggleLive: () => void;
  onToggleLivePause: () => void;
  autoEndSilence: boolean;
  onToggleAutoEnd: () => void;
  onClearOutput: () => void;
  toolActivity: ToolActivity[];
  latencyMs: number | null;
  generativeCard: GenerativeCard | null;
  onNavigate: (tab: TabKey) => void;
  minimized?: boolean;
  onToggleMinimize?: () => void;
};

const promptsByTab: Record<TabKey, string[]> = {
  Counter: ['Do half veg steam aur ek hot coffee', 'Order book pe chalo', 'Ek Friends Combo add karo'],
  Orders: ['Order 1 done kar do', 'Order 2 ka momos serve ho gaya', 'Order 1 UPI se settle karo'],
  Inventory: ['Tandoori momos khatam ho gaya', 'Hot Coffee rate 40 kar do', 'Order book pe chalo'],
  Offers: ['Kaunse combos chal rahe hain?', 'Counter pe chalo'],
  Sales: ['Last 3 bills dikhao', 'Aaj kitne bills bane?'],
  Customers: ['Counter pe chalo', 'Last 3 bills dikhao'],
  Reports: ['Aaj kitni sale hui?', 'Weekly sales summary dikhao'],
};

function SoundWave({ active }: { active: boolean }) {
  const heights = ['h-3', 'h-6', 'h-8', 'h-5', 'h-7', 'h-4', 'h-6', 'h-3'];
  return (
    <div className="flex items-center justify-center gap-1 h-8" aria-hidden="true">
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-1 rounded-full transition-all duration-300 ${
            active ? `${h} bg-yellow-500 animate-pulse` : 'h-1.5 bg-stone-300'
          }`}
          style={active ? { animationDelay: `${i * 90}ms` } : undefined}
        />
      ))}
    </div>
  );
}

export function VoicePanel({
  tab,
  showLiveButton,
  live,
  livePaused,
  listening,
  busy,
  locked,
  heard,
  notice,
  text,
  onTextChange,
  onSendText,
  onQuickPrompt,
  onMicClick,
  onToggleLive,
  onToggleLivePause,
  autoEndSilence,
  onToggleAutoEnd,
  onClearOutput,
  toolActivity,
  latencyMs,
  generativeCard,
  onNavigate,
  minimized = false,
  onToggleMinimize,
}: VoicePanelProps) {
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const activeVoice = listening || (live === 'Listening' && !livePaused);
  const hasOutput = Boolean(heard || notice || toolActivity.length > 0 || generativeCard);

  return (
    <>
      {/* MOBILE-FIRST: Floating Momora AI Pill + In-flow Response Card + Expandable Drawer (< sm) */}
      <div className="sm:hidden print:hidden">
        {/* In-flow response card so it pushes content down and NEVER covers the last Order Book card */}
        {!mobileSheetOpen && (notice || generativeCard) && (
          <div className="rounded-2xl border border-yellow-300 bg-white p-3 shadow-xs space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs font-semibold text-zinc-950 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                <span>Momora AI</span>
              </div>
              <button
                type="button"
                onClick={onClearOutput}
                aria-label="Dismiss AI message"
                className="rounded p-0.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {heard && <p className="text-[11px] text-stone-500">Heard: {heard}</p>}
            {notice && <p className="text-xs font-medium text-stone-800">{notice}</p>}
            {generativeCard && <GenerativeCardView card={generativeCard} onNavigate={onNavigate} />}
          </div>
        )}

        {/* Mobile Floating AI Action Pill: only Live + Expand arrow when idle */}
        {!mobileSheetOpen && (
          <div className="fixed bottom-[4.25rem] right-3 z-30 flex items-center gap-1 rounded-full border border-yellow-300 bg-white/95 p-1 shadow-xl backdrop-blur">
            {showLiveButton && (
              <Button
                type="button"
                size="sm"
                variant={live === 'Listening' ? 'destructive' : 'default'}
                disabled={busy || listening || live === 'Connecting' || live === 'Finishing'}
                onClick={onToggleLive}
                className="h-10 rounded-full px-3.5 text-xs font-semibold shadow-xs"
              >
                {live === 'Connecting' || live === 'Finishing' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-yellow-400" />
                ) : live === 'Listening' ? (
                  <span className="relative flex h-2.5 w-2.5">
                    {!livePaused && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-300 opacity-75" />}
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-yellow-400" />
                  </span>
                ) : (
                  <Radio className="h-4 w-4" />
                )}
                {live === 'Listening'
                  ? 'End'
                  : live === 'Connecting'
                  ? 'Connecting…'
                  : live === 'Finishing'
                  ? 'Ending…'
                  : 'Momora AI'}
              </Button>
            )}

            {live === 'Listening' && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onToggleLivePause}
                className="h-10 w-10 rounded-full p-0"
                aria-label={livePaused ? 'Resume AI' : 'Pause AI'}
              >
                {livePaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setMobileSheetOpen(true)}
              aria-label="Open Momora AI panel"
              className="h-10 w-9 rounded-full p-0 text-stone-600"
            >
              <ChevronUp className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Mobile Expanded AI Bottom Sheet */}
        {mobileSheetOpen && (
          <div className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px] flex items-end">
            <div className="w-full rounded-t-3xl bg-white p-4 pb-6 shadow-2xl space-y-3.5 max-h-[82vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant={live ? (livePaused ? 'warning' : 'default') : listening ? 'destructive' : 'secondary'}>
                    <Radio className="h-3 w-3" />
                    {live ? (livePaused ? 'Paused' : `Momora AI · ${live}`) : listening ? 'Listening…' : busy ? 'Working…' : 'Momora AI'}
                  </Badge>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Minimize AI sheet"
                  className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 cursor-pointer"
                >
                  <Minimize2 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center justify-center gap-2.5">
                {showLiveButton && (
                  <Button
                    variant={live === 'Listening' ? 'destructive' : 'default'}
                    disabled={busy || listening || live === 'Connecting' || live === 'Finishing'}
                    onClick={onToggleLive}
                    className="h-12 flex-1 rounded-full text-sm font-semibold"
                  >
                    <Radio className="h-4 w-4" />
                    {live === 'Listening' ? 'End Live Call' : live ? `${live}…` : 'Start Momora AI Live'}
                  </Button>
                )}
                {live === 'Listening' && (
                  <Button variant="outline" onClick={onToggleLivePause} className="h-12 rounded-full px-4">
                    {livePaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </Button>
                )}
                {!live && (
                  <Button
                    variant={listening ? 'destructive' : 'outline'}
                    disabled={busy}
                    onClick={onMicClick}
                    className="h-12 w-12 rounded-full p-0"
                    aria-label={listening ? 'Finish recording' : 'Single voice command'}
                  >
                    {listening ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-5 w-5 text-zinc-950" />}
                  </Button>
                )}
              </div>

              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!locked && text.trim()) onSendText();
                }}
              >
                <Input
                  value={text}
                  onChange={(e) => onTextChange(e.target.value)}
                  placeholder="Type or dictate a cafe command…"
                  className="h-10 rounded-xl"
                />
                <Button type="submit" disabled={locked || !text.trim()} className="h-10 rounded-xl px-4">
                  <Send className="h-4 w-4" />
                </Button>
              </form>

              <div className="flex flex-wrap gap-1.5">
                {promptsByTab[tab].map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={locked}
                    onClick={() => onQuickPrompt(p)}
                    className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs text-stone-700"
                  >
                    “{p}”
                  </button>
                ))}
              </div>

              {hasOutput && (
                <div className="relative space-y-2 rounded-2xl border border-stone-200 bg-stone-50 p-3 text-xs">
                  <button
                    type="button"
                    onClick={onClearOutput}
                    aria-label="Clear assistant message"
                    className="absolute right-2.5 top-2.5 rounded p-1 text-stone-400 hover:bg-stone-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                  {heard && (
                    <p className="pr-6 text-stone-600">
                      <strong>Heard:</strong> {heard}
                    </p>
                  )}
                  {notice && <p className="pr-6 font-medium text-zinc-950">{notice}</p>}
                  {generativeCard && <GenerativeCardView card={generativeCard} onNavigate={onNavigate} />}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* DESKTOP / TABLET / LANDSCAPE (sm+) */}
      <div className="hidden sm:block print:hidden">
        {minimized ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-yellow-300 bg-white px-3.5 py-2 shadow-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Badge variant={live ? (livePaused ? 'warning' : 'default') : listening ? 'destructive' : 'secondary'} className="shrink-0">
                  <Radio className="h-3 w-3" />
                  {live ? (livePaused ? 'Paused' : `Momora AI · ${live}`) : listening ? 'Listening…' : busy ? 'Working…' : 'Momora AI Ready'}
                </Badge>
                {notice && <span className="truncate text-xs text-stone-600 max-w-md">{notice}</span>}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!live && (
                  <Button type="button" size="sm" variant={listening ? 'destructive' : 'outline'} onClick={onMicClick} disabled={busy} className="h-8 rounded-full px-2.5 text-xs">
                    {listening ? <Square className="h-3 w-3 fill-current" /> : <Mic className="h-3 w-3" />}
                  </Button>
                )}
                {showLiveButton && (
                  <Button
                    type="button"
                    size="sm"
                    variant={live === 'Listening' ? 'destructive' : 'default'}
                    disabled={busy || listening || live === 'Connecting' || live === 'Finishing'}
                    onClick={onToggleLive}
                    className="h-8 rounded-full px-3 text-xs"
                  >
                    {live === 'Listening' ? 'End Call' : live ? `${live}…` : 'Momora AI'}
                  </Button>
                )}
                {live === 'Listening' && (
                  <Button type="button" size="sm" variant="outline" onClick={onToggleLivePause} className="h-8 rounded-full px-2.5 text-xs">
                    {livePaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                  </Button>
                )}
                {onToggleMinimize && (
                  <Button type="button" size="sm" variant="ghost" onClick={onToggleMinimize} aria-label="Expand AI panel" className="h-8 px-2 text-xs">
                    <Maximize2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>

            {generativeCard && (
              <div className="rounded-2xl border border-stone-200 bg-white p-3 shadow-xs">
                <GenerativeCardView card={generativeCard} onNavigate={onNavigate} />
              </div>
            )}
          </div>
        ) : (
          <section className="relative mx-auto w-full max-w-7xl rounded-3xl border border-yellow-300/80 bg-gradient-to-b from-white via-yellow-50/50 to-white p-4 sm:px-5 shadow-sm space-y-3">
            {onToggleMinimize && (
              <button
                type="button"
                onClick={onToggleMinimize}
                aria-label="Minimize AI panel"
                title="Minimize AI bar"
                className="absolute right-3 top-3 rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
              <div className="flex items-center gap-2">
                <Badge variant={live ? (livePaused ? 'warning' : 'default') : 'secondary'}>
                  {live
                    ? livePaused
                      ? 'Momora AI Paused'
                      : `Momora AI · ${live}`
                    : listening
                    ? 'Listening…'
                    : busy
                    ? 'AI Working…'
                    : 'Momora AI · Hindi, Hinglish & English'}
                </Badge>
                <SoundWave active={activeVoice || busy} />
              </div>

              <div className="flex items-center gap-2">
                {!live && (
                  <Button
                    variant={listening ? 'destructive' : 'outline'}
                    size="sm"
                    onClick={onMicClick}
                    disabled={busy}
                    className="rounded-full"
                  >
                    {listening ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-3.5 w-3.5" />}
                    <span>{listening ? 'Finish' : 'Speak'}</span>
                  </Button>
                )}
                {showLiveButton && (
                  <Button
                    variant={live === 'Listening' ? 'destructive' : 'default'}
                    size="sm"
                    disabled={busy || listening || live === 'Connecting' || live === 'Finishing'}
                    onClick={onToggleLive}
                    className="rounded-full"
                  >
                    {live === 'Connecting' || live === 'Finishing' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-yellow-400" />
                    ) : (
                      <Radio className={`h-3.5 w-3.5 ${live === 'Listening' && !livePaused ? 'animate-pulse' : ''}`} />
                    )}
                    <span>{live === 'Listening' ? 'End Call' : live ? `${live}…` : 'Start Momora AI Live'}</span>
                  </Button>
                )}
                {live === 'Listening' && (
                  <Button variant="outline" size="sm" onClick={onToggleLivePause} className="rounded-full">
                    {livePaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    <span>{livePaused ? 'Resume' : 'Pause'}</span>
                  </Button>
                )}
              </div>
            </div>

            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!locked && text.trim()) onSendText();
              }}
            >
              <div className="relative flex-1">
                <Sparkles className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-700/70" />
                <Input
                  id="cmd"
                  aria-label="Command"
                  value={text}
                  onChange={(e) => onTextChange(e.target.value)}
                  placeholder={`Dictate or type a ${tab === 'Counter' ? 'order / billing' : tab.toLowerCase()} command…`}
                  className="h-10 rounded-xl pl-10 pr-3 bg-white shadow-xs"
                />
              </div>
              <Button type="submit" disabled={locked || !text.trim()} className="h-10 px-4 rounded-xl">
                <Send className="h-4 w-4" />
                <span>Send</span>
              </Button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {promptsByTab[tab].map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={locked}
                    onClick={() => onQuickPrompt(p)}
                    className="rounded-full border border-stone-200 bg-white px-3 py-1 text-xs text-stone-600 hover:border-yellow-400 hover:bg-yellow-50/50 hover:text-zinc-950 transition-colors cursor-pointer disabled:opacity-40"
                  >
                    “{p}”
                  </button>
                ))}
              </div>
              {!live && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-500 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoEndSilence}
                    onChange={onToggleAutoEnd}
                    className="h-3.5 w-3.5 accent-zinc-950 rounded"
                  />
                  <span>Auto-send on silence</span>
                </label>
              )}
            </div>

            {hasOutput && (
              <div className="relative space-y-2.5 rounded-2xl border border-stone-200/80 bg-stone-50/80 p-3.5 text-sm">
                <button
                  type="button"
                  onClick={onClearOutput}
                  aria-label="Clear assistant message"
                  className="absolute right-3 top-3 rounded-lg p-1 text-stone-400 hover:bg-stone-200/60 hover:text-stone-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>

                {heard && (
                  <p className="pr-7 text-stone-700" aria-live="polite">
                    <span className="font-semibold text-stone-900">Heard: </span>
                    {heard}
                  </p>
                )}

                {(toolActivity.length > 0 || latencyMs !== null) && (
                  <div className="flex flex-wrap gap-1.5 pr-7">
                    {toolActivity.map((t) => (
                      <Badge
                        key={t.id}
                        variant={t.status === 'error' ? 'destructive' : t.status === 'done' ? 'secondary' : 'outline'}
                        className="text-[11px] bg-white"
                      >
                        {t.status === 'running' && <Loader2 className="h-3 w-3 animate-spin" />}
                        {t.status === 'done' && <CheckCircle2 className="h-3 w-3" />}
                        {t.status === 'error' && <AlertCircle className="h-3 w-3" />}
                        <span className="capitalize">{t.label}</span>
                      </Badge>
                    ))}
                    {latencyMs !== null && (
                      <Badge variant="outline" className="text-[11px] bg-white text-zinc-900 border-yellow-300">
                        ⚡ {latencyMs} ms
                      </Badge>
                    )}
                  </div>
                )}

                {notice && (
                  <output role="status" className="block pr-7 font-medium text-zinc-950">
                    {notice}
                  </output>
                )}

                {generativeCard && <GenerativeCardView card={generativeCard} onNavigate={onNavigate} />}
              </div>
            )}
          </section>
        )}
      </div>
    </>
  );
}
