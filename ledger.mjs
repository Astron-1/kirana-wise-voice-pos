import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { aliasesFor } from './catalog.mjs';

export const SUPPORTED_UNITS = ['kg', 'packet', 'piece', 'plate', 'half', 'full', 'cup', 'bottle', 'bowl', 'combo'];

export function check(ok, message) {
  if (!ok) throw new Error(message);
}

export function scaled(value, scale) {
  const raw = Number(value) * scale;
  const n = Math.round(raw);
  check(Number.isSafeInteger(n) && n >= 0 && n <= 1e9 && Math.abs(n - raw) < 1e-5, 'Invalid amount or precision.');
  return n;
}

function ensureColumn(db, table, column, definition) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function ledger(file, defaultShopId = 'momora') {
  const db = new DatabaseSync(file);

  db.exec(`
    CREATE TABLE IF NOT EXISTS shops(
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE,
      name TEXT NOT NULL,
      business_type TEXT NOT NULL DEFAULT 'cafe',
      tagline TEXT NOT NULL DEFAULT '',
      config_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS products(
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL DEFAULT 'momora',
      name TEXT COLLATE NOCASE UNIQUE,
      unit TEXT,
      price INTEGER,
      stock INTEGER,
      photo TEXT,
      brand TEXT NOT NULL DEFAULT '',
      custom_aliases TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      available INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS sales(
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL DEFAULT 'momora',
      payload TEXT,
      total INTEGER,
      day TEXT,
      discount INTEGER NOT NULL DEFAULT 0,
      customer_id TEXT NOT NULL DEFAULT '',
      payment_mode TEXT NOT NULL DEFAULT '',
      order_token INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS offers(
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL DEFAULT 'momora',
      title TEXT NOT NULL,
      offer_type TEXT NOT NULL DEFAULT 'combo',
      description TEXT NOT NULL DEFAULT '',
      price INTEGER NOT NULL DEFAULT 0,
      discount_paise INTEGER NOT NULL DEFAULT 0,
      discount_percent INTEGER NOT NULL DEFAULT 0,
      min_order_paise INTEGER NOT NULL DEFAULT 0,
      items_json TEXT NOT NULL DEFAULT '[]',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS orders(
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL DEFAULT 'momora',
      token_no INTEGER NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'preparing',
      lines_json TEXT NOT NULL DEFAULT '[]',
      discount INTEGER NOT NULL DEFAULT 0,
      customer_id TEXT NOT NULL DEFAULT '',
      payment_mode TEXT NOT NULL DEFAULT '',
      day TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS customers(
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL DEFAULT 'momora',
      name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      points INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS app_config(
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );
  `);

  // Safe migrations for existing v1 databases
  ensureColumn(db, 'products', 'brand', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'products', 'custom_aliases', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'products', 'shop_id', "TEXT NOT NULL DEFAULT 'momora'");
  ensureColumn(db, 'products', 'category', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'products', 'available', 'INTEGER NOT NULL DEFAULT 1');

  ensureColumn(db, 'sales', 'discount', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'sales', 'shop_id', "TEXT NOT NULL DEFAULT 'momora'");
  ensureColumn(db, 'sales', 'customer_id', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'sales', 'payment_mode', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'sales', 'order_token', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'customers', 'tag_id', "TEXT NOT NULL DEFAULT ''");

  // Seed default shop row if missing
  db.prepare(
    `INSERT OR IGNORE INTO shops(id, slug, name, business_type, tagline, config_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(defaultShopId, defaultShopId, 'Momora', 'cafe', 'Pure Veg Café · Law Gate', '{}', new Date().toISOString());

  const dayOffset = (days) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  };
  const today = () => dayOffset(0);

  function getShop(shopId = defaultShopId) {
    return db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId) || db.prepare('SELECT * FROM shops LIMIT 1').get();
  }

  function listShops() {
    return db.prepare('SELECT id, slug, name, business_type, tagline, created_at FROM shops ORDER BY created_at ASC').all();
  }

  function updateShop(shopId, { name, business_type, tagline }) {
    const existing = getShop(shopId);
    check(existing, 'Shop not found.');
    const cleanName = String(name ?? existing.name).trim().slice(0, 80);
    check(cleanName, 'Enter a shop name.');
    const cleanType = String(business_type ?? existing.business_type).trim().slice(0, 40) || 'cafe';
    const cleanTagline = String(tagline ?? existing.tagline).trim().slice(0, 120);
    db.prepare('UPDATE shops SET name=?, business_type=?, tagline=? WHERE id=?').run(cleanName, cleanType, cleanTagline, existing.id);
    return getShop(existing.id);
  }

  function product(p, shopId = defaultShopId) {
    check(typeof p.name === 'string' && p.name.trim() && p.name.length <= 100, 'Enter a product name.');
    check(SUPPORTED_UNITS.includes(p.unit), 'Choose a supported unit.');
    const price = scaled(p.price, 100);
    const stock = scaled(p.stock, p.unit === 'kg' ? 1000 : 1);
    check(price > 0, 'Enter a positive price.');
    check(!p.photo || /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(p.photo), 'Use a JPG, PNG or WebP photo.');
    const brand = (p.brand ?? '').trim();
    check(brand.length <= 80, 'Company name is too long.');
    const name =
      brand && !(p.name.trim() + ' ').toLowerCase().startsWith(brand.toLowerCase() + ' ')
        ? brand + ' ' + p.name.trim()
        : p.name.trim();
    const customAliases = String(p.custom_aliases ?? '').trim().slice(0, 200);
    const category = String(p.category ?? '').trim().slice(0, 60);
    const availableFlag = p.available === undefined ? 1 : p.available ? 1 : 0;
    db.prepare(
      'INSERT INTO products(id,shop_id,name,unit,price,stock,photo,brand,custom_aliases,category,available) VALUES (?,?,?,?,?,?,?,?,?,?,?)'
    ).run(randomUUID(), shopId, name, p.unit, price, stock, p.photo || '', brand, customAliases, category, availableFlag);
  }

  function updateProduct(id, p) {
    const existing = db.prepare('SELECT * FROM products WHERE id=?').get(id);
    check(existing, 'Product not found.');
    check(typeof p.name === 'string' && p.name.trim() && p.name.length <= 100, 'Enter a product name.');
    check(SUPPORTED_UNITS.includes(p.unit), 'Choose a supported unit.');
    const price = scaled(p.price, 100);
    const stock = scaled(p.stock, p.unit === 'kg' ? 1000 : 1);
    check(price > 0, 'Enter a positive price.');
    check(!p.photo || /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(p.photo), 'Use a JPG, PNG or WebP photo.');
    const brand = (p.brand ?? '').trim();
    check(brand.length <= 80, 'Company name is too long.');
    const name =
      brand && !(p.name.trim() + ' ').toLowerCase().startsWith(brand.toLowerCase() + ' ')
        ? brand + ' ' + p.name.trim()
        : p.name.trim();
    const customAliases = p.custom_aliases !== undefined ? String(p.custom_aliases).trim().slice(0, 200) : existing.custom_aliases ?? '';
    const category = p.category !== undefined ? String(p.category).trim().slice(0, 60) : existing.category ?? '';
    const availableFlag = p.available === undefined ? (existing.available ?? 1) : p.available ? 1 : 0;
    db.prepare(
      'UPDATE products SET name=?, unit=?, price=?, stock=?, photo=?, brand=?, custom_aliases=?, category=?, available=? WHERE id=?'
    ).run(name, p.unit, price, stock, p.photo ?? existing.photo ?? '', brand, customAliases, category, availableFlag, id);
  }

  function setProductAvailability(id, isAvailable) {
    const existing = db.prepare('SELECT id FROM products WHERE id=?').get(id);
    check(existing, 'Menu item not found.');
    db.prepare('UPDATE products SET available=? WHERE id=?').run(isAvailable ? 1 : 0, id);
    return state();
  }

  function addAlias(id, alias) {
    const existing = db.prepare('SELECT id, name, custom_aliases FROM products WHERE id=?').get(id);
    check(existing, 'Product not found.');
    const clean = String(alias || '').trim().slice(0, 60);
    check(clean, 'Enter a nickname to save.');
    const current = (existing.custom_aliases || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!current.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      current.push(clean);
      db.prepare('UPDATE products SET custom_aliases=? WHERE id=?').run(current.join(', '), id);
    }
    return state();
  }

  function listOffers(shopId = defaultShopId) {
    return db
      .prepare('SELECT * FROM offers WHERE shop_id=? ORDER BY active DESC, created_at DESC')
      .all(shopId)
      .map((o) => ({
        ...o,
        active: Boolean(o.active),
        items: JSON.parse(o.items_json || '[]'),
      }));
  }

  function saveOffer(o, shopId = defaultShopId) {
    const title = String(o.title || '').trim().slice(0, 100);
    check(title, 'Enter an offer or combo title.');
    const offerType = ['combo', 'bogo', 'threshold', 'percent'].includes(o.offer_type) ? o.offer_type : 'combo';
    const description = String(o.description || '').trim().slice(0, 240);
    const price = scaled(o.price || 0, 100);
    const discountPaise = scaled(o.discount_paise || 0, 100);
    const discountPercent = Math.max(0, Math.min(100, Math.round(Number(o.discount_percent || 0))));
    const minOrderPaise = scaled(o.min_order_paise || 0, 100);
    const itemsJson = JSON.stringify(Array.isArray(o.items) ? o.items : []);
    const active = o.active === undefined ? 1 : o.active ? 1 : 0;

    if (o.id) {
      const existing = db.prepare('SELECT id FROM offers WHERE id=?').get(o.id);
      check(existing, 'Offer not found.');
      db.prepare(
        `UPDATE offers SET title=?, offer_type=?, description=?, price=?, discount_paise=?, discount_percent=?, min_order_paise=?, items_json=?, active=? WHERE id=?`
      ).run(title, offerType, description, price, discountPaise, discountPercent, minOrderPaise, itemsJson, active, o.id);
    } else {
      db.prepare(
        `INSERT INTO offers(id,shop_id,title,offer_type,description,price,discount_paise,discount_percent,min_order_paise,items_json,active,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
      ).run(randomUUID(), shopId, title, offerType, description, price, discountPaise, discountPercent, minOrderPaise, itemsJson, active, new Date().toISOString());
    }
    return listOffers(shopId);
  }

  function deleteOffer(id, shopId = defaultShopId) {
    db.prepare('DELETE FROM offers WHERE id=? AND shop_id=?').run(id, shopId);
    return listOffers(shopId);
  }

  function listCustomers(query = '', shopId = defaultShopId) {
    const q = String(query || '').trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    const rows = db.prepare('SELECT * FROM customers WHERE shop_id=? ORDER BY created_at DESC LIMIT 500').all(shopId);
    if (!q) return rows;
    return rows.filter((c) => {
      const phoneDigits = String(c.phone || '').replace(/\D/g, '');
      return (
        c.name.toLowerCase().includes(q) ||
        String(c.tag_id || '').toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (qDigits.length >= 2 && phoneDigits.endsWith(qDigits)) ||
        (qDigits.length >= 4 && phoneDigits.includes(qDigits))
      );
    });
  }

  function saveCustomer(c, shopId = defaultShopId) {
    const name = String(c.name || '').trim().slice(0, 80);
    const phone = String(c.phone || '').trim().replace(/\s+/g, ' ').slice(0, 20);
    const notes = String(c.notes || '').trim().slice(0, 200);
    check(name || phone, 'Enter a customer name or mobile number.');
    if (c.id) {
      const existing = db.prepare('SELECT * FROM customers WHERE id=?').get(c.id);
      check(existing, 'Customer not found.');
      db.prepare('UPDATE customers SET name=?, phone=?, notes=? WHERE id=?').run(name, phone, notes, c.id);
      return db.prepare('SELECT * FROM customers WHERE id=?').get(c.id);
    }
    // Check if phone already exists to avoid duplicate customer rows
    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length >= 6) {
      const all = db.prepare('SELECT * FROM customers WHERE shop_id=?').all(shopId);
      const dup = all.find((x) => String(x.phone || '').replace(/\D/g, '') === phoneDigits);
      if (dup) {
        if (name && !dup.name) db.prepare('UPDATE customers SET name=? WHERE id=?').run(name, dup.id);
        return db.prepare('SELECT * FROM customers WHERE id=?').get(dup.id);
      }
    }
    const cnt = db.prepare('SELECT count(*) AS cnt FROM customers WHERE shop_id=?').get(shopId).cnt;
    const tagId = `C-${String(cnt + 1).padStart(3, '0')}`;
    const id = randomUUID();
    db.prepare('INSERT INTO customers(id,shop_id,tag_id,name,phone,points,notes,created_at) VALUES (?,?,?,?,?,0,?,?)').run(
      id,
      shopId,
      tagId,
      name,
      phone,
      notes,
      new Date().toISOString()
    );
    return db.prepare('SELECT * FROM customers WHERE id=?').get(id);
  }

  function deleteCustomer(id, shopId = defaultShopId) {
    const existing = db.prepare('SELECT id FROM customers WHERE id=? AND shop_id=?').get(id, shopId);
    check(existing, 'Customer not found.');
    db.prepare('DELETE FROM customers WHERE id=? AND shop_id=?').run(id, shopId);
    return listCustomers('', shopId);
  }

  function backupTo(targetFile) {
    mkdirSync(path.dirname(targetFile), { recursive: true });
    const escaped = String(targetFile).replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}'`);
    return targetFile;
  }

  function resetData(mode = 'clear_activity', shopId = defaultShopId) {
    check(mode === 'clear_activity' || mode === 'clear_all', 'Unsupported reset mode.');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM orders WHERE shop_id=?').run(shopId);
      db.prepare('DELETE FROM sales WHERE shop_id=?').run(shopId);
      db.prepare('DELETE FROM customers WHERE shop_id=?').run(shopId);
      if (mode === 'clear_all') {
        db.prepare('DELETE FROM products WHERE shop_id=?').run(shopId);
        db.prepare('DELETE FROM offers WHERE shop_id=?').run(shopId);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return state(shopId);
  }

  function listOrders(shopId = defaultShopId) {
    return db
      .prepare("SELECT * FROM orders WHERE shop_id=? AND status IN ('preparing','ready') ORDER BY token_no ASC")
      .all(shopId)
      .map((o) => ({
        ...o,
        lines: JSON.parse(o.lines_json || '[]'),
      }));
  }

  function createOrder({ label = '', lines = [], discount = 0, customer_id = '' }, shopId = defaultShopId) {
    check(Array.isArray(lines) && lines.length > 0, 'Add at least one item to create an order.');
    const d = today();
    const row = db.prepare('SELECT coalesce(max(token_no), 0) AS maxToken FROM orders WHERE shop_id=? AND day=?').get(shopId, d);
    const tokenNo = (row?.maxToken || 0) + 1;
    const now = new Date().toISOString();
    const id = randomUUID();
    db.prepare(
      `INSERT INTO orders(id,shop_id,token_no,label,status,lines_json,discount,customer_id,payment_mode,day,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(id, shopId, tokenNo, String(label || '').trim().slice(0, 60), 'preparing', JSON.stringify(lines), Math.max(0, Math.round(Number(discount || 0))), String(customer_id || ''), '', d, now, now);
    return listOrders(shopId);
  }

  function updateOrder(id, patch, shopId = defaultShopId) {
    const existing = db.prepare('SELECT * FROM orders WHERE id=? AND shop_id=?').get(id, shopId);
    check(existing, 'Order not found.');
    const nextStatus = ['preparing', 'ready', 'settled', 'cancelled'].includes(patch.status) ? patch.status : existing.status;
    const nextLabel = patch.label !== undefined ? String(patch.label).trim().slice(0, 60) : existing.label;
    const nextLines = Array.isArray(patch.lines) ? JSON.stringify(patch.lines) : existing.lines_json;
    const nextDiscount = patch.discount !== undefined ? Math.max(0, Math.round(Number(patch.discount || 0))) : existing.discount;
    const nextCustomer = patch.customer_id !== undefined ? String(patch.customer_id || '') : existing.customer_id;
    db.prepare(
      'UPDATE orders SET status=?, label=?, lines_json=?, discount=?, customer_id=?, updated_at=? WHERE id=?'
    ).run(nextStatus, nextLabel, nextLines, nextDiscount, nextCustomer, new Date().toISOString(), id);
    return listOrders(shopId);
  }

  function settleOrder(id, paymentMode = 'cash', shopId = defaultShopId) {
    const order = db.prepare('SELECT * FROM orders WHERE id=? AND shop_id=?').get(id, shopId);
    check(order, 'Order not found.');
    check(order.status !== 'settled', 'Order is already settled.');
    const lines = JSON.parse(order.lines_json || '[]');
    const result = sale(
      {
        id: `ord-${order.id.slice(0, 12)}`,
        lines,
        discount: order.discount || 0,
        customer_id: order.customer_id || '',
        payment_mode: paymentMode || 'cash',
        order_token: order.token_no,
      },
      shopId
    );
    db.prepare("UPDATE orders SET status='settled', payment_mode=?, updated_at=? WHERE id=?").run(
      paymentMode || 'cash',
      new Date().toISOString(),
      id
    );
    return { ...result, orders: listOrders(shopId) };
  }

  function getConfig() {
    const rows = db.prepare('SELECT key, value FROM app_config').all();
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  function setConfig(entries = {}) {
    const now = new Date().toISOString();
    const stmt = db.prepare(
      'INSERT INTO app_config(key, value, updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at'
    );
    for (const [k, v] of Object.entries(entries)) {
      if (v === undefined) continue;
      stmt.run(String(k), String(v ?? ''), now);
    }
    return getConfig();
  }

  function state(shopId = defaultShopId) {
    const shopRow = getShop(shopId);
    return {
      shop: shopRow
        ? { id: shopRow.id, slug: shopRow.slug, name: shopRow.name, business_type: shopRow.business_type, tagline: shopRow.tagline }
        : { id: 'momora', slug: 'momora', name: 'Momora', business_type: 'cafe', tagline: 'Pure Veg Café' },
      products: db
        .prepare('SELECT * FROM products WHERE shop_id=? ORDER BY category, name')
        .all(shopId)
        .map((p) => {
          const custom = (p.custom_aliases || '')
            .split(',')
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean);
          return { ...p, available: p.available !== 0, aliases: [...new Set([...aliasesFor(p.name), ...custom])] };
        }),
      offers: listOffers(shopId),
      orders: listOrders(shopId),
      today: db.prepare('SELECT coalesce(sum(total),0) AS total FROM sales WHERE shop_id=? AND day=?').get(shopId, today()).total,
    };
  }

  function sale({ id, lines, discount = 0, customer_id = '', payment_mode = '', order_token = 0 }, shopId = defaultShopId) {
    check(typeof id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(id) && Array.isArray(lines) && lines.length > 0, 'The bill is empty or invalid.');
    const payload = JSON.stringify(lines);
    db.exec('BEGIN IMMEDIATE');
    try {
      const prior = db.prepare('SELECT * FROM sales WHERE id=?').get(id);
      if (prior) check(prior.payload === payload, 'This bill was already saved with different items.');
      else {
        let total = 0;
        for (const line of lines) {
          const p = db.prepare('SELECT * FROM products WHERE id=?').get(line.id);
          check(p, 'Unknown product.');
          check(p.available !== 0, p.name + ' is currently marked Sold Out.');
          const scale = p.unit === 'kg' ? 1000 : 1;
          const qty = scaled(line.quantity, scale);
          check(qty > 0, 'Enter a positive quantity for ' + p.name);
          const unitPrice = line.unitPrice !== undefined ? scaled(line.unitPrice / 100, 100) : p.price;
          check(unitPrice > 0, 'Invalid item rate.');
          check(Number.isSafeInteger(qty * unitPrice), 'Line amount is too large.');
          total += Math.round((qty * unitPrice) / scale);
          check(Number.isSafeInteger(total), 'Bill amount is too large.');
          if (p.stock > 0) {
            db.prepare('UPDATE products SET stock=max(0, stock-?) WHERE id=?').run(qty, p.id);
          }
        }
        const billDiscount = Math.max(0, Math.min(total, Math.round(Number(discount || 0))));
        total = Math.max(0, total - billDiscount);
        db.prepare(
          'INSERT INTO sales(id,shop_id,payload,total,day,discount,customer_id,payment_mode,order_token) VALUES(?,?,?,?,?,?,?,?,?)'
        ).run(id, shopId, payload, total, today(), billDiscount, String(customer_id || ''), String(payment_mode || ''), Number(order_token || 0));
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return state(shopId);
  }

  function receive({ id, quantity }) {
    const p = db.prepare('SELECT unit FROM products WHERE id=?').get(id);
    check(p, 'Choose a catalog product.');
    const amount = scaled(quantity, p.unit === 'kg' ? 1000 : 1);
    check(amount > 0, 'Enter a positive delivery quantity.');
    db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(amount, id);
    return state();
  }

  function history(page, shopId = defaultShopId) {
    check(Number.isSafeInteger(page) && page >= 0 && page <= 10000000, 'Invalid sales page.');
    const rows = db
      .prepare('SELECT id,day,total,payload FROM sales WHERE shop_id=? ORDER BY rowid DESC LIMIT 21 OFFSET ?')
      .all(shopId, page * 20);
    return {
      hasMore: rows.length > 20,
      sales: rows.slice(0, 20).map(({ payload, ...saleRow }) => ({ ...saleRow, lines: JSON.parse(payload) })),
    };
  }

  function reports(shopId = defaultShopId) {
    const todayStr = today();
    const weekStart = dayOffset(6);
    const fortnightStart = dayOffset(13);
    const monthStart = dayOffset(29);
    const sumPeriod = (since) =>
      db.prepare('SELECT coalesce(sum(total),0) AS total, count(*) AS count FROM sales WHERE shop_id=? AND day>=?').get(shopId, since);
    const rawDaily = db
      .prepare('SELECT day, coalesce(sum(total),0) AS total, count(*) AS count FROM sales WHERE shop_id=? AND day>=? GROUP BY day ORDER BY day ASC')
      .all(shopId, fortnightStart);
    const dailyMap = new Map(rawDaily.map((r) => [r.day, r]));
    const daily = [];
    for (let i = 13; i >= 0; i--) {
      const d = dayOffset(i);
      const hit = dailyMap.get(d);
      daily.push({ day: d, total: hit ? hit.total : 0, count: hit ? hit.count : 0 });
    }

    const allSales = db.prepare('SELECT payload FROM sales WHERE shop_id=? AND day>=?').all(shopId, monthStart);
    const allProducts = db.prepare('SELECT id,name,brand,category,unit,price,stock FROM products WHERE shop_id=?').all(shopId);
    const productMap = new Map(allProducts.map((p) => [p.id, p]));
    const totals = new Map();
    const brandTotals = new Map();

    for (const row of allSales) {
      for (const line of JSON.parse(row.payload)) {
        const p = productMap.get(line.id);
        const qty = Number(line.quantity || 0);
        const rev = Math.round((p?.price || 0) * qty);
        const cur = totals.get(line.id) || {
          id: line.id,
          name: p?.name || line.id,
          brand: p?.brand || '',
          unit: p?.unit || '',
          quantity: 0,
          revenue: 0,
        };
        cur.quantity = Math.round((cur.quantity + qty) * 1000) / 1000;
        cur.revenue += rev;
        totals.set(line.id, cur);

        const brandKey = p?.category || p?.brand || 'General';
        const bCur = brandTotals.get(brandKey) || { brand: brandKey, revenue: 0, itemsSold: 0 };
        bCur.revenue += rev;
        bCur.itemsSold = Math.round((bCur.itemsSold + qty) * 1000) / 1000;
        brandTotals.set(brandKey, bCur);
      }
    }

    const topProducts = [...totals.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 8);
    const brandBreakdown = [...brandTotals.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6);
    const lowStock = allProducts
      .map((p) => ({
        id: p.id,
        name: p.name,
        brand: p.brand,
        unit: p.unit,
        available: p.stock / (p.unit === 'kg' ? 1000 : 1),
        price: p.price,
      }))
      .filter((p) => p.available <= 5)
      .sort((a, b) => a.available - b.available)
      .slice(0, 8);

    const monthSummary = sumPeriod(monthStart);
    const avgBill = monthSummary.count > 0 ? Math.round(monthSummary.total / monthSummary.count) : 0;

    return {
      today: sumPeriod(todayStr),
      week: sumPeriod(weekStart),
      month: monthSummary,
      avgBill,
      totalProducts: allProducts.length,
      lowStockCount: allProducts.filter((p) => p.stock / (p.unit === 'kg' ? 1000 : 1) <= 5).length,
      daily,
      topProducts,
      brandBreakdown,
      lowStock,
    };
  }

  return {
    getShop,
    listShops,
    updateShop,
    product,
    updateProduct,
    setProductAvailability,
    addAlias,
    listOffers,
    saveOffer,
    deleteOffer,
    listCustomers,
    saveCustomer,
    deleteCustomer,
    backupTo,
    resetData,
    listOrders,
    createOrder,
    updateOrder,
    settleOrder,
    getConfig,
    setConfig,
    state,
    sale,
    receive,
    history,
    reports,
    db,
  };
}
