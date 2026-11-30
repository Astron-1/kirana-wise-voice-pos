import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { record } from './record';
import { conversation } from './conversation';
import { api, getStoredKeys } from './lib/api';
import { available, money } from './lib/format';
import { Header, type TabKey } from './components/Header';
import { VoicePanel } from './components/VoicePanel';
import { CatalogPanel } from './components/CatalogPanel';
import { BillPanel } from './components/BillPanel';
import { InventoryView, type ProductFormState } from './components/InventoryView';
import { SalesView } from './components/SalesView';
import { ReportsView } from './components/ReportsView';
import type { DraftBill, GenerativeCard, Line, Product, ReportsData, SaleRecord, ShopState, ToolActivity } from './types';
import './style.css';

const blankForm: ProductFormState = { name: '', brand: '', custom_aliases: '', price: '', stock: '', unit: 'packet', photo: '' };

function newBill(): DraftBill {
  return { id: crypto.randomUUID(), lines: [] };
}

function loadBill(): DraftBill {
  try {
    return JSON.parse(sessionStorage.bill) || newBill();
  } catch {
    return newBill();
  }
}

function pickNaturalVoice(lang: string): SpeechSynthesisVoice | null {
  if (!window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  const preferred = voices.filter((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
  return (
    preferred.find((v) => /natural|neural|google|swara|neerja/i.test(v.name)) ||
    preferred[0] ||
    voices.find((v) => /natural|neural|google/i.test(v.name)) ||
    null
  );
}

function App() {
  const [shop, setShop] = useState<ShopState>({ products: [], today: 0 });
  const [bill, setBill] = useState<DraftBill>(loadBill);
  const [undoStack, setUndoStack] = useState<Line[][]>([]);
  const [tab, setTab] = useState<TabKey>('Counter');
  const [provider, setProvider] = useState(localStorage.provider || 'gemini');
  const [geminiModel, setGeminiModel] = useState(localStorage.geminiModel || 'gemini-3.5-flash-lite');

  const billRef = useRef(bill);
  const shopRef = useRef(shop);
  shopRef.current = shop;

  const [lastReceipt, setLastReceipt] = useState(sessionStorage.lastReceipt || '');
  const [editing, setEditing] = useState<{ id: string; quantity: string } | null>(null);
  const [decision, setDecision] = useState(sessionStorage.checkoutDecision || '');
  const decisionRef = useRef(decision);

  function confirmMode(mode: string) {
    decisionRef.current = mode;
    sessionStorage.checkoutDecision = mode;
    setDecision(mode);
  }

  function replaceBill(next: DraftBill, recordUndo = true) {
    if (recordUndo && JSON.stringify(billRef.current.lines) !== JSON.stringify(next.lines)) {
      setUndoStack((prev) => [...prev.slice(-9), billRef.current.lines]);
    }
    billRef.current = next;
    sessionStorage.bill = JSON.stringify(next);
    setBill(next);
    setEditing(null);
    confirmMode('');
  }

  function handleUndo() {
    setUndoStack((prev) => {
      if (!prev.length) return prev;
      const previousLines = prev[prev.length - 1];
      const next = { ...billRef.current, lines: previousLines };
      billRef.current = next;
      sessionStorage.bill = JSON.stringify(next);
      setBill(next);
      setEditing(null);
      confirmMode('');
      return prev.slice(0, -1);
    });
  }

  const [sheetMode, setSheetMode] = useState<'closed' | 'add' | 'edit' | 'receive'>('closed');
  const [search, setSearch] = useState('');
  const [brand, setBrand] = useState('');
  const [page, setPage] = useState(0);

  const brands = [...new Set(shop.products.map((p) => p.brand).filter(Boolean))].sort();
  const words = search.trim().toLowerCase().split(/\s+/);
  const matches = shop.products.filter((p) => {
    const terms = [p.name, p.brand, ...(p.aliases || [])].join(' ').toLowerCase();
    return (!brand || p.brand === brand) && words.every((word) => terms.includes(word));
  });
  const pageSize = 12;
  const lastPage = Math.max(0, Math.ceil(matches.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const visibleProducts = matches.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  const [sound, setSound] = useState(localStorage.replySound !== 'off');
  const [autoEndSilence, setAutoEndSilence] = useState(localStorage.autoEndSilence !== 'off');
  const soundRef = useRef(sound);
  const [receipt, setReceipt] = useState({ id: '', quantity: '' });
  const [form, setForm] = useState<ProductFormState>(blankForm);
  const [text, setText] = useState('');
  const [heard, setHeard] = useState('');
  const heardRef = useRef('');
  function updateHeard(val: string) {
    heardRef.current = val;
    setHeard(val);
  }
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(sessionStorage.billContext || '');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [toolActivity, setToolActivity] = useState<ToolActivity[]>([]);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [generativeCard, setGenerativeCard] = useState<GenerativeCard | null>(null);
  const [keysOpen, setKeysOpen] = useState(false);
  const [keyBannerDismissed, setKeyBannerDismissed] = useState(false);
  const [, setKeysTick] = useState(0);
  const [printRequest, setPrintRequest] = useState<{ id?: string; seq: number } | null>(null);
  const [openReceiptSeq, setOpenReceiptSeq] = useState(0);
  const stop = useRef<null | (() => Promise<string>)>(null);

  useEffect(() => {
    api<ShopState>('shop')
      .then(setShop)
      .catch((e) => setNotice(e.message));
  }, []);

  useEffect(() => {
    sessionStorage.bill = JSON.stringify(bill);
  }, [bill]);

  function remember(context: string) {
    sessionStorage.billContext = context.slice(-1800);
    setPending(sessionStorage.billContext);
  }

  const product = (id: string) => shopRef.current.products.find((p) => p.id === id);
  const subtotal = bill.lines.reduce(
    (sum, l) => sum + Math.round((l.unitPrice ?? product(l.id)?.price ?? 0) * l.quantity),
    0
  );
  const total = Math.max(0, subtotal - (bill.discount || 0));

  const audioPlayer = useRef<HTMLAudioElement | null>(null);

  function stopPlayback() {
    window.speechSynthesis?.cancel();
    if (audioPlayer.current) {
      audioPlayer.current.pause();
      audioPlayer.current = null;
    }
  }

  function note(s: string, speak = false) {
    setNotice(s);
    // Avoid overlapping TTS/speechSynthesis while Gemini Live's native audio is active.
    if (!speak || !soundRef.current || endConversation.current) return;
    stopPlayback();
    void api<{ audio: string | null; mimeType?: string }>('tts', { text: s })
      .then((res) => {
        if (!soundRef.current) return;
        if (res.audio) {
          const audio = new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audio}`);
          audioPlayer.current = audio;
          void audio.play().catch(() => {});
          return;
        }
        if (window.speechSynthesis) {
          const u = new SpeechSynthesisUtterance(s);
          const lang = /[\u0900-\u097F]/.test(s) ? 'hi-IN' : 'en-IN';
          u.lang = lang;
          const chosen = pickNaturalVoice(lang);
          if (chosen) u.voice = chosen;
          speechSynthesis.speak(u);
        }
      })
      .catch(() => {
        if (!soundRef.current || !window.speechSynthesis) return;
        const u = new SpeechSynthesisUtterance(s);
        const lang = /[\u0900-\u097F]/.test(s) ? 'hi-IN' : 'en-IN';
        u.lang = lang;
        const chosen = pickNaturalVoice(lang);
        if (chosen) u.voice = chosen;
        speechSynthesis.speak(u);
      });
  }

  function pushToolActivity(label: string, status: 'running' | 'done' | 'error') {
    setToolActivity((prev) => {
      const filtered = prev.filter((t) => !(t.label === label && t.status === 'running'));
      return [...filtered.slice(-3), { id: `${label}-${Date.now()}`, label, status }];
    });
  }

  function revise(lines: Line[]) {
    if (!Array.isArray(lines)) throw Error('Could not interpret those items.');
    const ids = new Set();
    for (const l of lines) {
      const p = product(l.id);
      if (
        !p ||
        ids.has(l.id) ||
        !Number.isFinite(l.quantity) ||
        l.quantity <= 0 ||
        l.quantity > available(p) ||
        Math.abs(l.quantity * (p.unit === 'kg' ? 1000 : 1) - Math.round(l.quantity * (p.unit === 'kg' ? 1000 : 1))) >
          1e-6
      ) {
        throw Error('Check item quantity and available stock.');
      }
      ids.add(l.id);
    }
    replaceBill({ ...billRef.current, lines });
  }

  const saving = useRef(false);
  async function save() {
    if (saving.current) throw Error('Saving the current sale.');
    const current = billRef.current;
    if (!current.lines.length) throw Error('The bill is empty.');
    saving.current = true;
    try {
      const next = await api<ShopState>('sales', current);
      const billSub = current.lines.reduce(
        (sum, l) => sum + Math.round((l.unitPrice ?? product(l.id)?.price ?? 0) * l.quantity),
        0
      );
      const amount = Math.max(0, billSub - (current.discount || 0));
      shopRef.current = next;
      setShop(next);
      sessionStorage.lastReceipt = current.id;
      setLastReceipt(current.id);
      setUndoStack([]);
      replaceBill(newBill(), false);
      remember('');
      note('Sale saved · ' + money(amount), true);
    } finally {
      saving.current = false;
    }
  }

  async function checkout(action: string) {
    if (action === 'save') {
      await save();
      return 'Sale saved. A new empty bill is ready.';
    }
    if (action === 'keep') {
      confirmMode('');
      remember('');
      note('Continue editing.');
      return 'Continue editing the current bill.';
    }
    if (!billRef.current.lines.length) {
      note('A new empty bill is ready.');
      return 'A new empty bill is ready.';
    }
    if (action === 'discard' && decisionRef.current === 'new_bill') {
      setUndoStack([]);
      replaceBill(newBill(), false);
      remember('');
      note('New bill started.');
      return 'Draft discarded. A new bill is ready.';
    }
    const mode = action === 'finish' ? 'finish' : 'new_bill';
    confirmMode(mode);
    const question = mode === 'finish' ? 'Save this bill?' : 'Save the current bill, discard it, or keep editing?';
    remember(question);
    note(question, true);
    return question;
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      note((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function command(audio?: string, overrideText?: string) {
    const rawText = overrideText !== undefined ? overrideText : text;
    const liveHeard = heardRef.current;
    const phrase = (audio ? liveHeard : rawText).trim().toLowerCase().replace(/[.!?,।]/g, '');
    const localAction = /^(?:ok(?:ay)? )?(?:save (?:the )?bill|bill save karo|sale save karo|save kar do|bill save|sale kar do|बिल सेव(?: करो)?|सेव कर दो|सेल कर दो|सेल सेव(?: करो)?)$/.test(
      phrase
    )
      ? 'save'
      : /^(?:bill ho chuka hai|bill ho gaya|बिल हो चुका है|बिल हो गया)$/.test(phrase)
      ? 'finish'
      : /^(?:naya bill|नया बिल|new bill)$/.test(phrase)
      ? 'new_bill'
      : '';
    if (localAction) {
      updateHeard(audio ? liveHeard : rawText);
      setText('');
      setLatencyMs(0);
      setGenerativeCard(null);
      await checkout(localAction);
      return;
    }

    setToolActivity([{ id: 'cmd', label: 'Interpreting command', status: 'running' }]);
    const a = await api('command', {
      provider,
      geminiModel,
      audio,
      text: audio ? '' : rawText,
      interimText: audio ? liveHeard : '',
      lines: bill.lines,
      discount: bill.discount || 0,
      question: pending,
      currentView: tab,
    });
    setToolActivity([{ id: 'cmd', label: `Action: ${a.action}`, status: 'done' }]);
    setLatencyMs(typeof a.latencyMs === 'number' ? a.latencyMs : null);
    updateHeard(a.transcript);
    setText('');

    if (a.shop) {
      shopRef.current = a.shop;
      setShop(a.shop);
    }
    if (a.billUpdated) {
      replaceBill({
        ...billRef.current,
        lines: a.billUpdated.lines,
        discount: a.billUpdated.discount || 0,
      });
      switchTab('Counter', a.uiCard);
    }
    setGenerativeCard(a.uiCard || null);

    if (a.printReceipt || a.action === 'print_receipt') {
      setPrintRequest({ id: typeof a.printReceipt === 'string' ? a.printReceipt : undefined, seq: Date.now() });
      switchTab('Sales', a.uiCard);
    } else if (a.action === 'bill') {
      revise(a.lines);
      switchTab('Counter', a.uiCard);
    } else if (a.view) {
      switchTab(a.view as TabKey, a.uiCard);
    } else if (a.uiCard?.type === 'sales_summary') {
      switchTab('Reports', a.uiCard);
    } else if (a.uiCard?.type === 'recent_bills') {
      switchTab('Sales', a.uiCard);
    } else if (a.uiCard?.type === 'low_stock' || a.uiCard?.type === 'inventory_updated') {
      switchTab('Inventory', a.uiCard);
    }

    if (['save', 'finish', 'new_bill', 'discard', 'keep'].includes(a.action)) {
      await checkout(a.action);
      return;
    }
    if (a.action === 'receive') {
      setReceipt(a.receipt);
      setSheetMode('receive');
      setTab('Inventory');
    }
    if (a.action === 'new_product') {
      setForm({ ...blankForm, ...a.product });
      setSheetMode('add');
      setTab('Inventory');
    }
    remember(a.transcript + ' / ' + a.reply);
    note(a.reply, true);
  }

  async function finish() {
    const end = stop.current;
    if (!end) return;
    stop.current = null;
    setListening(false);
    await run(async () => command(await end()));
  }

  async function mic() {
    if (endConversation.current || liveStartingRef.current) return;
    if (listening) {
      await finish();
      return;
    }
    await run(async () => {
      stopPlayback();
      // Preserve existing clarification question & product options on screen while user speaks their reply.
      updateHeard('');
      stop.current = await record(updateHeard, finish, { autoEndOnSilence: autoEndSilence });
      setListening(true);
    });
  }

  function addItem(p: Product) {
    const current = bill.lines.find((line) => line.id === p.id);
    const increment = p.unit === 'kg' ? Math.min(1, Math.round((available(p) - (current?.quantity || 0)) * 1000) / 1000) : 1;
    const quantity = Math.round(((current?.quantity || 0) + increment) * 1000) / 1000;
    revise(
      current
        ? bill.lines.map((line) => (line.id === p.id ? { id: p.id, quantity } : line))
        : [...bill.lines, { id: p.id, quantity }]
    );
  }

  const [live, setLive] = useState('');
  const [livePaused, setLivePaused] = useState(false);
  const endConversation = useRef<Awaited<ReturnType<typeof conversation>> | null>(null);
  const liveStartingRef = useRef(false);

  async function toggleConversation() {
    if (liveStartingRef.current) return;
    if (endConversation.current) {
      setLive('Finishing');
      setLivePaused(false);
      endConversation.current.end();
      return;
    }
    if (listening || busy) return;
    liveStartingRef.current = true;
    setLive('Connecting');
    setLivePaused(false);
    setNotice('');
    setHeard('');
    setToolActivity([]);
    setGenerativeCard(null);
    window.speechSynthesis?.cancel();
    try {
      endConversation.current = await conversation({
        catalog: () => shopRef.current.products.map(({ photo, ...p }) => p),
        lines: billRef.current.lines,
        previousTurn: [pending, decisionRef.current].filter(Boolean).join(' / '),
        remember,
        checkout,
        getSalesSummary: () => api<ReportsData>('reports'),
        getRecentBills: async (limit = 5) => {
          const data = await api<{ sales: SaleRecord[] }>('sales?page=0');
          return data.sales.slice(0, limit);
        },
        getLowStock: async () => {
          const data = await api<ReportsData>('reports');
          return data.lowStock || [];
        },
        addProductDirect: async (prod) => {
          const next = await api<ShopState>('products', prod);
          shopRef.current = next;
          setShop(next);
          return `Added ${prod.name} to inventory.`;
        },
        receiveStockDirect: async (id, quantity) => {
          const next = await api<ShopState>('receipts', { id, quantity });
          shopRef.current = next;
          setShop(next);
          return `Stock updated.`;
        },
        updateProductDirect: async (payload) => {
          const existing = shopRef.current.products.find((p) => p.id === payload.id);
          if (!existing) throw Error('Product not found.');
          const next = await api<ShopState>(
            `products/${payload.id}`,
            {
              name: payload.name ?? existing.name,
              brand: payload.brand ?? existing.brand,
              unit: payload.unit ?? existing.unit,
              price: payload.price ?? existing.price / 100,
              stock: payload.stock ?? available(existing),
            },
            'PUT'
          );
          shopRef.current = next;
          setShop(next);
          return `Updated ${payload.name ?? existing.name}.`;
        },
        saveNicknameDirect: async (id, alias) => {
          const next = await api<ShopState>('products/alias', { id, alias });
          shopRef.current = next;
          setShop(next);
          return `Saved nickname "${alias}".`;
        },
        onPrintReceipt: (id) => {
          setPrintRequest({ id, seq: Date.now() });
          switchTab('Sales', null);
        },
        onApplyDiscount: (args) => {
          const current = billRef.current;
          const lines = [...current.lines];
          let billDiscount = current.discount || 0;
          if (args.target === 'item') {
            const idx = lines.findIndex((l) => l.id === args.productId);
            const prod = product(args.productId || '');
            if (idx === -1 || !prod) return { ok: false, message: 'Add that item to the bill first.' };
            const baseUnit = lines[idx].unitPrice ?? prod.price;
            let nextUnit = baseUnit;
            if (args.discountType === 'percent') nextUnit = Math.max(100, Math.round(baseUnit * (1 - args.value / 100)));
            else if (args.discountType === 'flat_rupees') {
              nextUnit = Math.max(100, baseUnit - Math.round((args.value * 100) / (lines[idx].quantity || 1)));
            } else if (args.discountType === 'custom_rate') nextUnit = Math.max(100, Math.round(args.value * 100));
            lines[idx] = { ...lines[idx], unitPrice: nextUnit };
            replaceBill({ ...current, lines, discount: billDiscount });
            return { ok: true, message: `Updated ${prod.name} rate to ${money(nextUnit)}.` };
          }
          const sub = lines.reduce((s, l) => s + Math.round((l.unitPrice ?? product(l.id)?.price ?? 0) * l.quantity), 0);
          if (args.discountType === 'percent') billDiscount = Math.round(sub * (args.value / 100));
          else if (args.discountType === 'flat_rupees') billDiscount = Math.round(args.value * 100);
          billDiscount = Math.max(0, Math.min(sub, billDiscount));
          replaceBill({ ...current, lines, discount: billDiscount });
          return { ok: true, message: `Applied ${money(billDiscount)} discount to the bill.` };
        },
        onNavigate: (nextTab) => switchTab(nextTab, generativeCardRef.current),
        onGenerativeCard: (card) => {
          generativeCardRef.current = card;
          setGenerativeCard(card);
        },
        onToolActivity: pushToolActivity,
        soundEnabled: () => soundRef.current,
        revise,
        caption: setHeard,
        message: setNotice,
        ready: () => setLive('Listening'),
        ended: (message) => {
          endConversation.current = null;
          setLive('');
          setLivePaused(false);
          setHeard('');
          setToolActivity([]);
          setNotice(message);
        },
      });
    } catch (error) {
      setLive('');
      setLivePaused(false);
      setNotice((error as Error).message);
    } finally {
      liveStartingRef.current = false;
    }
  }

  function toggleLivePause() {
    if (!endConversation.current) return;
    if (livePaused) {
      endConversation.current.resume();
      setLivePaused(false);
    } else {
      endConversation.current.pause();
      setLivePaused(true);
    }
  }

  const generativeCardRef = useRef<GenerativeCard | null>(null);
  generativeCardRef.current = generativeCard;

  function cardMatchesTab(card: GenerativeCard | null, targetTab: TabKey) {
    if (!card) return false;
    if (targetTab === 'Reports') return card.type === 'sales_summary';
    if (targetTab === 'Sales') return card.type === 'recent_bills';
    if (targetTab === 'Inventory') return card.type === 'low_stock' || card.type === 'inventory_updated';
    if (targetTab === 'Counter') return card.type === 'stock_lookup';
    return false;
  }

  function switchTab(nextTab: TabKey, cardOverride?: GenerativeCard | null) {
    setTab(nextTab);
    const activeCard = cardOverride !== undefined ? cardOverride : generativeCardRef.current;
    if (!cardMatchesTab(activeCard, nextTab)) {
      generativeCardRef.current = null;
      setGenerativeCard(null);
    }
  }

  function clearAssistantOutput() {
    updateHeard('');
    setNotice('');
    setToolActivity([]);
    setLatencyMs(null);
    generativeCardRef.current = null;
    setGenerativeCard(null);
  }

  function manualEdit(edit: () => void) {
    if (saving.current) return;
    endConversation.current?.stopForEdit();
    edit();
  }

  const editLocked = busy || listening || live === 'Connecting' || live === 'Finishing';
  const locked = busy || listening || Boolean(live);

  function toggleSound() {
    soundRef.current = !soundRef.current;
    setSound(soundRef.current);
    localStorage.replySound = soundRef.current ? 'on' : 'off';
    if (!soundRef.current) {
      stopPlayback();
      endConversation.current?.silence();
    }
  }

  // Hotkeys:
  // - Right Alt: toggles single-command mic.
  // - Right Ctrl (single tap): starts Live Mode, or pauses/resumes if active.
  // - Right Ctrl (double tap within 350ms): ends Live Mode.
  const ctrlComboUsed = useRef(false);
  const lastCtrlTap = useRef(0);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ControlRight') {
        if (!e.repeat) ctrlComboUsed.current = false;
        return;
      }
      if (e.ctrlKey) ctrlComboUsed.current = true;
      if (e.code !== 'AltRight' || e.repeat || e.ctrlKey || e.shiftKey || e.metaKey) return;
      e.preventDefault();
      if (endConversation.current) {
        toggleLivePause();
      } else if (!busy) {
        void mic();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'ControlRight' || e.altKey || e.shiftKey || e.metaKey || ctrlComboUsed.current) return;
      const now = Date.now();
      if (now - lastCtrlTap.current < 350) {
        lastCtrlTap.current = 0;
        if (endConversation.current) {
          setLive('Finishing');
          setLivePaused(false);
          endConversation.current.end();
        }
        return;
      }
      lastCtrlTap.current = now;
      if (endConversation.current) {
        toggleLivePause();
      } else if (!liveStartingRef.current && !busy && !listening && provider === 'gemini') {
        void toggleConversation();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  return (
    <div className="min-h-screen bg-[#f4f6f3] text-stone-900">
      <Header
        tab={tab}
        onTabChange={(t) => {
          switchTab(t);
          setSearch('');
          setBrand('');
          setPage(0);
          setSheetMode('closed');
          if (!live) clearAssistantOutput();
        }}
        todayPaise={shop.today}
        provider={provider}
        geminiModel={geminiModel}
        onProviderChange={(val, model) => {
          setProvider(val);
          localStorage.provider = val;
          if (model) {
            setGeminiModel(model);
            localStorage.geminiModel = model;
          }
        }}
        sound={sound}
        onToggleSound={toggleSound}
        locked={locked}
        liveActive={false}
        keysOpen={keysOpen}
        onKeysOpenChange={setKeysOpen}
        onKeysUpdated={() => setKeysTick((n) => n + 1)}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {shop.hasGeminiKey === false && !getStoredKeys().geminiKey && !keyBannerDismissed && (
          <aside
            aria-label="API Key Required for AI Voice"
            className="w-full rounded-2xl border border-amber-300 bg-white p-3.5 shadow-sm print:hidden space-y-2 sm:fixed sm:bottom-5 sm:right-5 sm:z-40 sm:w-80 sm:max-w-[calc(100vw-2rem)] sm:p-4 sm:shadow-xl sm:space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-sm font-semibold text-stone-900">🔑 Gemini API Key Not Loaded</div>
              <button
                type="button"
                aria-label="Dismiss key notice"
                onClick={() => setKeyBannerDismissed(true)}
                className="rounded px-1.5 py-0.5 text-xs text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              You can browse and test Counter, Inventory, Sales & Reports right away. To activate <strong>Full AI Live Mode</strong> and voice commands, enter your own Gemini API key (saved in your browser only).
            </p>
            <button
              type="button"
              onClick={() => setKeysOpen(true)}
              className="w-full rounded-lg bg-emerald-900 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
            >
              Add Gemini API Key
            </button>
          </aside>
        )}

        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-stone-200/80 pb-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">
              {tab === 'Counter'
                ? 'Sales Counter'
                : tab === 'Inventory'
                ? 'Shop Inventory'
                : tab === 'Sales'
                ? 'Saved Receipts & Bills'
                : 'Business Reports & Analytics'}
            </h1>
            <p className="text-xs text-stone-500">
              {tab === 'Counter'
                ? 'Speak or tap products to build a bill in real time.'
                : tab === 'Inventory'
                ? 'Manage products, prices, and incoming stock.'
                : tab === 'Sales'
                ? 'Review completed bills and itemized receipts.'
                : '14-day revenue trends, top products, and low-stock alerts.'}
            </p>
          </div>
        </div>

        {tab === 'Counter' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <div className="lg:col-span-7 xl:col-span-8 space-y-6">
              <VoicePanel
                tab={tab}
                showLiveButton={provider === 'gemini'}
                live={live}
                livePaused={livePaused}
                listening={listening}
                busy={busy}
                locked={locked}
                heard={heard}
                notice={notice}
                text={text}
                onTextChange={setText}
                onSendText={() => run(() => command())}
                onQuickPrompt={(prompt) => run(() => command(undefined, prompt))}
                onMicClick={mic}
                onToggleLive={toggleConversation}
                onToggleLivePause={toggleLivePause}
                autoEndSilence={autoEndSilence}
                onToggleAutoEnd={() => {
                  const next = !autoEndSilence;
                  setAutoEndSilence(next);
                  localStorage.autoEndSilence = next ? 'on' : 'off';
                }}
                onClearOutput={clearAssistantOutput}
                toolActivity={toolActivity}
                latencyMs={latencyMs}
                generativeCard={generativeCard}
                onNavigate={setTab}
              />

              <CatalogPanel
                products={shop.products}
                visibleProducts={visibleProducts}
                totalMatches={matches.length}
                currentPage={currentPage}
                lastPage={lastPage}
                pageSize={pageSize}
                search={search}
                brand={brand}
                brands={brands}
                billLines={bill.lines}
                locked={locked}
                onSearchChange={(val) => {
                  setSearch(val);
                  setPage(0);
                }}
                onBrandChange={(val) => {
                  setBrand(val);
                  setPage(0);
                }}
                onPageChange={setPage}
                onAddItem={(p) => run(async () => addItem(p))}
                onGoToAddProduct={() => {
                  setForm(blankForm);
                  setSheetMode('add');
                  setTab('Inventory');
                }}
              />
            </div>

            <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20">
              <BillPanel
                bill={bill}
                canUndo={undoStack.length > 0}
                onUndo={() => manualEdit(handleUndo)}
                getProduct={product}
                editing={editing}
                onStartEdit={(line) => manualEdit(() => setEditing({ id: line.id, quantity: String(line.quantity) }))}
                onEditChange={(q) => editing && setEditing({ ...editing, quantity: q })}
                onApplyEdit={(line) => {
                  if (!editing) return;
                  const p = product(line.id);
                  const quantity = Number(editing.quantity);
                  if (!p || quantity <= 0 || quantity > available(p)) {
                    note('Check available stock for ' + (p?.name || 'item'));
                    return;
                  }
                  replaceBill({
                    ...bill,
                    lines: bill.lines.map((l) => (l.id === line.id ? { ...l, quantity } : l)),
                  });
                }}
                onCancelEdit={() => setEditing(null)}
                onRemoveLine={(id) =>
                  manualEdit(() =>
                    replaceBill({
                      ...bill,
                      lines: bill.lines.filter((l) => l.id !== id),
                    })
                  )
                }
                onClearDiscount={() => manualEdit(() => replaceBill({ ...bill, discount: 0 }))}
                decision={decision}
                onSave={() => run(save)}
                onDiscard={() =>
                  run(async () => {
                    await checkout('discard');
                  })
                }
                onKeepEditing={() => {
                  confirmMode('');
                  remember('');
                  note('Continue editing.');
                }}
                locked={locked}
                editLocked={editLocked}
                liveActive={Boolean(live)}
                total={total}
                lastReceipt={lastReceipt}
                onViewLastReceipt={() => {
                  setOpenReceiptSeq((n) => n + 1);
                  switchTab('Sales');
                }}
              />
            </div>
          </div>
        ) : (
          <VoicePanel
            tab={tab}
            showLiveButton={provider === 'gemini'}
            live={live}
            livePaused={livePaused}
            listening={listening}
            busy={busy}
            locked={locked}
            heard={heard}
            notice={notice}
            text={text}
            onTextChange={setText}
            onSendText={() => run(() => command())}
            onQuickPrompt={(prompt) => run(() => command(undefined, prompt))}
            onMicClick={mic}
            onToggleLive={toggleConversation}
            onToggleLivePause={toggleLivePause}
            autoEndSilence={autoEndSilence}
            onToggleAutoEnd={() => {
              const next = !autoEndSilence;
              setAutoEndSilence(next);
              localStorage.autoEndSilence = next ? 'on' : 'off';
            }}
            onClearOutput={clearAssistantOutput}
            toolActivity={toolActivity}
            latencyMs={latencyMs}
            generativeCard={generativeCard}
            onNavigate={setTab}
          />
        )}

        {tab === 'Inventory' && (
          <InventoryView
            products={shop.products}
            visibleProducts={visibleProducts}
            totalMatches={matches.length}
            currentPage={currentPage}
            lastPage={lastPage}
            pageSize={pageSize}
            search={search}
            brand={brand}
            brands={brands}
            locked={locked}
            sheetMode={sheetMode}
            form={form}
            receipt={receipt}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(0);
            }}
            onBrandChange={(val) => {
              setBrand(val);
              setPage(0);
            }}
            onPageChange={setPage}
            onOpenAdd={() => {
              setForm(blankForm);
              setSheetMode('add');
            }}
            onOpenEdit={(p) => {
              setForm({
                id: p.id,
                name: p.name,
                brand: p.brand,
                custom_aliases: p.custom_aliases || '',
                unit: p.unit,
                price: String(p.price / 100),
                stock: String(available(p)),
                photo: p.photo || '',
              });
              setSheetMode('edit');
            }}
            onOpenReceive={(p) => {
              setReceipt({ id: p?.id || '', quantity: '' });
              setSheetMode('receive');
            }}
            onCloseSheet={() => setSheetMode('closed')}
            onFormChange={setForm}
            onSubmitProduct={() =>
              run(async () => {
                const next = form.id
                  ? await api<ShopState>(`products/${form.id}`, form, 'PUT')
                  : await api<ShopState>('products', form);
                setShop(next);
                setForm(blankForm);
                setSearch('');
                setBrand('');
                setPage(0);
                setSheetMode('closed');
                note(form.id ? 'Product updated.' : 'Product added.');
              })
            }
            onReceiptChange={setReceipt}
            onSubmitReceipt={() =>
              run(async () => {
                setShop(await api<ShopState>('receipts', receipt));
                setReceipt({ id: '', quantity: '' });
                setSheetMode('closed');
                note('Stock received.');
              })
            }
            onPhotoError={(msg) => note(msg)}
            getProduct={product}
          />
        )}

        {tab === 'Sales' && (
          <SalesView
            products={shop.products}
            receiptId={lastReceipt}
            openReceiptSeq={openReceiptSeq}
            onOpenReceiptHandled={() => setOpenReceiptSeq(0)}
            printRequest={printRequest}
            onPrintHandled={() => setPrintRequest(null)}
          />
        )}

        {tab === 'Reports' && <ReportsView />}

        {tab === 'Counter' && bill.lines.length > 0 && (
          <a
            href="#current-bill"
            className="fixed bottom-4 left-4 right-4 z-20 flex items-center justify-between rounded-xl bg-emerald-900 px-4 py-3 text-sm font-semibold text-white shadow-lg lg:hidden print:hidden"
          >
            <span>Review bill ({bill.lines.length} items)</span>
            <span>{money(total)}</span>
          </a>
        )}
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
