import { check } from './ledger.mjs';
import {
  matchingGuide,
  checkoutGuide,
  lookupTool,
  salesSummaryTool,
  recentBillsTool,
  lowStockTool,
  addProductTool,
  receiveStockTool,
  updateProductTool,
  saveNicknameTool,
  printReceiptTool,
  applyDiscountTool,
  listRunningOrdersTool,
  createOrderTool,
  addToOrderTool,
  markOrderItemServedTool,
  markOrderReadyTool,
  updateOrderItemTool,
  settleOrderTool,
  cancelOrderTool,
  toggleAvailabilityTool,
  listOffersTool,
  findCustomerTool,
  saveCustomerTool,
  deleteCustomerTool,
  attachCustomerToOrderTool,
  findProducts,
  preMatchProducts,
  reportsInRupees,
} from './catalog.mjs';

async function post(url, headers, body, label) {
  let r;
  try {
    r = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(30000) });
  } catch (err) {
    throw Error(`${label} unreachable (${new URL(url).host}): ${err.message}. Check that the tunnel URL is active.`);
  }
  check(r.ok, label + ' returned HTTP ' + r.status + '. Check provider credentials, model and quota.');
  return r.json();
}

export async function liveSession(keys = {}) {
  const key = keys.geminiKey || process.env.GEMINI_API_KEY;
  check(key, 'Gemini API key not configured on server. Set it in Admin Settings or .env.');
  const token = await post(
    'https://generativelanguage.googleapis.com/v1beta/auth_tokens',
    { 'content-type': 'application/json', 'x-goog-api-key': key },
    JSON.stringify({ uses: 1 }),
    'Gemini Live'
  );
  check(token.name, 'Gemini did not issue a live session token.');
  return { token: token.name, model: keys.geminiLiveModel || process.env.GEMINI_LIVE_MODEL || 'gemini-3.8-live' };
}

/**
 * Modular server-side speech-to-text router.
 * Supports Sarvam Saaras v4 and Gemini direct audio.
 * Future local STT providers (e.g. whisper.cpp over HTTP/CLI) plug in here
 * without changing command interpretation or ledger logic.
 */
export async function transcribeAudio(provider, audio, keys = {}) {
  if (provider === 'sarvam') {
    const sarvamKey = keys.sarvamKey || process.env.SARVAM_API_KEY;
    check(sarvamKey, 'Sarvam API key not set. Add it in 🔑 Settings or .env for Sarvam transcription.');
    const form = new FormData();
    form.set('file', new Blob([Buffer.from(audio, 'base64')], { type: 'audio/wav' }), 'order.wav');
    form.set('model', 'saaras:v4');
    form.set('mode', 'codemix');
    form.set('language_code', 'hi-IN');
    const result = await post(
      'https://api.sarvam.ai/speech-to-text',
      { 'api-subscription-key': sarvamKey },
      form,
      'Sarvam'
    );
    check(result.transcript, 'No speech detected.');
    return { transcript: result.transcript, inlinePart: null };
  }
  if (provider === 'groq') {
    const groqKey = keys.groqKey || process.env.GROQ_API_KEY;
    check(groqKey, 'Groq API key not set. Add it in 🔑 Settings (top right) or .env.');
    const form = new FormData();
    form.set('file', new Blob([Buffer.from(audio, 'base64')], { type: 'audio/wav' }), 'order.wav');
    form.set('model', 'whisper-large-v3-turbo');
    const result = await post(
      'https://api.groq.com/openai/v1/audio/transcriptions',
      { authorization: `Bearer ${groqKey}` },
      form,
      'Groq Whisper'
    );
    const transcript = String(result.text || '').trim();
    check(transcript, 'No speech detected.');
    return { transcript, inlinePart: null };
  }
  if (provider === 'colab') {
    const rawBase = (keys.colabSttUrl || process.env.COLAB_STT_URL || keys.colabUrl || process.env.COLAB_OPENAI_URL || '').replace(/\/+$/, '');
    check(rawBase, 'Custom Runtime URL not set. Add it in 🔑 Settings (top right) or .env.');
    const sttEndpoint = rawBase.endsWith('/v1') ? `${rawBase}/audio/transcriptions` : `${rawBase}/v1/audio/transcriptions`;
    const form = new FormData();
    form.set('file', new Blob([Buffer.from(audio, 'base64')], { type: 'audio/wav' }), 'order.wav');
    form.set('model', 'deepdml/faster-whisper-large-v3-turbo-ct2');
    const result = await post(sttEndpoint, {}, form, 'Custom Runtime STT');
    const transcript = String(result.text || '').trim();
    check(transcript, 'No speech detected.');
    return { transcript, inlinePart: null };
  }
  return { transcript: '', inlinePart: { inlineData: { mimeType: 'audio/wav', data: audio } } };
}

