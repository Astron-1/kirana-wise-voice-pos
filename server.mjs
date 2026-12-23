import http from 'node:http';
import { readFile, mkdir, unlink, writeFile, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { ledger, check } from './ledger.mjs';
import { interpret, liveSession, synthesizeSpeech } from './providers.mjs';
import { seedShop } from './seed.mjs';
import { restoreFromCloud, uploadToCloud } from './cloudBackup.mjs';
import {
  clearSessionCookieHeader,
  ensureAuthDefaults,
  getSessionFromRequest,
  hashPin,
  sessionCookieHeader,
  signSession,
  verifyPin,
} from './auth.mjs';

const directory = process.env.DATA_DIR || 'data';
await mkdir(directory, { recursive: true });
const dbFile = path.join(directory, 'shop.sqlite');
await restoreFromCloud(dbFile);
const shop = ledger(dbFile);
if (shop.state().products.length === 0) {
  seedShop(shop);
}
ensureAuthDefaults(shop);

let backupTimer = null;
let lastCloudSyncAt = 0;
let lastDailySyncDay = '';
const CLOUD_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000; // Every 6 hours during active cafe hours

function istHourNow() {
  return Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false })) % 24;
}

async function createCompressedBackup(prefix, forceCloud = false) {
  const backupDir = path.join(directory, 'backups');
  await mkdir(backupDir, { recursive: true });
  const tmpFile = path.join(backupDir, `tmp-${Date.now()}.sqlite`);
  shop.backupTo(tmpFile);
  const raw = await readFile(tmpFile);
  await unlink(tmpFile).catch(() => {});
  const gz = gzipSync(raw, { level: 9 });
  const outPath = path.join(backupDir, `${prefix}.sqlite.gz`);
  await writeFile(outPath, gz);
  let cloud = null;
  if (prefix === 'hourly-latest') {
    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const hour = istHourNow();
    const inActiveHours = hour >= 10; // 10:00 AM – 11:59 PM IST
    const needDaily = lastDailySyncDay !== todayStr;
    const due6h = inActiveHours && Date.now() - lastCloudSyncAt >= CLOUD_SYNC_INTERVAL_MS;
    if (forceCloud || due6h || (hour === 0 && needDaily)) {
      lastCloudSyncAt = Date.now();
      lastDailySyncDay = todayStr;
      cloud = await uploadToCloud(gz, `chore: sync momora backup (${new Date().toISOString()})`);
    }
  }
  return { outPath, cloud };
}

async function runScheduledBackups(forceCloud = false) {
  try {
    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const hourly = await createCompressedBackup('hourly-latest', forceCloud);
    await createCompressedBackup(`daily-${todayStr}`, false);
    // Prune daily backups older than 7 days to keep storage tiny
    const files = await readdir(path.join(directory, 'backups')).catch(() => []);
    const dailies = files.filter((f) => f.startsWith('daily-') && f.endsWith('.sqlite.gz')).sort();
    while (dailies.length > 7) {
      const oldest = dailies.shift();
      if (oldest) await unlink(path.join(directory, 'backups', oldest)).catch(() => {});
    }
    return hourly.cloud;
  } catch (err) {
    return { configured: false, synced: false, error: err.message };
  }
}

function scheduleBackup(important = false) {
  if (backupTimer) clearTimeout(backupTimer);
  backupTimer = setTimeout(() => {
    // Menu/price/offer/config updates sync to cloud after 30s; routine orders follow the 6h/night schedule.
    void createCompressedBackup('hourly-latest', important).catch(() => {});
  }, important ? 30000 : 15000);
}

// Check every 60 minutes (runs 6h daytime sync + 1 midnight daily sync, quiet 12 AM - 10 AM IST)
setInterval(() => {
  void runScheduledBackups(false);
}, 60 * 60 * 1000).unref();

const loginAttempts = new Map();

const root = path.resolve('dist');
const development = process.argv.includes('--dev');
let vite;

function maskSecret(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '••••';
  return s.slice(0, 4) + '••••' + s.slice(-4);
}

