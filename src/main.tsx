import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { record } from './record';
import { conversation } from './conversation';
import { api } from './lib/api';
import { available, money } from './lib/format';
import { ShoppingBag, Package, Tag, ReceiptText, ClipboardList } from 'lucide-react';
import { Header, type TabKey } from './components/Header';
import { LoginScreen } from './components/LoginScreen';
import { VoicePanel } from './components/VoicePanel';
import { RunningOrdersStrip } from './components/RunningOrdersStrip';
import { OrderBookView } from './components/OrderBookView';
import { CatalogPanel } from './components/CatalogPanel';
import { BillPanel } from './components/BillPanel';
import { InventoryView, type ProductFormState } from './components/InventoryView';
import { OffersView } from './components/OffersView';
import { CustomersView } from './components/CustomersView';
import { SalesView } from './components/SalesView';
import { ReportsView } from './components/ReportsView';
import type {
  CustomerRecord,
  DraftBill,
  GenerativeCard,
  Line,
  OrderRecord,
  Product,
  ReportsData,
  SaleRecord,
  ShopState,
  ToolActivity,
} from './types';
import './style.css';

const blankForm: ProductFormState = { name: '', brand: '', category: '', custom_aliases: '', price: '', stock: '', unit: 'plate', photo: '' };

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
    preferred.find((v) => /swara|neerja|heera|kalpana|lekha|female|natural|neural|google/i.test(v.name)) ||
    preferred[0] ||
    voices.find((v) => /swara|neerja|heera|female|natural|neural|google/i.test(v.name)) ||
    null
  );
}