/**
 * Natural server-side Text-to-Speech for single-command mode.
 * Uses Sarvam Bulbul TTS if SARVAM_API_KEY is set, otherwise Gemini TTS (Aoede voice).
 * Returns { audio: base64, mimeType } or { audio: null } if unavailable.
 */
export async function synthesizeSpeech(text, keys = {}) {
  const clean = String(text || '').trim().slice(0, 500);
  if (!clean) return { audio: null };

  const sarvamKey = keys.sarvamKey || process.env.SARVAM_API_KEY;
  if (sarvamKey) {
    try {
      const lang = /[\u0900-\u097F]/.test(clean) ? 'hi-IN' : 'en-IN';
      const data = await post(
        'https://api.sarvam.ai/text-to-speech',
        { 'content-type': 'application/json', 'api-subscription-key': sarvamKey },
        JSON.stringify({
          inputs: [clean],
          target_language_code: lang,
          speaker: 'anushka',
          model: 'bulbul:v2',
        }),
        'Sarvam TTS'
      );
      if (data.audios?.[0]) return { audio: data.audios[0], mimeType: 'audio/wav' };
    } catch {
      // Fall through to Gemini TTS or browser fallback
    }
  }

  const key = keys.geminiKey || process.env.GEMINI_API_KEY;
  if (key) {
    try {
      const ttsModel = process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts';
      const data = await post(
        'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(ttsModel) + ':generateContent',
        { 'content-type': 'application/json', 'x-goog-api-key': key },
        JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: clean }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } } },
          },
        }),
        'Gemini TTS'
      );
      const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (part?.inlineData) return { audio: part.inlineData.data, mimeType: part.inlineData.mimeType || 'audio/wav' };
    } catch {
      // Graceful fallback to browser speechSynthesis
    }
  }

  return { audio: null };
}

function toJsonSchema(schema) {
  if (!schema || typeof schema !== 'object') return schema;
  const out = { ...schema };
  if (typeof out.type === 'string') out.type = out.type.toLowerCase();
  if (out.properties) {
    out.properties = Object.fromEntries(
      Object.entries(out.properties).map(([k, v]) => [k, toJsonSchema(v)])
    );
  }
  if (out.items) out.items = toJsonSchema(out.items);
  return out;
}

