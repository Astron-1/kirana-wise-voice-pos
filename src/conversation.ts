import { api } from './lib/api';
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
  reportsInRupees,
} from '../catalog.mjs';
import type { GenerativeCard, Line, LowStockItem, OfferRecord, OrderRecord, ReportsData, SaleRecord } from './types';
import type { TabKey } from './components/Header';

type CatalogItem = { id: string; name: string; unit: string; price: number; stock: number; brand: string };

type NewProductPayload = {
  brand?: string;
  name: string;
  unit: 'kg' | 'packet' | 'piece';
  price: number;
  stock: number;
};

type UpdateProductPayload = {
  id: string;
  name?: string;
  brand?: string;
  unit?: 'kg' | 'packet' | 'piece';
  price?: number;
  stock?: number;
};

type Conversation = {
  catalog: () => CatalogItem[];
  soundEnabled: () => boolean;
  lines: Line[];
  previousTurn: string;
  checkout: (action: string) => Promise<string>;
  getSalesSummary: () => Promise<ReportsData>;
  getRecentBills: (limit?: number) => Promise<SaleRecord[]>;
  getLowStock: () => Promise<LowStockItem[]>;
  addProductDirect: (product: NewProductPayload) => Promise<string>;
  receiveStockDirect: (id: string, quantity: number) => Promise<string>;
  updateProductDirect: (payload: UpdateProductPayload) => Promise<string>;
  saveNicknameDirect: (id: string, alias: string) => Promise<string>;
  onPrintReceipt?: (id?: string) => void;
  getOrders?: () => OrderRecord[];
  getOffers?: () => OfferRecord[];
  createOrderDirect?: (args: { label?: string; lines: { id: string; quantity: number }[] }) => Promise<string>;
  addToOrderDirect?: (tokenNo: number, lines: { id: string; quantity: number }[]) => Promise<string>;
  markOrderItemServedDirect?: (tokenNo: number, productId: string | undefined, served: boolean, all?: boolean) => Promise<string>;
  markOrderReadyDirect?: (args: { token_no?: number; token_nos?: number[]; all?: boolean }) => Promise<string>;
  updateOrderItemDirect?: (args: { token_no: number; product_id?: string; quantity?: number; label?: string }) => Promise<string>;
  settleOrderDirect?: (tokenNo: number, paymentMode: 'cash' | 'upi') => Promise<string>;
  cancelOrderDirect?: (tokenNo: number) => Promise<string>;
  toggleAvailabilityDirect?: (id: string, available: boolean) => Promise<string>;
  findCustomerDirect?: (query: string) => Promise<unknown[]>;
  saveCustomerDirect?: (args: { id?: string; query?: string; name?: string; phone?: string; notes?: string }) => Promise<unknown>;
  deleteCustomerDirect?: (args: { id?: string; query?: string }) => Promise<string>;
  attachCustomerToOrderDirect?: (args: { token_no: number; query?: string; customer_id?: string }) => Promise<string>;
  onApplyDiscount?: (args: {
    target: 'item' | 'bill';
    productId?: string;
    discountType: 'percent' | 'flat_rupees' | 'custom_rate';
    value: number;
  }) => { ok: boolean; message: string };
  onNavigate?: (tab: TabKey) => void;
  onGenerativeCard?: (card: GenerativeCard) => void;
  onToolActivity?: (label: string, status: 'running' | 'done' | 'error') => void;
  remember: (turn: string) => void;
  caption: (text: string) => void;
  message: (text: string) => void;
  revise: (lines: Line[]) => void;
  ready: () => void;
  ended: (message: string) => void;
};

const endSessionTool = {
  name: 'end_session',
  description: 'End the active voice call / live session when the user says goodbye, "end the call", "call band karo", "stop live", or "close assistant".',
  parameters: { type: 'OBJECT', properties: {} },
};

const navigateViewTool = {
  name: 'navigate_view',
  description: 'Switch the visible screen between Counter (Home), Orders (Order Book cards), Inventory (Menu), Offers, Sales, Customers, and Reports.',
  parameters: {
    type: 'OBJECT',
    properties: {
      view: { type: 'STRING', enum: ['Counter', 'Orders', 'Inventory', 'Offers', 'Sales', 'Customers', 'Reports'] },
    },
    required: ['view'],
  },
};