function resolveServerKeys() {
  const cfg = shop.getConfig();
  return {
    geminiKey: cfg.gemini_api_key || process.env.GEMINI_API_KEY || '',
    geminiModel: cfg.gemini_model || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    geminiLiveModel: cfg.gemini_live_model || process.env.GEMINI_LIVE_MODEL || 'gemini-3.8-live',
    sarvamKey: cfg.sarvam_api_key || process.env.SARVAM_API_KEY || '',
    groqKey: cfg.groq_api_key || process.env.GROQ_API_KEY || '',
    groqModel: cfg.groq_model || process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    colabUrl: cfg.colab_url || process.env.COLAB_OPENAI_URL || '',
    colabSttUrl: cfg.colab_stt_url || process.env.COLAB_STT_URL || '',
    colabModel: cfg.colab_model || process.env.COLAB_MODEL || 'qwen2.5:7b',
    activeProvider: cfg.active_provider || 'gemini',
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const json = (value, status = 200, extraHeaders = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...extraHeaders });
    res.end(JSON.stringify(value));
  };

  try {
    if (url.pathname.startsWith('/api/')) {
      const cfg = shop.getConfig();
      const session = getSessionFromRequest(req, cfg.session_secret);

      if (req.method === 'GET' && url.pathname === '/api/auth/status') {
        const s = shop.getShop();
        return json({
          authenticated: Boolean(session),
          shop: s ? { id: s.id, name: s.name, tagline: s.tagline, business_type: s.business_type } : { id: 'momora', name: 'Momora', tagline: '', business_type: 'cafe' },
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
        return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookieHeader() });
      }

      const readBody = async () => {
        check(
          (req.method === 'POST' || req.method === 'PUT') && req.headers['content-type']?.startsWith('application/json'),
          'Expected a JSON request.'
        );
        if (req.headers.origin) check(new URL(req.headers.origin).host === req.headers.host, 'Origin mismatch.');
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          check(size <= 5e6, 'Request too large.');
          chunks.push(chunk);
        }
        return JSON.parse(Buffer.concat(chunks).toString());
      };

      if (req.method === 'POST' && url.pathname === '/api/auth/login') {
        const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local');
        const rec = loginAttempts.get(ip) || { count: 0, lockedUntil: 0 };
        if (rec.lockedUntil > Date.now()) {
          const secs = Math.ceil((rec.lockedUntil - Date.now()) / 1000);
          return json({ error: `Too many wrong PIN attempts. Wait ${secs}s.` }, 429);
        }
        const body = await readBody();
        const ok = verifyPin(body.pin, cfg.shop_pin_hash);
        if (!ok) {
          rec.count += 1;
          if (rec.count >= 5) {
            rec.lockedUntil = Date.now() + 60 * 1000;
            rec.count = 0;
          }
          loginAttempts.set(ip, rec);
          return json({ error: 'Incorrect PIN. Please try again.' }, 401);
        }
        loginAttempts.delete(ip);
        const token = signSession(
          { role: 'owner', shopId: 'momora', exp: Date.now() + 1000 * 60 * 60 * 24 * 30 },
          cfg.session_secret
        );
        return json({ ok: true }, 200, { 'Set-Cookie': sessionCookieHeader(token) });
      }

      // All other /api/* routes require an active session
      if (!session) {
        return json({ error: 'Authentication required.', code: 'AUTH_REQUIRED' }, 401);
      }

      const keys = resolveServerKeys();

      if (req.method === 'GET' && url.pathname === '/api/shop') {
        return json({
          ...shop.state(),
          activeProvider: keys.activeProvider,
          geminiModel: keys.geminiModel,
          hasGeminiKey: Boolean(keys.geminiKey),
        });
      }
      if (req.method === 'GET' && url.pathname === '/api/sales') return json(shop.history(Number(url.searchParams.get('page') || 0)));
      if (req.method === 'GET' && url.pathname === '/api/reports') return json(shop.reports());
      if (req.method === 'GET' && url.pathname === '/api/offers') return json({ offers: shop.listOffers() });
      if (req.method === 'GET' && url.pathname === '/api/orders') return json({ orders: shop.listOrders() });
      if (req.method === 'GET' && url.pathname === '/api/customers') {
        return json({ customers: shop.listCustomers(url.searchParams.get('q') || '') });
      }
      if (req.method === 'GET' && url.pathname === '/api/admin/backup') {
        const tmpFile = path.join(directory, 'backups', `momora-download-${Date.now()}.sqlite`);
        shop.backupTo(tmpFile);
        const buf = await readFile(tmpFile);
        await unlink(tmpFile).catch(() => {});
        const gz = gzipSync(buf, { level: 9 });
        res.writeHead(200, {
          'content-type': 'application/gzip',
          'content-disposition': 'attachment; filename="momora-backup.sqlite.gz"',
        });
        return res.end(gz);
      }
      if (req.method === 'GET' && url.pathname === '/api/admin/config') {
        const s = shop.getShop();
        return json({
          shop: s ? { id: s.id, name: s.name, business_type: s.business_type, tagline: s.tagline } : null,
          shops: shop.listShops(),
          active_provider: keys.activeProvider,
          gemini_model: keys.geminiModel,
          gemini_live_model: keys.geminiLiveModel,
          has_gemini_key: Boolean(keys.geminiKey),
          gemini_key_preview: maskSecret(keys.geminiKey),
          has_sarvam_key: Boolean(keys.sarvamKey),
          sarvam_key_preview: maskSecret(keys.sarvamKey),
          has_groq_key: Boolean(keys.groqKey),
          groq_key_preview: maskSecret(keys.groqKey),
          groq_model: keys.groqModel,
          colab_url: keys.colabUrl,
          colab_stt_url: keys.colabSttUrl,
          colab_model: keys.colabModel,
        });
      }

      if (req.method === 'DELETE' && url.pathname.startsWith('/api/offers/')) {
        const id = url.pathname.slice('/api/offers/'.length);
        return json({ offers: shop.deleteOffer(id) });
      }
      if (req.method === 'DELETE' && url.pathname.startsWith('/api/customers/')) {
        const id = url.pathname.slice('/api/customers/'.length);
        const customers = shop.deleteCustomer(id);
        scheduleBackup();
        return json({ customers });
      }

      const body = await readBody();

      if (req.method === 'PUT' && url.pathname === '/api/admin/config') {
        const updates = {};
        if (body.active_provider !== undefined) updates.active_provider = String(body.active_provider || 'gemini');
        if (body.gemini_model !== undefined) updates.gemini_model = String(body.gemini_model || 'gemini-3.5-flash-lite');
        if (body.gemini_live_model !== undefined) updates.gemini_live_model = String(body.gemini_live_model || 'gemini-3.8-live');
        if (body.gemini_api_key !== undefined && String(body.gemini_api_key).trim() !== '') {
          updates.gemini_api_key = String(body.gemini_api_key).trim();
        }
        if (body.clear_gemini_key) updates.gemini_api_key = '';
        if (body.sarvam_api_key !== undefined && String(body.sarvam_api_key).trim() !== '') {
          updates.sarvam_api_key = String(body.sarvam_api_key).trim();
        }
        if (body.clear_sarvam_key) updates.sarvam_api_key = '';
        if (body.groq_api_key !== undefined && String(body.groq_api_key).trim() !== '') {
          updates.groq_api_key = String(body.groq_api_key).trim();
        }
        if (body.clear_groq_key) updates.groq_api_key = '';
        if (body.groq_model !== undefined) updates.groq_model = String(body.groq_model || 'llama-3.3-70b-versatile');
        if (body.colab_url !== undefined) updates.colab_url = String(body.colab_url || '').trim().replace(/\/+$/, '');
        if (body.colab_stt_url !== undefined) updates.colab_stt_url = String(body.colab_stt_url || '').trim().replace(/\/+$/, '');
        if (body.colab_model !== undefined) updates.colab_model = String(body.colab_model || 'qwen2.5:7b').trim();
        if (body.new_pin) {
          updates.shop_pin_hash = hashPin(body.new_pin);
        }
        shop.setConfig(updates);
        if (body.shop_name !== undefined || body.shop_tagline !== undefined || body.business_type !== undefined) {
          shop.updateShop('momora', {
            name: body.shop_name,
            tagline: body.shop_tagline,
            business_type: body.business_type,
          });
        }
        scheduleBackup(true);
        return json({ ok: true, shop: shop.getShop() });
      }

      if (url.pathname === '/api/live-session') return json(await liveSession(keys));
      if (url.pathname === '/api/tts') return json(await synthesizeSpeech(body.text, keys));
      if (url.pathname === '/api/products') {
        shop.product(body);
        scheduleBackup(true);
        return json(shop.state());
      }
      if (url.pathname === '/api/products/alias') {
        const out = shop.addAlias(body.id, body.alias);
        scheduleBackup(true);
        return json(out);
      }
      if (url.pathname.startsWith('/api/products/') && url.pathname.endsWith('/availability')) {
        const id = url.pathname.slice('/api/products/'.length, -'/availability'.length);
        const out = shop.setProductAvailability(id, Boolean(body.available));
        scheduleBackup(true);
        return json(out);
      }
      if (url.pathname.startsWith('/api/products/')) {
        const id = url.pathname.slice('/api/products/'.length);
        shop.updateProduct(id, body);
        scheduleBackup(true);
        return json(shop.state());
      }
      if (url.pathname === '/api/offers') {
        const out = { offers: shop.saveOffer(body) };
        scheduleBackup(true);
        return json(out);
      }
      if (url.pathname === '/api/customers') {
        const out = { customer: shop.saveCustomer(body) };
        scheduleBackup();
        return json(out);
      }
      if (url.pathname.startsWith('/api/customers/')) {
        const id = url.pathname.slice('/api/customers/'.length);
        const out = { customer: shop.saveCustomer({ ...body, id }) };
        scheduleBackup();
        return json(out);
      }
      if (url.pathname === '/api/admin/backup') {
        const cloud = await runScheduledBackups(true);
        return json({ ok: true, path: 'data/backups/hourly-latest.sqlite.gz', cloud, at: new Date().toISOString() });
      }
      if (url.pathname === '/api/admin/reset') {
        const mode = body.mode === 'reseed_menu' ? 'reseed_menu' : body.mode === 'clear_all' ? 'clear_all' : 'clear_activity';
        if (mode === 'reseed_menu') {
          shop.resetData('clear_all');
          seedShop(shop, { includeDemoHistory: false });
        } else {
          shop.resetData(mode);
        }
        await runScheduledBackups(true);
        return json({ ok: true, state: shop.state() });
      }
      if (url.pathname === '/api/orders') {
        const out = { orders: shop.createOrder(body) };
        scheduleBackup();
        return json(out);
      }
      if (url.pathname.endsWith('/settle') && url.pathname.startsWith('/api/orders/')) {
        const id = url.pathname.slice('/api/orders/'.length, -'/settle'.length);
        const out = shop.settleOrder(id, body.payment_mode);
        scheduleBackup();
        return json(out);
      }
      if (url.pathname.startsWith('/api/orders/')) {
        const id = url.pathname.slice('/api/orders/'.length);
        const out = { orders: shop.updateOrder(id, body) };
        scheduleBackup();
        return json(out);
      }
      if (url.pathname === '/api/receipts') {
        const out = shop.receive(body);
        scheduleBackup();
        return json(out);
      }
      if (url.pathname === '/api/sales') {
        const out = shop.sale(body);
        scheduleBackup();
        return json(out);
      }
      if (url.pathname === '/api/command') {
        let { products, today, orders, offers } = shop.state();
        const reports = shop.reports();
        const recentSales = shop.history(0).sales.slice(0, 5);
        const effectiveInput = {
          ...body,
          provider: body.provider || keys.activeProvider || 'gemini',
          geminiModel: body.geminiModel || keys.geminiModel,
        };
        return json(
          await interpret(effectiveInput, products, today, {
            keys,
            reports,
            recentSales,
            orders,
            offers,
            onCreateOrder: (o) => {
              shop.createOrder(o);
              return shop.state();
            },
            onUpdateOrder: (id, patch) => {
              shop.updateOrder(id, patch);
              return shop.state();
            },
            onSettleOrder: (id, mode) => shop.settleOrder(id, mode),
            onToggleAvailability: (id, avail) => shop.setProductAvailability(id, avail),
            onFindCustomers: (q) => shop.listCustomers(q),
            onSaveCustomer: (c) => shop.saveCustomer(c),
            onDeleteCustomer: (id) => shop.deleteCustomer(id),
            onAddProduct: (p) => {
              shop.product(p);
              return shop.state();
            },
            onReceiveStock: (r) => shop.receive(r),
            onUpdateProduct: (u) => {
              const existing = shop.state().products.find((p) => p.id === u.id);
              check(existing, 'Product not found.');
              shop.updateProduct(u.id, {
                name: u.name ?? existing.name,
                brand: u.brand ?? existing.brand,
                unit: u.unit ?? existing.unit,
                price: u.price ?? existing.price / 100,
                stock: u.stock ?? existing.stock / (existing.unit === 'kg' ? 1000 : 1),
              });
              return shop.state();
            },
            onSaveNickname: (id, alias) => shop.addAlias(id, alias),
          })
        );
      }
      return json({ error: 'Unknown route' }, 404);
    }

    if (vite) return vite.middlewares(req, res);
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    check(file.startsWith(root + path.sep), 'Invalid path.');
    const data = await readFile(file);
    res.writeHead(200, {
      'content-type':
        ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' })[path.extname(file)] ||
        'application/octet-stream',
    });
    res.end(data);
  } catch (e) {
    json({ error: e.code === 'ENOENT' ? 'File unavailable. Run npm run build.' : e.message }, e.code === 'ENOENT' ? 404 : 400);
  }
});

if (development) {
  const { createServer } = await import('vite');
  vite = await createServer({ server: { middlewareMode: true, hmr: { server } } });
}
const host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
server.listen(Number(process.env.PORT || (development ? 5173 : 3000)), host, () => {
  console.log('Momora Counter: http://' + host + ':' + server.address().port);
});