function executeServerTool(name, args, state, context) {
  let response;
  if (name === 'find_products') {
    response = findProducts(state.currentProducts, args?.query || '');
    if (response.matches?.length) {
      state.uiCard = {
        type: 'stock_lookup',
        data: { query: args?.query || '', matches: response.matches.slice(0, 6) },
      };
    }
  } else if (name === 'get_sales_summary') {
    const raw = context.reports || { today: { total: state.today, count: 0 } };
    state.uiCard = { type: 'sales_summary', data: raw, focus: args?.focus === 'top_products' ? 'top_products' : 'summary' };
    response = reportsInRupees(raw);
  } else if (name === 'get_recent_bills') {
    const limit = Math.max(1, Math.min(10, Number(args?.limit || 5)));
    const bills = (context.recentSales || []).slice(0, limit);
    state.uiCard = { type: 'recent_bills', data: bills };
    response = { bills: bills.map((b) => ({ id: b.id, day: b.day, rupees: b.total / 100, itemsCount: b.lines.length })) };
  } else if (name === 'get_low_stock') {
    const low =
      context.reports?.lowStock ||
      state.currentProducts
        .map((p) => ({
          id: p.id,
          name: p.name,
          brand: p.brand,
          unit: p.unit,
          available: p.stock / (p.unit === 'kg' ? 1000 : 1),
          price: p.price,
        }))
        .filter((p) => p.available <= 5)
        .slice(0, 8);
    response = { lowStock: low };
    state.uiCard = { type: 'low_stock', data: low };
  } else if (name === 'add_product' && context.onAddProduct) {
    state.updatedShop = context.onAddProduct(args);
    state.currentProducts = state.updatedShop.products;
    response = { ok: true, message: `Added ${args.name}` };
    state.uiCard = { type: 'inventory_updated', data: { operation: 'Added product', item: args } };
  } else if (name === 'receive_stock' && context.onReceiveStock) {
    state.updatedShop = context.onReceiveStock(args);
    state.currentProducts = state.updatedShop.products;
    const item = state.currentProducts.find((p) => p.id === args.id);
    response = { ok: true, product: item ? { id: item.id, name: item.name, stock: item.stock, unit: item.unit } : null };
    state.uiCard = { type: 'inventory_updated', data: { operation: 'Stock received', item, quantity: args.quantity } };
  } else if (name === 'update_product' && context.onUpdateProduct) {
    state.updatedShop = context.onUpdateProduct(args);
    state.currentProducts = state.updatedShop.products;
    const item = state.currentProducts.find((p) => p.id === args.id);
    response = {
      ok: true,
      product: item ? { id: item.id, name: item.name, price: item.price, stock: item.stock, unit: item.unit } : null,
    };
    state.uiCard = { type: 'inventory_updated', data: { operation: 'Product updated', item } };
  } else if (name === 'save_nickname' && context.onSaveNickname) {
    state.updatedShop = context.onSaveNickname(args.id, args.alias);
    state.currentProducts = state.updatedShop.products;
    const item = state.currentProducts.find((p) => p.id === args.id);
    response = { ok: true, product: item ? { id: item.id, name: item.name, aliases: item.aliases } : null };
    state.uiCard = { type: 'inventory_updated', data: { operation: `Saved nickname “${args.alias}”`, item } };
  } else if (name === 'print_receipt') {
    response = { ok: true, printReceiptId: args?.id || 'latest' };
    state.printReceipt = args?.id || 'latest';
  } else if (name === 'list_running_orders') {
    const orders = state.currentOrders || context.orders || [];
    state.autoView = 'Orders';
    response = {
      orders: orders.map((o) => ({
        token_no: o.token_no,
        label: o.label,
        status: o.status,
        items: (o.lines || []).map((l) => {
          const p = state.currentProducts.find((prod) => prod.id === l.id);
          return { id: l.id, name: p?.name || l.id, quantity: l.quantity, served: Boolean(l.served) };
        }),
      })),
    };
  } else if (name === 'create_order' && context.onCreateOrder) {
    state.updatedShop = context.onCreateOrder(args);
    state.currentOrders = state.updatedShop.orders;
    const latest = state.currentOrders[state.currentOrders.length - 1];
    response = {
      ok: true,
      token_no: latest?.token_no,
      label: latest?.label,
      note: `Order #${latest?.token_no} created. For follow-up additions, call add_to_order(token_no=${latest?.token_no}) with ONLY the newly requested items.`,
    };
  } else if (name === 'add_to_order' && context.onUpdateOrder) {
    const orders = state.currentOrders || context.orders || [];
    const target = orders.find((o) => Number(o.token_no) === Number(args?.token_no));
    if (!target) throw Error(`Order #${args?.token_no} not found.`);
    const merged = [...(target.lines || [])];
    for (const incoming of args?.lines || []) {
      const idx = merged.findIndex((l) => l.id === incoming.id && !l.served);
      if (idx >= 0) merged[idx] = { ...merged[idx], quantity: merged[idx].quantity + incoming.quantity };
      else merged.push({ id: incoming.id, quantity: incoming.quantity, served: false });
    }
    state.updatedShop = context.onUpdateOrder(target.id, { lines: merged, status: 'preparing' });
    state.currentOrders = state.updatedShop.orders;
    response = { ok: true, token_no: target.token_no, lines: merged };
  } else if (name === 'mark_order_item_served' && context.onUpdateOrder) {
    const orders = state.currentOrders || context.orders || [];
    const target = orders.find((o) => Number(o.token_no) === Number(args?.token_no));
    if (!target) throw Error(`Order #${args?.token_no} not found.`);
    const servedVal = args?.served === undefined ? true : Boolean(args.served);
    let matched = false;
    const nextLines = (target.lines || []).map((l) => {
      if (args?.all || l.id === args?.product_id) {
        matched = true;
        return { ...l, served: servedVal };
      }
      return l;
    });
    if (!matched) throw Error(`Item not found in Order #${args?.token_no}.`);
    state.updatedShop = context.onUpdateOrder(target.id, { lines: nextLines });
    state.currentOrders = state.updatedShop.orders;
    response = { ok: true, token_no: target.token_no, served: servedVal, count: nextLines.length };
  } else if (name === 'mark_order_ready' && context.onUpdateOrder) {
    const orders = state.currentOrders || context.orders || [];
    const targets = args?.all
      ? orders.filter((o) => o.status !== 'ready')
      : Array.isArray(args?.token_nos)
      ? orders.filter((o) => args.token_nos.map(Number).includes(Number(o.token_no)))
      : orders.filter((o) => Number(o.token_no) === Number(args?.token_no));
    if (!targets.length) throw Error(args?.all ? 'All orders are already ready.' : `Order #${args?.token_no} not found.`);
    for (const t of targets) {
      state.updatedShop = context.onUpdateOrder(t.id, { status: 'ready' });
    }
    state.currentOrders = state.updatedShop.orders;
    response = { ok: true, markedTokens: targets.map((t) => t.token_no), status: 'ready' };
  } else if (name === 'update_order_item' && context.onUpdateOrder) {
    const orders = state.currentOrders || context.orders || [];
    const target = orders.find((o) => Number(o.token_no) === Number(args?.token_no));
    if (!target) throw Error(`Order #${args?.token_no} not found.`);
    const patch = {};
    if (args?.label !== undefined) patch.label = String(args.label).trim();
    if (args?.product_id) {
      const qty = Number(args.quantity ?? 0);
      if (qty <= 0) {
        patch.lines = (target.lines || []).filter((l) => l.id !== args.product_id);
      } else {
        const exists = (target.lines || []).some((l) => l.id === args.product_id);
        patch.lines = exists
          ? target.lines.map((l) => (l.id === args.product_id ? { ...l, quantity: qty } : l))
          : [...(target.lines || []), { id: args.product_id, quantity: qty, served: false }];
      }
    }
    state.updatedShop = context.onUpdateOrder(target.id, patch);
    state.currentOrders = state.updatedShop.orders;
    response = { ok: true, token_no: target.token_no };
  } else if (name === 'settle_order' && context.onSettleOrder) {
    const orders = state.currentOrders || context.orders || [];
    const target = orders.find((o) => Number(o.token_no) === Number(args?.token_no));
    if (!target) throw Error(`Order #${args?.token_no} not found.`);
    state.updatedShop = context.onSettleOrder(target.id, args?.payment_mode || 'cash');
    state.currentOrders = state.updatedShop.orders;
    response = { ok: true, token_no: target.token_no, payment_mode: args?.payment_mode || 'cash' };
  } else if (name === 'cancel_order' && context.onUpdateOrder) {
    const orders = state.currentOrders || context.orders || [];
    const target = orders.find((o) => Number(o.token_no) === Number(args?.token_no));
    if (!target) throw Error(`Order #${args?.token_no} not found.`);
    state.updatedShop = context.onUpdateOrder(target.id, { status: 'cancelled' });
    state.currentOrders = state.updatedShop.orders;
    state.autoView = 'Orders';
    response = { ok: true, token_no: target.token_no, status: 'cancelled' };
  } else if (name === 'toggle_item_availability' && context.onToggleAvailability) {
    state.updatedShop = context.onToggleAvailability(args?.id, Boolean(args?.available));
    state.currentProducts = state.updatedShop.products;
    response = { ok: true, id: args?.id, available: Boolean(args?.available) };
  } else if (name === 'list_offers') {
    state.autoView = 'Offers';
    const offers = (context.offers || []).filter((o) => o.active);
    response = {
      offers: offers.map((o) => ({
        id: o.id,
        title: o.title,
        type: o.offer_type,
        description: o.description,
        priceRupees: o.price ? o.price / 100 : 0,
      })),
    };
  } else if (name === 'find_customer' && context.onFindCustomers) {
    const matches = context.onFindCustomers(args?.query || '');
    response = {
      customers: matches.slice(0, 10).map((c) => ({
        id: c.id,
        tag_id: c.tag_id,
        name: c.name,
        phone: c.phone,
        last4: c.phone ? c.phone.slice(-4) : '',
        points: c.points,
      })),
    };
  } else if (name === 'save_customer' && context.onSaveCustomer) {
    let targetId = args?.id;
    let existing;
    if (!targetId && args?.query && context.onFindCustomers) {
      const found = context.onFindCustomers(args.query);
      if (found.length) {
        existing = found[0];
        targetId = existing.id;
      }
    }
    const saved = context.onSaveCustomer({
      ...(targetId ? { id: targetId } : {}),
      name: args?.name ?? existing?.name ?? '',
      phone: args?.phone ?? existing?.phone ?? '',
      notes: args?.notes ?? existing?.notes ?? '',
    });
    response = {
      ok: true,
      customer: { id: saved.id, tag_id: saved.tag_id, name: saved.name, phone: saved.phone, last4: saved.phone ? saved.phone.slice(-4) : '' },
    };
  } else if (name === 'delete_customer' && context.onDeleteCustomer) {
    let targetId = args?.id;
    if (!targetId && args?.query && context.onFindCustomers) {
      const found = context.onFindCustomers(args.query);
      if (!found.length) throw Error(`Customer "${args.query}" not found.`);
      targetId = found[0].id;
    }
    if (!targetId) throw Error('Specify customer id or query to delete.');
    context.onDeleteCustomer(targetId);
    response = { ok: true, deletedId: targetId };
  } else if (name === 'attach_customer_to_order' && context.onUpdateOrder && context.onFindCustomers) {
    const orders = state.currentOrders || context.orders || [];
    const target = orders.find((o) => Number(o.token_no) === Number(args?.token_no));
    if (!target) throw Error(`Order #${args?.token_no} not found.`);
    let custId = args?.customer_id || '';
    if (!custId && args?.query) {
      const found = context.onFindCustomers(args.query);
      if (!found.length) throw Error(`Customer "${args.query}" not found.`);
      custId = found[0].id;
    }
    if (!custId) throw Error('Specify customer name, mobile, or customer_id.');
    state.updatedShop = context.onUpdateOrder(target.id, { customer_id: custId });
    state.currentOrders = state.updatedShop.orders;
    response = { ok: true, token_no: target.token_no, customer_id: custId };
  } else if (name === 'apply_discount') {
    const target = args?.target;
    const discountType = args?.discountType;
    const value = Number(args?.value || 0);
    let lines = [...(state.billLines || [])];
    let billDiscount = state.billDiscount || 0;
    if (target === 'item') {
      const idx = lines.findIndex((l) => l.id === args?.productId);
      const prod = state.currentProducts.find((p) => p.id === args?.productId);
      if (idx === -1 || !prod) throw Error('Add that item to the bill first before applying a discount.');
      const baseUnit = lines[idx].unitPrice ?? prod.price;
      let nextUnit = baseUnit;
      if (discountType === 'percent') nextUnit = Math.max(100, Math.round(baseUnit * (1 - value / 100)));
      else if (discountType === 'flat_rupees') {
        const perUnitOff = Math.round((value * 100) / (lines[idx].quantity || 1));
        nextUnit = Math.max(100, baseUnit - perUnitOff);
      } else if (discountType === 'custom_rate') nextUnit = Math.max(100, Math.round(value * 100));
      lines[idx] = { ...lines[idx], unitPrice: nextUnit };
      state.billLines = lines;
      state.billUpdated = { lines, discount: billDiscount };
      response = { ok: true, item: prod.name, newUnitPriceRupees: nextUnit / 100, lines };
    } else {
      const subtotal = lines.reduce((s, l) => {
        const prod = state.currentProducts.find((p) => p.id === l.id);
        return s + Math.round((l.unitPrice ?? prod?.price ?? 0) * l.quantity);
      }, 0);
      if (discountType === 'percent') billDiscount = Math.round(subtotal * (value / 100));
      else if (discountType === 'flat_rupees') billDiscount = Math.round(value * 100);
      billDiscount = Math.max(0, Math.min(subtotal, billDiscount));
      state.billDiscount = billDiscount;
      state.billUpdated = { lines, discount: billDiscount };
      response = { ok: true, billDiscountRupees: billDiscount / 100, finalTotalRupees: (subtotal - billDiscount) / 100 };
    }
  } else {
    response = { ok: false, error: 'Action unavailable in this mode.' };
  }
  return response;
}

