import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ledger } from './ledger.mjs';

export const sampleCatalog = [
  { name: 'Loose Atta', unit: 'kg', price: 40, stock: 18 },
  { brand: 'Amul', name: 'Amul Taaza 500 ml', unit: 'packet', price: 30, stock: 24 },
  { brand: 'Amul', name: 'Amul Taaza 1 litre', unit: 'packet', price: 60, stock: 14 },
  { name: 'Loose Toor Dal', unit: 'kg', price: 140, stock: 22 },
  { name: 'Loose Sugar', unit: 'kg', price: 45, stock: 30 },
  { brand: 'Parle-G', name: 'Parle-G 100 g', unit: 'packet', price: 10, stock: 48 },
  { brand: 'Tata', name: 'Tata Salt 1 kg', unit: 'packet', price: 28, stock: 25 },
  { name: 'Bath Soap 100 g', unit: 'piece', price: 35, stock: 20 },
];

// Illustrative shelf prices and opening stock for the demo.
const shelves = [
  ['Salt', ['Tata', 'Aashirvaad', 'Catch'], [['1 kg', 28], ['500 g', 16]]],
  ['Atta', ['Aashirvaad', 'Pillsbury', 'Fortune'], [['1 kg', 52], ['5 kg', 245]]],
  ['Basmati Rice', ['India Gate', 'Daawat', 'Fortune'], [['1 kg', 140], ['5 kg', 640]]],
  ['Sugar', ['Madhur', 'Dhampur'], [['1 kg', 54], ['5 kg', 255]]],
  ['Toor Dal', ['Tata Sampann', 'Fortune'], [['500 g', 80], ['1 kg', 154]]],
  ['Moong Dal', ['Tata Sampann', 'Fortune'], [['500 g', 74], ['1 kg', 142]]],
  ['Toned Milk', ['Mother Dairy', 'Nandini'], [['500 ml', 30], ['1 litre', 60]]],
  ['Tea', ['Tata Tea', 'Red Label', 'Wagh Bakri'], [['250 g', 115], ['500 g', 220]]],
  ['Sunflower Oil', ['Saffola', 'Fortune', 'Dhara'], [['1 litre', 145], ['5 litres', 695]]],
  ['Turmeric Powder', ['Everest', 'Catch', 'MDH'], [['100 g', 34], ['200 g', 66]]],
  ['Coriander Powder', ['Everest', 'Catch', 'MDH'], [['100 g', 35], ['200 g', 68]]],
  ['Red Chilli Powder', ['Everest', 'Catch', 'MDH'], [['100 g', 48], ['200 g', 92]]],
  ['Cumin', ['Catch', 'Tata Sampann'], [['100 g', 62], ['200 g', 118]]],
  ['Marie Biscuits', ['Britannia', 'Parle'], [['100 g', 18], ['200 g', 34]]],
  ['Bath Soap', ['Lux', 'Lifebuoy', 'Santoor'], [['100 g', 38], ['125 g', 48]]],
  ['Detergent Powder', ['Surf Excel', 'Ariel', 'Tide'], [['500 g', 78], ['1 kg', 145]]],
];

const fullCatalog = [...sampleCatalog];
for (const [item, brands, packs] of shelves) {
  for (const brand of brands) {
    for (const [size, price] of packs) {
      fullCatalog.push({
        name: brand + ' ' + item + ' ' + size,
        brand,
        unit: item === 'Bath Soap' ? 'piece' : 'packet',
        price,
        stock: 20,
      });
    }
  }
}