function App() {
  const [authState, setAuthState] = useState<'loading' | 'unauthenticated' | 'authenticated'>('loading');
  const [authShop, setAuthShop] = useState<{ name: string; tagline?: string }>({ name: 'Momora' });
  const [shop, setShop] = useState<ShopState>({ products: [], offers: [], orders: [], today: 0 });
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [activeOrder, setActiveOrder] = useState<OrderRecord | null>(null);
  const [orderLabel, setOrderLabel] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [bill, setBill] = useState<DraftBill>(loadBill);
  const [undoStack, setUndoStack] = useState<Line[][]>([]);
  const [tab, setTab] = useState<TabKey>('Counter');
  const [provider, setProvider] = useState('gemini');
  const [geminiModel, setGeminiModel] = useState('gemini-3.5-flash-lite');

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

  const brands = [...new Set(shop.products.map((p) => p.category || p.brand).filter(Boolean))].sort();
  const words = search.trim().toLowerCase().split(/\s+/);
  const matches = shop.products.filter((p) => {
    const terms = [p.name, p.brand, p.category || '', ...(p.aliases || [])].join(' ').toLowerCase();
    return (!brand || p.category === brand || p.brand === brand) && words.every((word) => terms.includes(word));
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
  const [adminOpen, setAdminOpen] = useState(false);
  const [aiMinimized, setAiMinimized] = useState(false);
  const [printRequest, setPrintRequest] = useState<{ id?: string; seq: number } | null>(null);
  const [openReceiptSeq, setOpenReceiptSeq] = useState(0);
  const stop = useRef<null | (() => Promise<string>)>(null);

  function loadShop() {
    api<ShopState>('shop')
      .then((data) => {
        setShop(data);
        if (data.activeProvider) setProvider(data.activeProvider);
        if (data.geminiModel) setGeminiModel(data.geminiModel);
      })
      .catch((e) => setNotice(e.message));
    api<{ customers: CustomerRecord[] }>('customers')
      .then((data) => setCustomers(data.customers || []))
      .catch(() => {});
  }

  useEffect(() => {
    api<{ authenticated: boolean; shop: { name: string; tagline?: string } }>('auth/status')
      .then((res) => {
        if (res.shop) setAuthShop(res.shop);
        if (res.authenticated) {
          setAuthState('authenticated');
          loadShop();
        } else {
          setAuthState('unauthenticated');
        }
      })
      .catch(() => setAuthState('unauthenticated'));

    const onAuthRequired = () => setAuthState('unauthenticated');
    window.addEventListener('momora:auth-required', onAuthRequired);
    return () => window.removeEventListener('momora:auth-required', onAuthRequired);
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
        Math.abs(l.quantity * (p.unit === 'kg' ? 1000 : 1) - Math.round(l.quantity * (p.unit === 'kg' ? 1000 : 1))) >
          1e-6
      ) {
        throw Error('Check item quantity.');
      }
      ids.add(l.id);
    }
    replaceBill({ ...billRef.current, lines });
  }

  const saving = useRef(false);
  async function save(paymentMode: 'cash' | 'upi' = 'cash') {
    if (saving.current) throw Error('Saving the current sale.');
    const current = billRef.current;
    if (!current.lines.length) throw Error('The bill is empty.');
    saving.current = true;
    try {
      let next: ShopState;
      if (activeOrder) {
        await api(`orders/${activeOrder.id}`, {
          label: orderLabel,
          lines: current.lines,
          discount: current.discount || 0,
          customer_id: selectedCustomer?.id || '',
        }, 'PUT');
        next = await api<ShopState>(`orders/${activeOrder.id}/settle`, { payment_mode: paymentMode });
      } else {
        next = await api<ShopState>('sales', {
          ...current,
          customer_id: selectedCustomer?.id || '',
          payment_mode: paymentMode,
        });
      }
      const billSub = current.lines.reduce(
        (sum, l) => sum + Math.round((l.unitPrice ?? product(l.id)?.price ?? 0) * l.quantity),
        0
      );
      const amount = Math.max(0, billSub - (current.discount || 0));
      shopRef.current = next;
      setShop(next);
      sessionStorage.lastReceipt = activeOrder ? `ord-${activeOrder.id.slice(0, 12)}` : current.id;
      setLastReceipt(sessionStorage.lastReceipt);
      setActiveOrder(null);
      setOrderLabel('');
      setSelectedCustomer(null);
      setUndoStack([]);
      replaceBill(newBill(), false);
      remember('');
      note(`Sale saved (${paymentMode.toUpperCase()}) · ${money(amount)}`, true);
    } finally {
      saving.current = false;
    }
  }

  async function saveToOrderBook() {
    const current = billRef.current;
    if (!current.lines.length) throw Error('Add at least one item first.');
    const payload = {
      label: orderLabel.trim(),
      lines: current.lines,
      discount: current.discount || 0,
      customer_id: selectedCustomer?.id || '',
    };
    const res = activeOrder
      ? await api<{ orders: OrderRecord[] }>(`orders/${activeOrder.id}`, payload, 'PUT')
      : await api<{ orders: OrderRecord[] }>('orders', payload);
    setShop((prev) => ({ ...prev, orders: res.orders }));
    const savedToken = activeOrder ? activeOrder.token_no : res.orders[res.orders.length - 1]?.token_no;
    setActiveOrder(null);
    setOrderLabel('');
    setSelectedCustomer(null);
    setUndoStack([]);
    replaceBill(newBill(), false);
    note(`Order #${savedToken || ''} saved to Order Book.`, true);
  }

  function selectRunningOrder(order: OrderRecord) {
    manualEdit(() => {
      setActiveOrder(order);
      setOrderLabel(order.label || '');
      const cust = customers.find((c) => c.id === order.customer_id) || null;
      setSelectedCustomer(cust);
      replaceBill({ id: order.id, lines: order.lines, discount: order.discount || 0 }, false);
    });
  }

  async function markOrderReady(order: OrderRecord) {
    const res = await api<{ orders: OrderRecord[] }>(`orders/${order.id}`, { status: 'ready' }, 'PUT');
    setShop((prev) => ({ ...prev, orders: res.orders }));
    note(`Order #${order.token_no} marked Ready.`, true);
  }

  async function toggleOrderItemServed(order: OrderRecord, lineIndex: number) {
    const nextLines = order.lines.map((l, idx) => (idx === lineIndex ? { ...l, served: !l.served } : l));
    const res = await api<{ orders: OrderRecord[] }>(`orders/${order.id}`, { lines: nextLines }, 'PUT');
    setShop((prev) => ({ ...prev, orders: res.orders }));
  }

  async function changeOrderItemQty(order: OrderRecord, lineIndex: number, delta: number) {
    const nextLines = order.lines
      .map((l, idx) => (idx === lineIndex ? { ...l, quantity: Math.round((l.quantity + delta) * 1000) / 1000 } : l))
      .filter((l) => l.quantity > 0);
    if (!nextLines.length) {
      const res = await api<{ orders: OrderRecord[] }>(`orders/${order.id}`, { status: 'cancelled' }, 'PUT');
      setShop((prev) => ({ ...prev, orders: res.orders }));
      note(`Order #${order.token_no} cancelled.`);
      return;
    }
    const res = await api<{ orders: OrderRecord[] }>(`orders/${order.id}`, { lines: nextLines }, 'PUT');
    setShop((prev) => ({ ...prev, orders: res.orders }));
  }

  async function quickAddOrderAddon(order: OrderRecord, productId: string) {
    const idx = order.lines.findIndex((l) => l.id === productId && !l.served);
    const nextLines =
      idx >= 0
        ? order.lines.map((l, i) => (i === idx ? { ...l, quantity: l.quantity + 1 } : l))
        : [...order.lines, { id: productId, quantity: 1, served: false }];
    const res = await api<{ orders: OrderRecord[] }>(`orders/${order.id}`, { lines: nextLines, status: 'preparing' }, 'PUT');
    setShop((prev) => ({ ...prev, orders: res.orders }));
  }

  async function markAllOrdersReady() {
    const preparing = (shopRef.current.orders || []).filter((o) => o.status !== 'ready');
    for (const o of preparing) {
      await api<{ orders: OrderRecord[] }>(`orders/${o.id}`, { status: 'ready' }, 'PUT');
    }
    const latest = await api<{ orders: OrderRecord[] }>('orders');
    setShop((prev) => ({ ...prev, orders: latest.orders }));
    note(`Marked ${preparing.length} orders ready.`, true);
  }

  async function toggleMenuAvailability(p: Product) {
    const next = await api<ShopState>(`products/${p.id}/availability`, { available: p.available === false });
    shopRef.current = next;
    setShop(next);
    note(`${p.name} marked ${p.available === false ? 'Available' : 'Sold Out'}.`);
  }

  async function settleRunningOrder(order: OrderRecord, paymentMode: 'cash' | 'upi') {
    const next = await api<ShopState>(`orders/${order.id}/settle`, { payment_mode: paymentMode });
    shopRef.current = next;
    setShop(next);
    if (activeOrder?.id === order.id) {
      setActiveOrder(null);
      setOrderLabel('');
      setSelectedCustomer(null);
      replaceBill(newBill(), false);
    }
    note(`Order #${order.token_no} settled (${paymentMode.toUpperCase()}).`, true);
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
    const increment = 1;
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
        getOrders: () => shopRef.current.orders || [],
        getOffers: () => shopRef.current.offers || [],
        createOrderDirect: async (args) => {
          const res = await api<{ orders: OrderRecord[] }>('orders', args);
          setShop((prev) => ({ ...prev, orders: res.orders }));
          const created = res.orders[res.orders.length - 1];
          return `Created Order #${created?.token_no || ''} in Order Book.`;
        },
        addToOrderDirect: async (tokenNo, lines) => {
          const target = (shopRef.current.orders || []).find((o) => o.token_no === Number(tokenNo));
          if (!target) throw Error(`Order #${tokenNo} not found.`);
          const merged = [...target.lines];
          for (const inc of lines) {
            const idx = merged.findIndex((l) => l.id === inc.id && !l.served);
            if (idx >= 0) merged[idx] = { ...merged[idx], quantity: merged[idx].quantity + inc.quantity };
            else merged.push({ id: inc.id, quantity: inc.quantity, served: false });
          }
          const res = await api<{ orders: OrderRecord[] }>(`orders/${target.id}`, { lines: merged, status: 'preparing' }, 'PUT');
          setShop((prev) => ({ ...prev, orders: res.orders }));
          return `Updated Order #${tokenNo}.`;
        },
        markOrderItemServedDirect: async (tokenNo, productId, served, all = false) => {
          const target = (shopRef.current.orders || []).find((o) => o.token_no === Number(tokenNo));
          if (!target) throw Error(`Order #${tokenNo} not found.`);
          const nextLines = target.lines.map((l) => (all || l.id === productId ? { ...l, served } : l));
          const res = await api<{ orders: OrderRecord[] }>(`orders/${target.id}`, { lines: nextLines }, 'PUT');
          setShop((prev) => ({ ...prev, orders: res.orders }));
          return all ? `Marked all items on Order #${tokenNo} served.` : `Marked item ${served ? 'served' : 'preparing'} on Order #${tokenNo}.`;
        },
        markOrderReadyDirect: async (args) => {
          const orders = shopRef.current.orders || [];
          const targets = args.all
            ? orders.filter((o) => o.status !== 'ready')
            : Array.isArray(args.token_nos)
            ? orders.filter((o) => args.token_nos!.map(Number).includes(o.token_no))
            : orders.filter((o) => o.token_no === Number(args.token_no));
          if (!targets.length) throw Error(args.all ? 'All orders are already ready.' : `Order #${args.token_no} not found.`);
          for (const t of targets) {
            await api<{ orders: OrderRecord[] }>(`orders/${t.id}`, { status: 'ready' }, 'PUT');
          }
          const latest = await api<{ orders: OrderRecord[] }>('orders');
          setShop((prev) => ({ ...prev, orders: latest.orders }));
          return `Marked ${targets.length} order(s) ready for payment.`;
        },
        updateOrderItemDirect: async (args) => {
          const target = (shopRef.current.orders || []).find((o) => o.token_no === Number(args.token_no));
          if (!target) throw Error(`Order #${args.token_no} not found.`);
          const patch: Record<string, unknown> = {};
          if (args.label !== undefined) patch.label = String(args.label).trim();
          if (args.product_id) {
            const qty = Number(args.quantity ?? 0);
            if (qty <= 0) {
              patch.lines = target.lines.filter((l) => l.id !== args.product_id);
            } else {
              const exists = target.lines.some((l) => l.id === args.product_id);
              patch.lines = exists
                ? target.lines.map((l) => (l.id === args.product_id ? { ...l, quantity: qty } : l))
                : [...target.lines, { id: args.product_id, quantity: qty, served: false }];
            }
          }
          const res = await api<{ orders: OrderRecord[] }>(`orders/${target.id}`, patch, 'PUT');
          setShop((prev) => ({ ...prev, orders: res.orders }));
          return `Updated Order #${args.token_no}.`;
        },
        settleOrderDirect: async (tokenNo, paymentMode) => {
          const target = (shopRef.current.orders || []).find((o) => o.token_no === Number(tokenNo));
          if (!target) throw Error(`Order #${tokenNo} not found.`);
          await settleRunningOrder(target, paymentMode);
          return `Order #${tokenNo} settled via ${paymentMode.toUpperCase()}.`;
        },
        cancelOrderDirect: async (tokenNo) => {
          const target = (shopRef.current.orders || []).find((o) => o.token_no === Number(tokenNo));
          if (!target) throw Error(`Order #${tokenNo} not found.`);
          const res = await api<{ orders: OrderRecord[] }>(`orders/${target.id}`, { status: 'cancelled' }, 'PUT');
          setShop((prev) => ({ ...prev, orders: res.orders }));
          return `Order #${tokenNo} cancelled.`;
        },
        toggleAvailabilityDirect: async (id, isAvailable) => {
          const next = await api<ShopState>(`products/${id}/availability`, { available: isAvailable });
          shopRef.current = next;
          setShop(next);
          return `Menu item marked ${isAvailable ? 'available' : 'sold out'}.`;
        },
        findCustomerDirect: async (query) => {
          const res = await api<{ customers: CustomerRecord[] }>('customers?q=' + encodeURIComponent(query));
          return res.customers.slice(0, 10).map((c) => ({
            id: c.id,
            tag_id: c.tag_id,
            name: c.name,
            phone: c.phone,
            last4: c.phone ? c.phone.slice(-4) : '',
            points: c.points,
          }));
        },
        saveCustomerDirect: async (args) => {
          let targetId = args.id;
          let existing: CustomerRecord | undefined;
          if (!targetId && args.query) {
            const found = await api<{ customers: CustomerRecord[] }>('customers?q=' + encodeURIComponent(args.query));
            if (found.customers.length) {
              existing = found.customers[0];
              targetId = existing.id;
            }
          }
          const payload = {
            name: args.name ?? existing?.name ?? '',
            phone: args.phone ?? existing?.phone ?? '',
            notes: args.notes ?? existing?.notes ?? '',
          };
          const res = targetId
            ? await api<{ customer: CustomerRecord }>(`customers/${targetId}`, payload, 'PUT')
            : await api<{ customer: CustomerRecord }>('customers', payload);
          setCustomers((prev) => [res.customer, ...prev.filter((c) => c.id !== res.customer.id)]);
          return {
            id: res.customer.id,
            tag_id: res.customer.tag_id,
            name: res.customer.name,
            phone: res.customer.phone,
            last4: res.customer.phone ? res.customer.phone.slice(-4) : '',
          };
        },
        deleteCustomerDirect: async (args) => {
          let targetId = args.id;
          if (!targetId && args.query) {
            const found = await api<{ customers: CustomerRecord[] }>('customers?q=' + encodeURIComponent(args.query));
            if (!found.customers.length) throw Error(`Customer "${args.query}" not found.`);
            targetId = found.customers[0].id;
          }
          if (!targetId) throw Error('Specify customer to delete.');
          const res = await api<{ customers: CustomerRecord[] }>(`customers/${targetId}`, undefined, 'DELETE');
          setCustomers(res.customers || []);
          return 'Customer deleted.';
        },
        attachCustomerToOrderDirect: async (args) => {
          const target = (shopRef.current.orders || []).find((o) => o.token_no === Number(args.token_no));
          if (!target) throw Error(`Order #${args.token_no} not found.`);
          let custId = args.customer_id || '';
          if (!custId && args.query) {
            const res = await api<{ customers: CustomerRecord[] }>('customers?q=' + encodeURIComponent(args.query));
            if (!res.customers.length) throw Error(`Customer "${args.query}" not found.`);
            custId = res.customers[0].id;
          }
          if (!custId) throw Error('Specify customer name or mobile.');
          const updated = await api<{ orders: OrderRecord[] }>(`orders/${target.id}`, { customer_id: custId }, 'PUT');
          setShop((prev) => ({ ...prev, orders: updated.orders }));
          return `Attached customer to Order #${args.token_no}.`;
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
    if (nextTab !== 'Counter' && !cardOverride) {
      setAiMinimized(true);
    } else if (nextTab === 'Counter') {
      setAiMinimized(false);
    }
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

  async function handleLogout() {
    await api('auth/logout', {}).catch(() => {});
    setAuthState('unauthenticated');
  }

  if (authState === 'loading') {
    return (
      <div className="min-h-screen bg-[#f4f6f3] flex items-center justify-center text-sm text-stone-500">
        Loading {authShop.name}…
      </div>
    );
  }

  if (authState === 'unauthenticated') {
    return (
      <LoginScreen
        shopName={authShop.name}
        tagline={authShop.tagline}
        onSuccess={() => {
          setAuthState('authenticated');
          loadShop();
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#fafaf9] text-zinc-950">
      <Header
        shopName={shop.shop?.name || authShop.name}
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
        sound={sound}
        onToggleSound={toggleSound}
        liveActive={false}
        adminOpen={adminOpen}
        onAdminOpenChange={setAdminOpen}
        onAdminUpdated={loadShop}
        onLogout={handleLogout}
      />

      <main className="mx-auto max-w-7xl px-3 py-4 pb-40 sm:px-6 sm:py-6 sm:pb-10 space-y-5">

        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-stone-200/80 pb-2.5">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-900">
              {tab === 'Counter'
                ? 'Home & Counter'
                : tab === 'Orders'
                ? 'Order Book'
                : tab === 'Inventory'
                ? 'Cafe Menu'
                : tab === 'Offers'
                ? 'Combos & Offers'
                : tab === 'Customers'
                ? 'Customers'
                : tab === 'Sales'
                ? 'Saved Receipts & Bills'
                : 'Business Reports & Analytics'}
            </h1>
            <p className="text-xs text-stone-500">
              {tab === 'Counter'
                ? 'Glance at running orders, take voice orders, or do instant direct sales.'
                : tab === 'Orders'
                ? 'Tap items to mark served (price stays in total), add items, or settle payment.'
                : tab === 'Inventory'
                ? 'Edit menu items, prices, categories, and availability.'
                : tab === 'Offers'
                ? 'Manage active combos, student deals, and discounts.'
                : tab === 'Customers'
                ? 'Optional regular customer tracking (ready for future loyalty points).'
                : tab === 'Sales'
                ? 'Review completed bills and itemized receipts.'
                : '14-day revenue trends, top items, and low-stock alerts.'}
            </p>
          </div>
        </div>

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
          minimized={aiMinimized}
          onToggleMinimize={() => setAiMinimized((v) => !v)}
        />

        {tab === 'Counter' && (
          <div className="space-y-4">
            <RunningOrdersStrip
              orders={shop.orders || []}
              activeOrderId={activeOrder?.id || null}
              getProduct={product}
              locked={locked}
              onSelectOrder={selectRunningOrder}
              onMarkReady={(o) => run(() => markOrderReady(o))}
              onSettleOrder={(o, mode) => run(() => settleRunningOrder(o, mode))}
              onViewOrderBook={() => switchTab('Orders')}
            />

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
              <div className="order-2 lg:order-1 lg:col-span-7 xl:col-span-8">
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

              <div className="order-1 lg:order-2 lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20">
                <BillPanel
                  bill={bill}
                  activeOrder={activeOrder}
                  orderLabel={orderLabel}
                  onOrderLabelChange={setOrderLabel}
                  selectedCustomer={selectedCustomer}
                  customers={customers}
                  onSelectCustomer={setSelectedCustomer}
                  onQuickCreateCustomer={async (name, phone) => {
                    const res = await api<{ customer: CustomerRecord }>('customers', { name, phone });
                    setCustomers((prev) => [res.customer, ...prev]);
                    setSelectedCustomer(res.customer);
                  }}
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
                    if (!p || quantity <= 0) {
                      note('Enter a positive quantity for ' + (p?.name || 'item'));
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
                  onSaveDirect={(mode) => run(() => save(mode))}
                  onSaveToOrderBook={() => run(saveToOrderBook)}
                  onCancelOrderEdit={() => {
                    setActiveOrder(null);
                    setOrderLabel('');
                    setSelectedCustomer(null);
                    replaceBill(newBill(), false);
                  }}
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
          </div>
        )}

        {tab === 'Orders' && (
          <OrderBookView
            orders={shop.orders || []}
            products={shop.products}
            activeOrderId={activeOrder?.id || null}
            getProduct={product}
            locked={locked}
            onSelectOrder={(o) => {
              selectRunningOrder(o);
              switchTab('Counter');
            }}
            onToggleItemServed={(o, idx) => run(() => toggleOrderItemServed(o, idx))}
            onChangeItemQty={(o, idx, delta) => run(() => changeOrderItemQty(o, idx, delta))}
            onQuickAddAddon={(o, pid) => run(() => quickAddOrderAddon(o, pid))}
            onMarkReady={(o) => run(() => markOrderReady(o))}
            onMarkAllReady={() => run(markAllOrdersReady)}
            onSettleOrder={(o, mode) => run(() => settleRunningOrder(o, mode))}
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
                category: p.category || '',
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
            onToggleAvailability={(p) => run(() => toggleMenuAvailability(p))}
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

        {tab === 'Offers' && (
          <OffersView
            offers={shop.offers || []}
            onOffersUpdated={(offers) => setShop((prev) => ({ ...prev, offers }))}
          />
        )}

        {tab === 'Customers' && (
          <CustomersView customers={customers} onCustomersUpdated={loadShop} />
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
            className="fixed bottom-[4.35rem] left-3 z-20 inline-flex items-center gap-2 rounded-full bg-zinc-950 px-3.5 py-2.5 text-xs font-semibold text-yellow-400 shadow-lg lg:hidden print:hidden"
          >
            <span>{activeOrder ? `#${activeOrder.token_no}` : `${bill.lines.length} items`}</span>
            <span>·</span>
            <span>{money(total)}</span>
          </a>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-stone-200 bg-white/95 backdrop-blur sm:hidden print:hidden"
      >
        {[
          { key: 'Counter' as TabKey, label: 'Home', icon: ShoppingBag },
          { key: 'Orders' as TabKey, label: 'Orders', icon: ClipboardList },
          { key: 'Inventory' as TabKey, label: 'Menu', icon: Package },
          { key: 'Offers' as TabKey, label: 'Offers', icon: Tag },
          { key: 'Sales' as TabKey, label: 'Sales', icon: ReceiptText },
        ].map(({ key, label, icon: Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                switchTab(key);
                setSearch('');
                setBrand('');
                setPage(0);
                setSheetMode('closed');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium cursor-pointer ${
                active ? 'text-zinc-950 font-bold border-t-2 border-yellow-400 bg-yellow-50/60' : 'text-stone-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