export async function interpret(input, products, today, context = {}) {
  const startedAt = Date.now();
  const keys = context.keys || {};
  const { provider, audio } = input;
  check(provider === 'gemini' || provider === 'sarvam' || provider === 'groq' || provider === 'colab', 'Unknown speech provider.');

  let words = String(input.text || '').slice(0, 2000);
  const parts = [];
  if (audio) {
    const stt = await transcribeAudio(provider, audio, keys);
    if (stt.transcript) words = stt.transcript;
    if (stt.inlinePart) parts.push(stt.inlinePart);
  }
  check(words || parts.length, 'Speak or enter a command.');

  const matchText = words || String(input.interimText || '');
  const candidateProducts = matchText ? preMatchProducts(products, matchText) : [];
  const payloadObj = {
    words,
    currentView: input.currentView || 'Counter',
    billProducts: products.filter((p) => input.lines?.some((line) => line.id === p.id)).map(({ photo, ...p }) => p),
    candidateProducts,
    todayPaise: today,
    currentBill: input.lines,
    previousQuestion: input.question,
  };
  parts.push({ text: JSON.stringify(payloadObj) });

  const counterActionTool = {
    name: 'counter_action',
    description: 'Respond to one shopkeeper turn.',
    parameters: {
      type: 'OBJECT',
      properties: {
        transcript: { type: 'STRING' },
        action: {
          type: 'STRING',
          enum: ['bill', 'save', 'finish', 'new_bill', 'discard', 'keep', 'answer', 'new_product', 'receive', 'print_receipt'],
        },
        view: {
          type: 'STRING',
          enum: ['Counter', 'Orders', 'Inventory', 'Offers', 'Sales', 'Customers', 'Reports'],
          description: 'Optional screen to navigate to after handling this turn.',
        },
        reply: { type: 'STRING' },
        lines: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: { id: { type: 'STRING' }, quantity: { type: 'NUMBER' } },
            required: ['id', 'quantity'],
          },
        },
        receipt: {
          type: 'OBJECT',
          properties: { id: { type: 'STRING' }, quantity: { type: 'NUMBER' } },
          required: ['id', 'quantity'],
        },
        product: {
          type: 'OBJECT',
          properties: {
            brand: { type: 'STRING' },
            name: { type: 'STRING' },
            unit: { type: 'STRING', enum: ['kg', 'packet', 'piece'] },
            price: { type: 'NUMBER' },
            stock: { type: 'NUMBER' },
          },
          required: ['name', 'unit', 'price', 'stock'],
        },
      },
      required: ['transcript', 'action', 'reply'],
    },
  };

  const serverTools = [
    lookupTool,
    salesSummaryTool,
    recentBillsTool,
    lowStockTool,
    addProductTool,
    receiveStockTool,
    updateProductTool,
    saveNicknameTool,
    printReceiptTool,
    applyDiscountTool,
    listRunningOrdersTool,
    createOrderTool,
    addToOrderTool,
    markOrderItemServedTool,
    markOrderReadyTool,
    updateOrderItemTool,
    settleOrderTool,
    cancelOrderTool,
    toggleAvailabilityTool,
    listOffersTool,
    findCustomerTool,
    saveCustomerTool,
    deleteCustomerTool,
    attachCustomerToOrderTool,
  ];
  const serverToolNames = serverTools.map((t) => t.name);
  const systemPrompt =
    matchingGuide +
    ' ' +
    checkoutGuide +
    ' Interpret Hindi, regional speech and Hinglish cafe orders. Transcribe faithfully. If candidateProducts already contains the matching items, do NOT call find_products—call counter_action immediately in 1 turn. Keep replies ultra-brief (<=5 words when confirming or opening a screen). Do NOT read out menu items, prices, or all orders when opening Menu/Order Book unless explicitly asked. When referring to a customer mobile number, mentioning the last 2 or 4 digits is enough. Use find_customer, save_customer, and attach_customer_to_order for customer management. Use mark_order_ready(all=true) when asked to mark all orders done, and mark_order_item_served(all=true) for all items in an order. Never claim an action is done before the tool returns ok=true.';

  const toolState = {
    currentProducts: products,
    currentOrders: context.orders || null,
    updatedShop: null,
    uiCard: null,
    printReceipt: null,
    billLines: input.lines || [],
    billDiscount: Number(input.discount || 0),
    billUpdated: null,
    today,
  };

  if (provider === 'colab' || provider === 'groq') {
    const isGroq = provider === 'groq';
    const baseUrl = isGroq
      ? 'https://api.groq.com/openai/v1'
      : (keys.colabUrl || process.env.COLAB_OPENAI_URL || '').replace(/\/+$/, '');
    check(baseUrl, 'Custom Runtime URL not set. Add it in 🔑 Settings (top right) or .env.');
    const apiKey = isGroq ? (keys.groqKey || process.env.GROQ_API_KEY) : 'ollama';
    if (isGroq) check(apiKey, 'Groq API key not set. Add it in 🔑 Settings (top right) or .env.');
    const targetModel = isGroq
      ? (keys.groqModel || process.env.GROQ_MODEL || 'llama-3.3-70b-versatile')
      : (keys.colabModel || process.env.COLAB_MODEL || 'qwen2.5:7b');
    const openAiTools = [...serverTools, counterActionTool].map((t) => ({
      type: 'function',
      function: { name: t.name, description: t.description, parameters: toJsonSchema(t.parameters) },
    }));
    const messages = [
      { role: 'system', content: systemPrompt + ' Always finish by calling counter_action.' },
      { role: 'user', content: JSON.stringify(payloadObj) },
    ];
    for (let attempt = 0; attempt < 6; attempt++) {
      const result = await post(
        `${baseUrl}/chat/completions`,
        { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        JSON.stringify({ model: targetModel, messages, tools: openAiTools, tool_choice: 'auto' }),
        isGroq ? 'Groq' : 'Custom Runtime'
      );
      const msg = result.choices?.[0]?.message;
      const calls = msg?.tool_calls || [];
      if (!calls.length) break;
      messages.push(msg);
      for (const tc of calls) {
        const fnName = tc.function?.name;
        const args = typeof tc.function?.arguments === 'string' ? JSON.parse(tc.function.arguments || '{}') : (tc.function?.arguments || {});
        if (fnName === 'counter_action') {
          if (args.action === 'bill' && toolState.uiCard?.type === 'stock_lookup') toolState.uiCard = null;
          return {
            ...args,
            transcript: words || args.transcript,
            latencyMs: Date.now() - startedAt,
            ...(toolState.uiCard ? { uiCard: toolState.uiCard } : {}),
            ...(toolState.updatedShop ? { shop: toolState.updatedShop } : {}),
          };
        }
        let resp;
        try {
          resp = executeServerTool(fnName, args, toolState, context);
        } catch (err) {
          resp = { ok: false, error: err.message };
        }
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(resp) });
      }
    }
    throw Error('Colab model did not return a counter_action. Try qwen2.5:7b or Gemini.');
  }

  const key = keys.geminiKey || process.env.GEMINI_API_KEY;
  check(key, 'Gemini API key not set. Add it in 🔑 Settings (top right) or .env to use voice or AI commands.');

  const tools = [{ functionDeclarations: [...serverTools, counterActionTool] }];
  const preferredModel =
    input.geminiModel || keys.geminiModel || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const fallbackOrder = [
    preferredModel,
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-3.8-flash',
  ];
  const modelsToTry = [...new Set(fallbackOrder.filter(Boolean))];
  const contents = [{ role: 'user', parts }];

  for (let attempt = 0; attempt < 6; attempt++) {
    let result;
    let lastErr;
    for (const model of modelsToTry) {
      try {
        result = await post(
          'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
          { 'content-type': 'application/json', 'x-goog-api-key': key },
          JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            tools,
            toolConfig: {
              functionCallingConfig: {
                mode: 'ANY',
                allowedFunctionNames: [...serverToolNames, 'counter_action'],
              },
            },
          }),
          'Gemini'
        );
        break;
      } catch (err) {
        lastErr = err;
        // Auto-fallback to the next Gemini model on rate-limit (429) or transient overload (503).
        if (!/HTTP (429|503)/.test(err.message)) throw err;
      }
    }
    if (!result) throw lastErr;

    const content = result.candidates?.[0]?.content;
    const toolCalls = content?.parts?.filter(
      (part) => part.functionCall && serverToolNames.includes(part.functionCall.name)
    );

    if (toolCalls?.length) {
      contents.push(content, {
        role: 'user',
        parts: toolCalls.map(({ functionCall: call }) => {
          let response;
          try {
            response = executeServerTool(call.name, call.args, toolState, context);
          } catch (err) {
            response = { ok: false, error: err.message };
          }
          return {
            functionResponse: {
              name: call.name,
              ...(call.id ? { id: call.id } : {}),
              response,
            },
          };
        }),
      });
      continue;
    }

    const action = result.candidates?.[0]?.content?.parts?.find((p) => p.functionCall?.name === 'counter_action')
      ?.functionCall.args;
    check(action, 'No recognizable shop command. Please try again.');
    if (action.action === 'bill' && toolState.uiCard?.type === 'stock_lookup') {
      toolState.uiCard = null;
    }
    return {
      ...action,
      ...( !action.view && toolState.autoView ? { view: toolState.autoView } : {} ),
      transcript: words || action.transcript,
      latencyMs: Date.now() - startedAt,
      ...(toolState.uiCard ? { uiCard: toolState.uiCard } : {}),
      ...(toolState.updatedShop ? { shop: toolState.updatedShop } : {}),
      ...(toolState.printReceipt ? { printReceipt: toolState.printReceipt } : {}),
      ...(toolState.billUpdated ? { billUpdated: toolState.billUpdated } : {}),
    };
  }
  throw Error('Please specify the product name, company or pack size.');
}