const historicalOrders = [
  { daysAgo: 13, items: [['Loose Atta', 2], ['Tata Salt 1 kg', 1], ['Parle-G 100 g', 3]] },
  { daysAgo: 12, items: [['Fortune Sunflower Oil 1 litre', 1], ['Loose Sugar', 1.5], ['Red Label Tea 250 g', 1]] },
  { daysAgo: 11, items: [['India Gate Basmati Rice 5 kg', 1], ['Tata Sampann Toor Dal 1 kg', 1]] },
  { daysAgo: 10, items: [['Amul Taaza 500 ml', 3], ['Aashirvaad Atta 5 kg', 1], ['Lux Bath Soap 100 g', 2]] },
  { daysAgo: 9, items: [['Surf Excel Detergent Powder 1 kg', 1], ['Everest Turmeric Powder 200 g', 1], ['Loose Sugar', 2]] },
  { daysAgo: 8, items: [['Tata Tea 500 g', 1], ['Britannia Marie Biscuits 200 g', 2], ['Amul Taaza 1 litre', 2]] },
  { daysAgo: 7, items: [['Daawat Basmati Rice 1 kg', 2], ['Loose Toor Dal', 1.5], ['Tata Salt 1 kg', 2]] },
  { daysAgo: 6, items: [['Dhara Sunflower Oil 5 litres', 1], ['Aashirvaad Salt 1 kg', 1]] },
  { daysAgo: 5, items: [['Amul Taaza 500 ml', 4], ['Parle-G 100 g', 5], ['Wagh Bakri Tea 250 g', 1]] },
  { daysAgo: 4, items: [['Pillsbury Atta 5 kg', 1], ['MDH Red Chilli Powder 200 g', 1], ['Catch Cumin 100 g', 2]] },
  { daysAgo: 3, items: [['Saffola Sunflower Oil 1 litre', 2], ['Tata Sampann Moong Dal 1 kg', 1], ['Santoor Bath Soap 125 g', 3]] },
  { daysAgo: 2, items: [['Loose Atta', 3], ['Loose Sugar', 2], ['Mother Dairy Toned Milk 500 ml', 2]] },
  { daysAgo: 2, items: [['Ariel Detergent Powder 1 kg', 1], ['India Gate Basmati Rice 1 kg', 2]] },
  { daysAgo: 1, items: [['Amul Taaza 1 litre', 2], ['Tata Tea 250 g', 1], ['Tata Salt 1 kg', 1]] },
  { daysAgo: 1, items: [['Fortune Atta 5 kg', 1], ['Fortune Toor Dal 1 kg', 1], ['Everest Coriander Powder 200 g', 1]] },
  { daysAgo: 0, items: [['Loose Atta', 1.5], ['Amul Taaza 500 ml', 2], ['Tata Salt 1 kg', 1]] },
  { daysAgo: 0, items: [['Parle-G 100 g', 4], ['Tata Tea 250 g', 1], ['Madhur Sugar 1 kg', 2]] },
];

function dayAgoString(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function seedShop(shop) {
  shop.db.exec('BEGIN IMMEDIATE');
  let addedProducts = 0;
  let addedSales = 0;
  try {
    const exists = shop.db.prepare('SELECT 1 FROM products WHERE name = ?');
    for (const product of fullCatalog) {
      if (exists.get(product.name)) {
        if (product.brand) {
          shop.db.prepare("UPDATE products SET brand=? WHERE name=? AND brand=''").run(product.brand, product.name);
        }
        continue;
      }
      shop.product(product);
      addedProducts++;
    }

    const byName = new Map(shop.db.prepare('SELECT id, name, unit, price FROM products').all().map((p) => [p.name, p]));
    const saleExists = shop.db.prepare('SELECT 1 FROM sales WHERE id = ?');
    const insertSale = shop.db.prepare('INSERT INTO sales(id, payload, total, day) VALUES (?, ?, ?, ?)');

    historicalOrders.forEach((order, idx) => {
      const billId = `seed-bill-${String(idx + 1).padStart(2, '0')}`;
      if (saleExists.get(billId)) return;
      const lines = [];
      let total = 0;
      for (const [name, quantity] of order.items) {
        const p = byName.get(name);
        if (!p) continue;
        lines.push({ id: p.id, quantity });
        total += Math.round(p.price * quantity);
      }
      if (lines.length > 0) {
        insertSale.run(billId, JSON.stringify(lines), total, dayAgoString(order.daysAgo));
        addedSales++;
      }
    });

    shop.db.exec('COMMIT');
  } catch (e) {
    shop.db.exec('ROLLBACK');
    throw e;
  }
  return { addedProducts, addedSales, totalProducts: shop.state().products.length };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const directory = process.env.DATA_DIR || 'data';
  await mkdir(directory, { recursive: true });
  const shop = ledger(path.join(directory, 'shop.sqlite'));
  try {
    const res = seedShop(shop);
    console.log(
      `Added ${res.addedProducts} sample products and ${res.addedSales} historical bills. Catalog contains ${res.totalProducts} products.`
    );
  } finally {
    shop.db.close();
  }
}
