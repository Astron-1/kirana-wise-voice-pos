import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

import { aliasesFor } from './catalog.mjs';

export function check(ok, message) {
  if (!ok) throw new Error(message);
}
export function scaled(value, scale) {
  const raw = Number(value) * scale;
  const n = Math.round(raw);
  check(Number.isSafeInteger(n) && n >= 0 && n <= 1e9 && Math.abs(n-raw)<1e-5, 'Invalid amount or precision.');
  return n;
}
export function ledger(file) {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY,name TEXT COLLATE NOCASE UNIQUE,unit TEXT,price INTEGER,stock INTEGER,photo TEXT);
    CREATE TABLE IF NOT EXISTS sales(id TEXT PRIMARY KEY,payload TEXT,total INTEGER,day TEXT);`);
  if (!db.prepare('PRAGMA table_info(products)').all().some(column => column.name === 'brand')) {
    db.exec("ALTER TABLE products ADD COLUMN brand TEXT NOT NULL DEFAULT ''");
  }
  if (!db.prepare('PRAGMA table_info(products)').all().some(column => column.name === 'custom_aliases')) {
    db.exec("ALTER TABLE products ADD COLUMN custom_aliases TEXT NOT NULL DEFAULT ''");
  }
  if (!db.prepare('PRAGMA table_info(sales)').all().some(column => column.name === 'discount')) {
    db.exec('ALTER TABLE sales ADD COLUMN discount INTEGER NOT NULL DEFAULT 0');
  }
  function product(p) {
    check(typeof p.name==='string' && p.name.trim() && p.name.length<=100, 'Enter a product name.');
    check(['kg','packet','piece'].includes(p.unit),'Choose a supported unit.');
    const price=scaled(p.price,100),stock=scaled(p.stock,p.unit==='kg'?1000:1);
    check(price>0,'Enter a positive price.');
    check(!p.photo || /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(p.photo),'Use a JPG, PNG or WebP photo.');
    const brand = (p.brand ?? '').trim();
    check(brand.length <= 80, 'Company name is too long.');
    const name = brand && !(p.name.trim()+' ').toLowerCase().startsWith(brand.toLowerCase()+' ')
      ? brand+' '+p.name.trim() : p.name.trim();
    const customAliases = String(p.custom_aliases ?? '').trim().slice(0, 200);
    db.prepare('INSERT INTO products(id,name,unit,price,stock,photo,brand,custom_aliases) VALUES (?,?,?,?,?,?,?,?)').run(randomUUID(),name,p.unit,price,stock,p.photo||'',brand,customAliases);
  }
  function updateProduct(id, p) {
    const existing = db.prepare('SELECT * FROM products WHERE id=?').get(id);
    check(existing, 'Product not found.');
    check(typeof p.name==='string' && p.name.trim() && p.name.length<=100, 'Enter a product name.');
    check(['kg','packet','piece'].includes(p.unit),'Choose a supported unit.');
    const price=scaled(p.price,100),stock=scaled(p.stock,p.unit==='kg'?1000:1);
    check(price>0,'Enter a positive price.');
    check(!p.photo || /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(p.photo),'Use a JPG, PNG or WebP photo.');
    const brand = (p.brand ?? '').trim();
    check(brand.length <= 80, 'Company name is too long.');
    const name = brand && !(p.name.trim()+' ').toLowerCase().startsWith(brand.toLowerCase()+' ')
      ? brand+' '+p.name.trim() : p.name.trim();
    const customAliases = p.custom_aliases !== undefined ? String(p.custom_aliases).trim().slice(0, 200) : (existing.custom_aliases ?? '');
    db.prepare('UPDATE products SET name=?, unit=?, price=?, stock=?, photo=?, brand=?, custom_aliases=? WHERE id=?').run(name,p.unit,price,stock,p.photo??existing.photo??'',brand,customAliases,id);
  }
  function addAlias(id, alias) {
    const existing = db.prepare('SELECT id, name, custom_aliases FROM products WHERE id=?').get(id);
    check(existing, 'Product not found.');
    const clean = String(alias || '').trim().slice(0, 60);
    check(clean, 'Enter a nickname to save.');
    const current = (existing.custom_aliases || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!current.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      current.push(clean);
      db.prepare('UPDATE products SET custom_aliases=? WHERE id=?').run(current.join(', '), id);
    }
    return state();
  }
  const dayOffset=(days)=>{const d=new Date();d.setDate(d.getDate()-days);return d.toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});};
  const today=()=>dayOffset(0);
  function state() {
    return {
      products: db.prepare('SELECT * FROM products ORDER BY name').all().map((p) => {
        const custom = (p.custom_aliases || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
        return { ...p, aliases: [...new Set([...aliasesFor(p.name), ...custom])] };
      }),
      today: db.prepare('SELECT coalesce(sum(total),0) AS total FROM sales WHERE day=?').get(today()).total,
    };
  }
  function sale({id,lines,discount=0}) {
    check(typeof id==='string' && /^[a-zA-Z0-9-]{1,80}$/.test(id) && Array.isArray(lines) && lines.length>0,'The bill is empty or invalid.');
    const payload=JSON.stringify(lines);
    db.exec('BEGIN IMMEDIATE');
    try {
      const prior=db.prepare('SELECT * FROM sales WHERE id=?').get(id);
      if(prior) check(prior.payload===payload,'This bill was already saved with different items.');
      else {
        let total=0;
        for (const line of lines) {
          const p=db.prepare('SELECT * FROM products WHERE id=?').get(line.id);
          check(p,'Unknown product.');
          const scale=p.unit==='kg'?1000:1, qty=scaled(line.quantity,scale);
          check(qty>0 && qty<=p.stock,'Insufficient stock for '+p.name);
          const unitPrice = line.unitPrice !== undefined ? scaled(line.unitPrice / 100, 100) : p.price;
          check(unitPrice > 0, 'Invalid item rate.');
          check(Number.isSafeInteger(qty*unitPrice),'Line amount is too large.');
          total+=Math.round(qty*unitPrice/scale);
          check(Number.isSafeInteger(total),'Bill amount is too large.');
          db.prepare('UPDATE products SET stock=stock-? WHERE id=?').run(qty,p.id);
        }
        const billDiscount = Math.max(0, Math.min(total, Math.round(Number(discount || 0))));
        total = Math.max(0, total - billDiscount);
        db.prepare('INSERT INTO sales(id,payload,total,day,discount) VALUES(?,?,?,?,?)').run(id,payload,total,today(),billDiscount);
      }
      db.exec('COMMIT');
    } catch(e) { db.exec('ROLLBACK'); throw e; }
    return state();
  }
  function receive({id,quantity}) {
    const p=db.prepare('SELECT unit FROM products WHERE id=?').get(id);
    check(p,'Choose a catalog product.');
    const amount=scaled(quantity,p.unit==='kg'?1000:1);
    check(amount>0,'Enter a positive delivery quantity.');
    db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(amount,id);
    return state();
  }
  function history(page) {
    check(Number.isSafeInteger(page) && page >= 0 && page <= 10000000, 'Invalid sales page.');
    const rows = db.prepare('SELECT id,day,total,payload FROM sales ORDER BY rowid DESC LIMIT 21 OFFSET ?').all(page*20);
    return {hasMore:rows.length>20,sales:rows.slice(0,20).map(({payload,...sale})=>({...sale,lines:JSON.parse(payload)}))};
  }
  function reports() {
    const todayStr = today();
    const weekStart = dayOffset(6);
    const fortnightStart = dayOffset(13);
    const monthStart = dayOffset(29);
    const sumPeriod = (since) =>
      db.prepare('SELECT coalesce(sum(total),0) AS total, count(*) AS count FROM sales WHERE day>=?').get(since);
    const rawDaily = db
      .prepare('SELECT day, coalesce(sum(total),0) AS total, count(*) AS count FROM sales WHERE day>=? GROUP BY day ORDER BY day ASC')
      .all(fortnightStart);
    const dailyMap = new Map(rawDaily.map((r) => [r.day, r]));
    const daily = [];
    for (let i = 13; i >= 0; i--) {
      const d = dayOffset(i);
      const hit = dailyMap.get(d);
      daily.push({ day: d, total: hit ? hit.total : 0, count: hit ? hit.count : 0 });
    }

    const allSales = db.prepare('SELECT payload FROM sales WHERE day>=?').all(monthStart);
    const allProducts = db.prepare('SELECT id,name,brand,unit,price,stock FROM products').all();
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

        const brandKey = p?.brand || 'Loose / General';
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
  return {product,updateProduct,addAlias,state,sale,receive,history,reports,db};
}
