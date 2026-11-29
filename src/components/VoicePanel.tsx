import React from 'react';
import { Mic, Square, Radio, Send, Sparkles, Loader2, CheckCircle2, AlertCircle, Pause, Play, X } from 'lucide-react';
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
};

const promptsByTab: Record<TabKey, string[]> = {
  Counter: ['Dedh kilo atta aur 2 Amul Taaza', 'Tata salt 1 kg add karo', 'Bill save karo'],
  Inventory: ['Kya kam stock hai?', 'Tata salt rate 32 kar do', 'Sales counter pe chalo, 1 kg atta add karo'],
  Sales: ['Last 3 bills dikhao', 'Aaj kitne bills bane?', 'Naya bill shuru karo'],
  Reports: ['Aaj kitni sale hui?', 'Weekly sales summary dikhao', 'Kya kam stock hai?'],
};

function SoundWave({ active }: { active: boolean }) {
  const heights = ['h-3', 'h-6', 'h-8', 'h-5', 'h-7', 'h-4', 'h-6', 'h-3'];
  return (
    <div className="flex items-center justify-center gap-1 h-8" aria-hidden="true">
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-1 rounded-full transition-all duration-300 ${
            active ? `${h} bg-emerald-600 animate-pulse` : 'h-1.5 bg-stone-300'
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
}: VoicePanelProps) {
  const activeVoice = listening || (live === 'Listening' && !livePaused);
  const isHero = tab === 'Counter';
  const hasOutput = Boolean(heard || notice || toolActivity.length > 0 || generativeCard);

  return (
    <section
      className={`mx-auto w-full rounded-3xl border border-emerald-200/80 bg-gradient-to-b from-white via-emerald-50/35 to-white shadow-sm transition-all ${
        isHero ? 'max-w-4xl p-5 sm:p-7 space-y-5' : 'max-w-7xl p-4 sm:px-5 space-y-3'
      }`}
    >
      {isHero ? (
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {live ? (
              <Badge variant={livePaused ? 'warning' : 'default'} className={!livePaused ? 'animate-pulse px-3 py-1' : 'px-3 py-1'}>
                <Radio className="h-3.5 w-3.5" /> {livePaused ? 'Live Paused (0 tokens)' : `Gemini Live · ${live}`}
              </Badge>
            ) : listening ? (
              <Badge variant="destructive" className="animate-pulse px-3 py-1">
                Listening… Speak naturally
              </Badge>
            ) : busy ? (
              <Badge variant="warning" className="px-3 py-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> AI is working…
              </Badge>
            ) : (
              <Badge variant="secondary" className="px-3 py-1">
                Hands-Free AI Counter · Hindi, Hinglish & English
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {showLiveButton && (
              <Button
                variant={live === 'Listening' ? 'destructive' : live ? 'secondary' : 'default'}
                size="lg"
                disabled={busy || listening || live === 'Connecting' || live === 'Finishing'}
                onClick={onToggleLive}
                className="h-14 rounded-full px-7 text-base shadow-md"
              >
                <Radio className="h-5 w-5" />
                {live === 'Listening' ? 'End Live Mode' : live ? `${live}…` : 'Start Full AI Live Mode'}
              </Button>
            )}

            {live === 'Listening' && (
              <Button variant="outline" size="lg" onClick={onToggleLivePause} className="h-14 rounded-full px-5">
                {livePaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                {livePaused ? 'Resume' : 'Pause'}
              </Button>
            )}

            {!live && (
              <button
                type="button"
                onClick={onMicClick}
                disabled={busy}
                aria-label={listening ? 'Finish recording' : 'Start single-command recording'}
                title="Single-command mic (Right Alt)"
                className={`group relative flex h-14 w-14 items-center justify-center rounded-full transition-all cursor-pointer disabled:opacity-50 ${
                  listening
                    ? 'bg-red-700 text-white ring-4 ring-red-100 scale-105 shadow-md'
                    : 'bg-white text-emerald-900 border border-emerald-300 hover:bg-emerald-50 shadow-xs'
                }`}
              >
                {listening ? <Square className="h-5 w-5 fill-current" /> : <Mic className="h-5 w-5" />}
              </button>
            )}
          </div>

          <SoundWave active={activeVoice || busy} />
          <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-stone-500">
            <span>
              Live: <kbd className="rounded border border-stone-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-stone-600">Right Ctrl</kbd> (tap start/pause · 2× end)
            </span>
            <span>
              Mic: <kbd className="rounded border border-stone-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-stone-600">Right Alt</kbd>
            </span>
            {!live && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoEndSilence}
                  onChange={onToggleAutoEnd}
                  className="h-3.5 w-3.5 accent-emerald-800 rounded"
                />
                <span>Auto-send after 1.5s silence</span>
              </label>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant={live ? (livePaused ? 'warning' : 'default') : 'secondary'}>
              {live
                ? livePaused
                  ? 'Live Paused'
                  : `Gemini Live · ${live}`
                : listening
                ? 'Listening…'
                : busy
                ? 'AI Working…'
                : `${tab} Voice Assistant`}
            </Badge>
            <span className="hidden text-xs text-stone-500 md:inline">
              Ask about {tab.toLowerCase()} or say “Counter pe chalo” to switch tasks anytime.
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!live && (
              <Button
                variant={listening ? 'destructive' : 'default'}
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
                variant={live === 'Listening' ? 'destructive' : 'outline'}
                size="sm"
                disabled={busy || listening || live === 'Connecting' || live === 'Finishing'}
                onClick={onToggleLive}
                className="rounded-full"
              >
                <Radio className="h-3.5 w-3.5" />
                <span>{live === 'Listening' ? 'End Live' : live ? `${live}…` : 'Live Mode'}</span>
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
      )}

      {/* Wispr Flow / Text Command Bar */}
      <form
        className={`flex items-center gap-2 ${isHero ? 'mx-auto max-w-2xl' : 'w-full'}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!locked && text.trim()) onSendText();
        }}
      >
        <div className="relative flex-1">
          <Sparkles className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-700/70" />
          <Input
            id="cmd"
            aria-label="Command"
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder={`Dictate with Wispr Flow or type a ${tab.toLowerCase()} / billing command…`}
            className={`${isHero ? 'h-12' : 'h-10'} rounded-xl pl-10 pr-3 bg-white shadow-xs`}
          />
        </div>
        <Button type="submit" size={isHero ? 'lg' : 'default'} disabled={locked || !text.trim()} className={`${isHero ? 'h-12 px-5' : 'h-10 px-4'} rounded-xl`}>
          <Send className="h-4 w-4" />
          <span>Send</span>
        </Button>
      </form>

      {/* View-specific Quick Prompts */}
      <div className={`flex flex-wrap items-center gap-1.5 ${isHero ? 'justify-center' : 'justify-start'}`}>
        {promptsByTab[tab].map((p) => (
          <button
            key={p}
            type="button"
            disabled={locked}
            onClick={() => onQuickPrompt(p)}
            className="rounded-full border border-stone-200 bg-white px-3 py-1 text-xs text-stone-600 hover:border-emerald-400 hover:bg-emerald-50/50 hover:text-emerald-950 transition-colors cursor-pointer disabled:opacity-40"
          >
            “{p}”
          </button>
        ))}
      </div>

      {/* Clearable Transcript + Tool Activity + Inline Generative UI Card */}
      {hasOutput && (
        <div className={`relative space-y-3 rounded-2xl border border-stone-200/80 bg-stone-50/80 p-4 text-sm ${isHero ? 'mx-auto max-w-3xl' : 'w-full'}`}>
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
                <Badge variant="outline" className="text-[11px] bg-white text-emerald-800 border-emerald-200">
                  ⚡ {latencyMs} ms
                </Badge>
              )}
            </div>
          )}

          {notice && (
            <output role="status" className="block pr-7 font-medium text-emerald-950">
              {notice}
            </output>
          )}

          {generativeCard && <GenerativeCardView card={generativeCard} onNavigate={onNavigate} />}
        </div>
      )}
    </section>
  );
}