// One socket carries microphone audio, captions and validated draft edits.
export async function conversation(options: Conversation) {
  if (!navigator.mediaDevices?.getUserMedia) throw Error('Use HTTPS or localhost for microphone access.');
  const session = await api<{ token: string; model: string }>('live-session', {});
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    },
  });
  let ctx: AudioContext | undefined;
  let socket: WebSocket | undefined;
  const compactMenu = options
    .catalog()
    .map((p) => `${p.id}|${p.name}|₹${p.price / 100}/${p.unit}`)
    .join('\n');
  const compactOrders = (options.getOrders?.() || [])
    .map((o) => `#${o.token_no}(${o.label || 'Order'},${o.status})`)
    .join(', ');
  const compactOffers = (options.getOffers?.() || [])
    .filter((o) => o.active)
    .map((o) => `${o.title}|₹${o.price ? o.price / 100 : 0}|${o.description}`)
    .join('\n');
  let timer: ReturnType<typeof setTimeout>;
  let closed = false;
  let finishing = false;
  let paused = false;
  let executingTool = false;
  let lastVoiceAt = Date.now();
  let lastOrderSig = '';
  let lastOrderAt = 0;
  let lastOrderToken: number | undefined;
  const completedCalls = new Map<string, unknown>();
  let toolQueue = Promise.resolve();
  let turn = '';
  let reply = '';
  const playing = new Set<AudioBufferSourceNode>();
  let nextStart = 0;

  function silence() {
    for (const source of playing) source.stop();
    playing.clear();
    nextStart = 0;
  }

  function play(data: string, rate: number) {
    if (!ctx || finishing || !options.soundEnabled()) return;
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const pcm = new DataView(bytes.buffer);
    const buffer = ctx.createBuffer(1, Math.floor(bytes.length / 2), rate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < channel.length; i++) channel[i] = pcm.getInt16(i * 2, true) / 32768;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => playing.delete(source);
    playing.add(source);
    nextStart = Math.max(ctx.currentTime, nextStart);
    source.start(nextStart);
    nextStart += buffer.duration;
  }

  function releaseMic() {
    silence();
    stream.getTracks().forEach((track) => track.stop());
    if (ctx && ctx.state !== 'closed') void ctx.close();
    ctx = undefined;
  }

  function close(message: string) {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    releaseMic();
    socket?.close();
    options.ended(message);
  }

  function send(data: unknown) {
    socket!.send(JSON.stringify(data));
  }

  try {
    ctx = new AudioContext({ sampleRate: 16000 });
    await ctx.resume();
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(2048, 1, 1);
    const endpoint =
      'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
    socket = new WebSocket(endpoint + '?access_token=' + encodeURIComponent(session.token));
    socket.binaryType = 'arraybuffer';
    timer = setTimeout(() => close('Connection timed out. Check your network and Live model access.'), 15000);

    socket.onopen = () =>
      send({
        setup: {
          model: 'models/' + session.model,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: {
            parts: [
              {
                text:
                  matchingGuide +
                  ' ' +
                  checkoutGuide +
                  ' Always speak in natural Indian Hinglish/Hindi by default (unless the user speaks only English), in a consistent warm female cafe assistant tone. Be ultra-concise (<=5 words for confirmations/navigation). SHOW, DON\'T READ ALOUD: when opening Menu (Inventory), Order Book (Orders), Offers, or Customers, just say 2-4 words (e.g. "Menu khol diya.", "Offers open.")—do NOT read out items, prices, or orders unless specifically asked. When asked to go to Offers or list offers, call navigate_view("Offers") immediately. When creating an order, call create_order once and remember its token_no; when the user says "also add X" afterwards, call add_to_order(token_no, lines=[ONLY X])—NEVER repeat prior items or call create_order again. For quantity corrections like "do nahi ek kar do" or "ek nahi do kar do", call update_order_item(token_no, product_id, quantity) with the corrected final quantity. If a tool returns needsConfirmation=true, ask the user briefly if they want a 2nd order or to increase quantity. When an item is ambiguous (e.g. "2 plate momos"), ask briefly in <=10 words with 2-4 options, never mention stock counts. When mentioning a customer mobile number, saying the last 2 or 4 digits is enough. Use find_customer, save_customer, and attach_customer_to_order for customer management. Use mark_order_ready(all=true) to mark all orders done in one call; never claim orders are done unless the tool returns ok=true. Use mark_order_item_served(all=true) for all items in an order. Use the MENU and OFFERS below directly without calling find_products/list_offers for listed items.\nMENU (id|name|price):\n' +
                  compactMenu +
                  '\nOFFERS:\n' +
                  (compactOffers || 'none') +
                  '\nACTIVE ORDERS: ' +
                  (compactOrders || 'none') +
                  '\nCURRENT DRAFT: ' +
                  JSON.stringify({ lines: options.lines, previousTurn: options.previousTurn }),
              },
            ],
          },
          tools: [
            {
              functionDeclarations: [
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
                navigateViewTool,
                endSessionTool,
                {
                  name: 'checkout',
                  description: 'Handle a checkout request for the current draft.',
                  parameters: {
                    type: 'OBJECT',
                    properties: { action: { type: 'STRING', enum: ['save', 'finish', 'new_bill', 'discard', 'keep'] } },
                    required: ['action'],
                  },
                },
                {
                  name: 'update_bill',
                  description: 'Replace the draft with the complete resolved order.',
                  parameters: {
                    type: 'OBJECT',
                    properties: {
                      lines: {
                        type: 'ARRAY',
                        items: {
                          type: 'OBJECT',
                          properties: { id: { type: 'STRING' }, quantity: { type: 'NUMBER' } },
                          required: ['id', 'quantity'],
                        },
                      },
                    },
                    required: ['lines'],
                  },
                },
              ],
            },
          ],
        },
      });

    socket.onmessage = (event) => {
      if (closed) return;
      try {
        const msg = JSON.parse(typeof event.data === 'string' ? event.data : new TextDecoder().decode(event.data));
        if (msg.setupComplete && !finishing) {
          clearTimeout(timer);
          processor.onaudioprocess = (e) => {
            if (finishing || paused || executingTool || socket?.readyState !== WebSocket.OPEN) return;
            if (socket.bufferedAmount > 128000) return close('Connection fell behind. Review the draft and resume.');
            const samples = e.inputBuffer.getChannelData(0);
            // Send 1.8s of trailing silence after speech so Gemini Live's server VAD detects end-of-turn immediately.
            let sumSq = 0;
            for (let i = 0; i < samples.length; i++) sumSq += samples[i] * samples[i];
            const rms = Math.sqrt(sumSq / samples.length);
            const now = Date.now();
            if (rms > 0.008) lastVoiceAt = now;
            if (now - lastVoiceAt > 1800) return;

            const pcm = new DataView(new ArrayBuffer(samples.length * 2));
            samples.forEach((v, i) => pcm.setInt16(i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
            send({
              realtimeInput: {
                audio: { mimeType: 'audio/pcm;rate=16000', data: btoa(String.fromCharCode(...new Uint8Array(pcm.buffer))) },
              },
            });
          };
          source.connect(processor);
          processor.connect(ctx!.destination);
          options.ready();
        }
        const content = msg.serverContent;
        if (content?.interrupted) silence();
        else
          for (const part of content?.modelTurn?.parts || []) {
            const audio = part.inlineData;
            if (audio?.mimeType?.startsWith('audio/pcm') && audio.data)
              play(audio.data, Number(/rate=(\d+)/.exec(audio.mimeType)?.[1] || 24000));
          }
        if (content?.inputTranscription?.text) {
          turn += content.inputTranscription.text;
          options.caption(turn);
        }
        if (content?.outputTranscription?.text) {
          reply += content.outputTranscription.text;
          options.message(reply);
          options.remember(turn + ' / ' + reply);
        }
        if (msg.toolCall) {
          executingTool = true;
          toolQueue = toolQueue
            .then(async () => {
              if (closed) return;
              const functionResponses = [];
              for (const call of msg.toolCall.functionCalls) {
                let response = call.id && completedCalls.get(call.id);
                if (!response) {
                  options.onToolActivity?.(call.name.replace(/_/g, ' '), 'running');
                  try {
                    if (call.name === 'find_products') {
                      response = findProducts(options.catalog(), call.args.query);
                    } else if (call.name === 'navigate_view') {
                      options.onNavigate?.(call.args.view as TabKey);
                      response = { ok: true, view: call.args.view };
                    } else if (call.name === 'checkout') {
                      response = { result: await options.checkout(call.args.action) };
                    } else if (call.name === 'update_bill') {
                      options.revise(call.args.lines);
                      options.onNavigate?.('Counter');
                      response = { accepted: true, lines: call.args.lines };
                    } else if (call.name === 'get_sales_summary') {
                      const summary = await options.getSalesSummary();
                      const focus = call.args?.focus === 'top_products' ? 'top_products' : 'summary';
                      options.onGenerativeCard?.({ type: 'sales_summary', data: summary, focus });
                      options.onNavigate?.('Reports');
                      response = reportsInRupees(summary);
                    } else if (call.name === 'get_recent_bills') {
                      const bills = await options.getRecentBills(call.args?.limit);
                      options.onGenerativeCard?.({ type: 'recent_bills', data: bills });
                      options.onNavigate?.('Sales');
                      response = { bills: bills.map((b) => ({ id: b.id, day: b.day, rupees: b.total / 100, itemsCount: b.lines.length })) };
                    } else if (call.name === 'get_low_stock') {
                      const low = await options.getLowStock();
                      options.onGenerativeCard?.({ type: 'low_stock', data: low });
                      options.onNavigate?.('Inventory');
                      response = { lowStock: low };
                    } else if (call.name === 'add_product') {
                      const msgText = await options.addProductDirect(call.args);
                      options.onGenerativeCard?.({ type: 'inventory_updated', data: { operation: 'Added product', item: call.args } });
                      options.onNavigate?.('Inventory');
                      response = { result: msgText };
                    } else if (call.name === 'receive_stock') {
                      const msgText = await options.receiveStockDirect(call.args.id, call.args.quantity);
                      const prod = options.catalog().find((p) => p.id === call.args.id);
                      options.onGenerativeCard?.({ type: 'inventory_updated', data: { operation: 'Stock received', item: prod, quantity: call.args.quantity } });
                      options.onNavigate?.('Inventory');
                      response = { result: msgText };
                    } else if (call.name === 'update_product') {
                      const msgText = await options.updateProductDirect(call.args);
                      const prod = options.catalog().find((p) => p.id === call.args.id);
                      options.onGenerativeCard?.({ type: 'inventory_updated', data: { operation: 'Product updated', item: { ...prod, ...call.args } } });
                      options.onNavigate?.('Inventory');
                      response = { result: msgText };
                    } else if (call.name === 'save_nickname') {
                      const msgText = await options.saveNicknameDirect(call.args.id, call.args.alias);
                      const prod = options.catalog().find((p) => p.id === call.args.id);
                      options.onGenerativeCard?.({ type: 'inventory_updated', data: { operation: `Saved nickname “${call.args.alias}”`, item: prod } });
                      response = { result: msgText };
                    } else if (call.name === 'print_receipt') {
                      options.onPrintReceipt?.(call.args?.id);
                      response = { ok: true, message: 'Opened receipt and triggered print dialog.' };
                    } else if (call.name === 'list_running_orders') {
                      options.onNavigate?.('Orders');
                      const orders = options.getOrders?.() || [];
                      response = {
                        orders: orders.map((o) => ({
                          token_no: o.token_no,
                          label: o.label,
                          status: o.status,
                          items: (o.lines || []).map((l) => {
                            const p = options.catalog().find((prod) => prod.id === l.id);
                            return { id: l.id, name: p?.name || l.id, quantity: l.quantity, served: Boolean(l.served) };
                          }),
                        })),
                      };
                    } else if (call.name === 'create_order') {
                      const sig = 'create:' + JSON.stringify(call.args?.lines || []);
                      if (sig === lastOrderSig && Date.now() - lastOrderAt < 8000) {
                        lastOrderSig = '';
                        response = {
                          ok: false,
                          needsConfirmation: true,
                          existingToken: lastOrderToken,
                          instruction: 'Ask the user in Hinglish: "Ye order abhi banaya hai — ek aur naya order banana hai ya quantity badhani hai?" Only create/update after they confirm.',
                        };
                      } else {
                        lastOrderSig = sig;
                        lastOrderAt = Date.now();
                        const msgText = await options.createOrderDirect?.(call.args);
                        const match = /#(\d+)/.exec(msgText || '');
                        lastOrderToken = match ? Number(match[1]) : undefined;
                        options.onNavigate?.('Orders');
                        response = { ok: true, result: msgText };
                      }
                    } else if (call.name === 'add_to_order') {
                      const sig = 'add:' + call.args?.token_no + ':' + JSON.stringify(call.args?.lines || []);
                      if (sig === lastOrderSig && Date.now() - lastOrderAt < 8000) {
                        lastOrderSig = '';
                        response = {
                          ok: false,
                          needsConfirmation: true,
                          existingToken: call.args?.token_no,
                          instruction: 'Ask the user in Hinglish if they want to add this item again or keep it as is.',
                        };
                      } else {
                        lastOrderSig = sig;
                        lastOrderAt = Date.now();
                        const msgText = await options.addToOrderDirect?.(call.args.token_no, call.args.lines);
                        options.onNavigate?.('Orders');
                        response = { ok: true, result: msgText };
                      }
                    } else if (call.name === 'mark_order_item_served') {
                      const msgText = await options.markOrderItemServedDirect?.(
                        call.args.token_no,
                        call.args.product_id,
                        call.args.served === undefined ? true : Boolean(call.args.served),
                        Boolean(call.args.all)
                      );
                      options.onNavigate?.('Orders');
                      response = { ok: true, result: msgText };
                    } else if (call.name === 'mark_order_ready') {
                      const msgText = await options.markOrderReadyDirect?.(call.args || {});
                      options.onNavigate?.('Orders');
                      response = { ok: true, result: msgText };
                    } else if (call.name === 'update_order_item') {
                      const msgText = await options.updateOrderItemDirect?.(call.args);
                      options.onNavigate?.('Orders');
                      response = { ok: true, result: msgText };
                    } else if (call.name === 'settle_order') {
                      const msgText = await options.settleOrderDirect?.(call.args.token_no, call.args.payment_mode || 'cash');
                      response = { ok: true, result: msgText };
                    } else if (call.name === 'cancel_order') {
                      const msgText = await options.cancelOrderDirect?.(call.args.token_no);
                      options.onNavigate?.('Orders');
                      response = { ok: true, result: msgText };
                    } else if (call.name === 'toggle_item_availability') {
                      const msgText = await options.toggleAvailabilityDirect?.(call.args.id, Boolean(call.args.available));
                      response = { ok: true, result: msgText };
                    } else if (call.name === 'list_offers') {
                      options.onNavigate?.('Offers');
                      const offers = (options.getOffers?.() || []).filter((o) => o.active);
                      response = {
                        offers: offers.map((o) => ({
                          id: o.id,
                          title: o.title,
                          type: o.offer_type,
                          description: o.description,
                          priceRupees: o.price ? o.price / 100 : 0,
                        })),
                      };
                    } else if (call.name === 'find_customer') {
                      const matches = await options.findCustomerDirect?.(call.args?.query || '');
                      response = { customers: matches || [] };
                    } else if (call.name === 'save_customer') {
                      const saved = await options.saveCustomerDirect?.(call.args || {});
                      response = { ok: true, customer: saved };
                    } else if (call.name === 'delete_customer') {
                      const msgText = await options.deleteCustomerDirect?.(call.args || {});
                      response = { ok: true, result: msgText };
                    } else if (call.name === 'attach_customer_to_order') {
                      const msgText = await options.attachCustomerToOrderDirect?.(call.args);
                      options.onNavigate?.('Orders');
                      response = { ok: true, result: msgText };
                    } else if (call.name === 'end_session') {
                      response = { ok: true, message: 'Ending live session.' };
                      setTimeout(() => {
                        if (!closed && !finishing) {
                          finishing = true;
                          releaseMic();
                          close('Voice session ended.');
                        }
                      }, 400);
                    } else if (call.name === 'apply_discount') {
                      response = options.onApplyDiscount?.(call.args) || { ok: false, error: 'Discount unavailable.' };
                    } else {
                      throw Error('Unknown action.');
                    }
                    options.onToolActivity?.(call.name.replace(/_/g, ' '), 'done');
                  } catch (error) {
                    response = { accepted: false, error: (error as Error).message };
                    options.message((error as Error).message);
                    options.onToolActivity?.(call.name.replace(/_/g, ' '), 'error');
                  }
                  if (call.id) completedCalls.set(call.id, response);
                }
                functionResponses.push({ id: call.id, name: call.name, response });
              }
              if (!closed) send({ toolResponse: { functionResponses } });
            })
            .catch(() => close('Connection ended. Check the bill before continuing.'))
            .finally(() => {
              executingTool = false;
            });
        }
        if (content?.turnComplete) {
          turn = '';
          reply = '';
          if (finishing) void toolQueue.then(() => close('Conversation ended.'));
        }
        if (msg.error) close(msg.error.message || 'Live session failed.');
      } catch {
        close('Could not process the live response. Review the current draft.');
      }
    };
    socket.onclose = (e) => close('Live connection ended. Review the bill.' + (e.reason ? ' ' + e.reason : ''));
    socket.onerror = () => close('Gemini Live connection failed. Check model access or use a single voice command.');
  } catch (error) {
    close((error as Error).message);
    throw error;
  }

  return {
    silence,
    pause: () => {
      paused = true;
      silence();
    },
    resume: () => {
      paused = false;
      lastVoiceAt = Date.now();
    },
    stopForEdit: () => close('Conversation ended for bill editing.'),
    end() {
      if (closed || finishing) return;
      finishing = true;
      releaseMic();
      if (socket?.readyState !== WebSocket.OPEN) return close('Conversation ended.');
      send({ realtimeInput: { audioStreamEnd: true } });
      clearTimeout(timer);
      timer = setTimeout(() => close('Conversation ended. Check that the final items reached the bill.'), 5000);
    },
  };
}
