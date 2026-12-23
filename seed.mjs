import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ledger } from './ledger.mjs';

export const sampleCatalog = [
  // Momos (Steamed)
  { category: 'Momos', name: 'Veg Momos (Half)', unit: 'half', price: 40, stock: 80, custom_aliases: 'half veg momos, veg steam half' },
  { category: 'Momos', name: 'Veg Momos (Full)', unit: 'full', price: 70, stock: 80, custom_aliases: 'full veg momos, veg steam full' },
  { category: 'Momos', name: 'Paneer Momos (Half)', unit: 'half', price: 50, stock: 60, custom_aliases: 'half paneer momos' },
  { category: 'Momos', name: 'Paneer Momos (Full)', unit: 'full', price: 80, stock: 60, custom_aliases: 'full paneer momos' },
  { category: 'Momos', name: 'Vegan Chicken Momos (Half)', unit: 'half', price: 60, stock: 50, custom_aliases: 'half vegan chicken, soya momos half' },
  { category: 'Momos', name: 'Vegan Chicken Momos (Full)', unit: 'full', price: 100, stock: 50, custom_aliases: 'full vegan chicken, soya momos full' },
  { category: 'Momos', name: 'Cheese & Corn Momos (Half)', unit: 'half', price: 70, stock: 50, custom_aliases: 'cheese corn half' },
  { category: 'Momos', name: 'Cheese & Corn Momos (Full)', unit: 'full', price: 110, stock: 50, custom_aliases: 'cheese corn full' },

  // Pan Fried
  { category: 'Pan Fried', name: 'Pan Fried Veg Momos (Half)', unit: 'half', price: 50, stock: 60, custom_aliases: 'pan fried veg half' },
  { category: 'Pan Fried', name: 'Pan Fried Veg Momos (Full)', unit: 'full', price: 80, stock: 60, custom_aliases: 'pan fried veg full' },
  { category: 'Pan Fried', name: 'Pan Fried Paneer Momos (Half)', unit: 'half', price: 60, stock: 50, custom_aliases: 'pan fried paneer half' },
  { category: 'Pan Fried', name: 'Pan Fried Paneer Momos (Full)', unit: 'full', price: 90, stock: 50, custom_aliases: 'pan fried paneer full' },
  { category: 'Pan Fried', name: 'Pan Fried Vegan Chicken Momos (Half)', unit: 'half', price: 70, stock: 40, custom_aliases: 'pan fried vegan chicken half' },
  { category: 'Pan Fried', name: 'Pan Fried Vegan Chicken Momos (Full)', unit: 'full', price: 110, stock: 40, custom_aliases: 'pan fried vegan chicken full' },

  // Gravy • Cocktail
  { category: 'Gravy • Cocktail', name: 'Gravy / Cocktail Veg Momos (Half)', unit: 'half', price: 50, stock: 60, custom_aliases: 'cocktail veg half, gravy veg half' },
  { category: 'Gravy • Cocktail', name: 'Gravy / Cocktail Veg Momos (Full)', unit: 'full', price: 80, stock: 60, custom_aliases: 'cocktail veg full, gravy veg full' },
  { category: 'Gravy • Cocktail', name: 'Gravy / Cocktail Paneer Momos (Half)', unit: 'half', price: 60, stock: 50, custom_aliases: 'cocktail paneer half, gravy paneer half' },
  { category: 'Gravy • Cocktail', name: 'Gravy / Cocktail Paneer Momos (Full)', unit: 'full', price: 90, stock: 50, custom_aliases: 'cocktail paneer full, gravy paneer full' },
  { category: 'Gravy • Cocktail', name: 'Gravy / Cocktail Vegan Chicken Momos (Half)', unit: 'half', price: 70, stock: 40, custom_aliases: 'cocktail vegan chicken half' },
  { category: 'Gravy • Cocktail', name: 'Gravy / Cocktail Vegan Chicken Momos (Full)', unit: 'full', price: 110, stock: 40, custom_aliases: 'cocktail vegan chicken full' },

  // Malai
  { category: 'Malai', name: 'Malai Veg Momos', unit: 'plate', price: 90, stock: 50, custom_aliases: 'veg malai momos' },
  { category: 'Malai', name: 'Malai Paneer Momos', unit: 'plate', price: 100, stock: 50, custom_aliases: 'paneer malai momos' },
  { category: 'Malai', name: 'Malai Vegan Chicken Momos', unit: 'plate', price: 120, stock: 40, custom_aliases: 'vegan chicken malai' },

  // Afgani
  { category: 'Afgani', name: 'Afgani Veg Momos', unit: 'plate', price: 90, stock: 50, custom_aliases: 'afghani veg momos' },
  { category: 'Afgani', name: 'Afgani Paneer Momos', unit: 'plate', price: 100, stock: 50, custom_aliases: 'afghani paneer momos' },
  { category: 'Afgani', name: 'Afgani Vegan Chicken Momos', unit: 'plate', price: 120, stock: 40, custom_aliases: 'afghani vegan chicken' },

  // Spring Roll
  { category: 'Spring Roll', name: 'Noodles Spring Roll', unit: 'plate', price: 60, stock: 50, custom_aliases: 'noodle roll' },
  { category: 'Spring Roll', name: 'Veg Spring Rolls', unit: 'plate', price: 70, stock: 50, custom_aliases: 'veg spring roll' },
  { category: 'Spring Roll', name: 'Veg Cocktail Spring Roll', unit: 'plate', price: 80, stock: 40, custom_aliases: 'cocktail spring roll' },
  { category: 'Spring Roll', name: 'Paneer Spring Roll', unit: 'plate', price: 100, stock: 40, custom_aliases: 'paneer roll' },
  { category: 'Spring Roll', name: 'Paneer Cocktail Spring Roll', unit: 'plate', price: 110, stock: 35, custom_aliases: 'paneer cocktail roll' },

  // Burger
  { category: 'Burger', name: 'Veg Burger', unit: 'piece', price: 50, stock: 50, custom_aliases: 'simple burger' },
  { category: 'Burger', name: 'Veg Cheese Burger', unit: 'piece', price: 60, stock: 50, custom_aliases: 'cheese burger' },
  { category: 'Burger', name: 'Veg Double Tikki Burger', unit: 'piece', price: 70, stock: 40, custom_aliases: 'double tikki' },
  { category: 'Burger', name: 'Veg Makhni Paneer Burger', unit: 'piece', price: 70, stock: 40, custom_aliases: 'makhni paneer burger, paneer burger' },
  { category: 'Burger', name: 'Veg Double Tikki Cheese', unit: 'piece', price: 80, stock: 35, custom_aliases: 'double tikki cheese burger' },
  { category: 'Burger', name: 'Veg Double Tikki Double Cheese Loaded', unit: 'piece', price: 90, stock: 30, custom_aliases: 'loaded burger, double cheese burger' },

  // Shakes & Coffee
  { category: 'Shakes & Coffee', name: 'Vanilla Shake', unit: 'cup', price: 70, stock: 40, custom_aliases: 'vanilla' },
  { category: 'Shakes & Coffee', name: 'Strawberry Shake', unit: 'cup', price: 70, stock: 40, custom_aliases: 'strawberry' },
  { category: 'Shakes & Coffee', name: 'Butterscotch Shake', unit: 'cup', price: 70, stock: 40, custom_aliases: 'butterscotch' },
  { category: 'Shakes & Coffee', name: 'Chocolate Shake', unit: 'cup', price: 70, stock: 40, custom_aliases: 'chocolate shake' },
  { category: 'Shakes & Coffee', name: 'Classic Cold Coffee', unit: 'cup', price: 70, stock: 60, custom_aliases: 'cold coffee' },
  { category: 'Shakes & Coffee', name: 'Oreo Shake', unit: 'cup', price: 80, stock: 40, custom_aliases: 'oreo' },

  // Cold Drinks
  { category: 'Cold Drinks', name: 'Coke 300 ml', unit: 'bottle', price: 25, stock: 80, custom_aliases: 'coke, cold drink' },
  { category: 'Cold Drinks', name: 'Diet Coke', unit: 'bottle', price: 40, stock: 50, custom_aliases: 'diet coke' },
  { category: 'Cold Drinks', name: 'Coke 1 Litre', unit: 'bottle', price: 55, stock: 40, custom_aliases: '1l coke, badi coke' },

  // Fries
  { category: 'Fries', name: 'Classic Fries', unit: 'plate', price: 70, stock: 60, custom_aliases: 'salted fries, french fries' },
  { category: 'Fries', name: 'Cocktail Fries', unit: 'plate', price: 80, stock: 50, custom_aliases: 'cocktail fries' },
  { category: 'Fries', name: 'Peri Peri Fries', unit: 'plate', price: 80, stock: 60, custom_aliases: 'peri peri fries' },
  { category: 'Fries', name: 'Cheesy Fries', unit: 'plate', price: 90, stock: 40, custom_aliases: 'cheese fries' },

  // Sandwich
  { category: 'Sandwich', name: 'Veg Grilled Sandwich', unit: 'piece', price: 60, stock: 50, custom_aliases: 'veg sandwich, grilled sandwich' },
  { category: 'Sandwich', name: 'Veg Grilled Cheese Sandwich', unit: 'piece', price: 70, stock: 45, custom_aliases: 'cheese sandwich' },
  { category: 'Sandwich', name: 'Veg Grilled Makhni Paneer Sandwich', unit: 'piece', price: 80, stock: 40, custom_aliases: 'makhni paneer sandwich, paneer sandwich' },

  // Maggie
  { category: 'Maggie', name: 'Plain Maggie', unit: 'bowl', price: 40, stock: 60, custom_aliases: 'plain maggi' },
  { category: 'Maggie', name: 'Double Masala Maggie', unit: 'bowl', price: 50, stock: 60, custom_aliases: 'masala maggi' },
  { category: 'Maggie', name: 'Veg Maggie', unit: 'bowl', price: 50, stock: 60, custom_aliases: 'veg maggi' },
  { category: 'Maggie', name: 'Cheese Maggie', unit: 'bowl', price: 60, stock: 50, custom_aliases: 'cheese maggi' },
  { category: 'Maggie', name: 'Maggie Pasta', unit: 'bowl', price: 100, stock: 40, custom_aliases: 'maggi pasta' },

  // Hot Drinks
  { category: 'Hot Drinks', name: 'Hot Coffee', unit: 'cup', price: 39, stock: 100, custom_aliases: 'coffee, garam coffee' },
  { category: 'Hot Drinks', name: 'Hot Chocolate Coffee', unit: 'cup', price: 49, stock: 80, custom_aliases: 'hot chocolate, chocolate coffee' },

  // Combos
  { category: 'Combos', name: 'Peri Peri Combo', unit: 'combo', price: 79, stock: 50, custom_aliases: 'peri peri fries coke combo' },
  { category: 'Combos', name: 'Friends Combo', unit: 'combo', price: 99, stock: 50, custom_aliases: '8 pcs momos salted fries combo' },
  { category: 'Combos', name: 'Duo Combo', unit: 'combo', price: 129, stock: 50, custom_aliases: '12 pcs momos 2 diet coke combo' },
  { category: 'Combos', name: 'Squad Combo', unit: 'combo', price: 229, stock: 40, custom_aliases: '24 pcs momos 1l coke combo' },
];

const momoraOffers = [
  {
    title: 'Friends Combo',
    offer_type: 'combo',
    description: '8 pieces of Veg Fried Momos or Veg Cocktail Momos + Salted Fries',
    price: 99,
    items: ['Gravy / Cocktail Veg Momos (Full)', 'Classic Fries'],
    active: true,
  },
  {
    title: 'Duo Combo',
    offer_type: 'combo',
    description: '12 pieces of Veg Fried Momos or Veg Cocktail Momos + 2 Diet Cokes',
    price: 129,
    items: ['Gravy / Cocktail Veg Momos (Full)', 'Diet Coke'],
    active: true,
  },
  {
    title: 'Squad Combo',
    offer_type: 'combo',
    description: '24 pieces of Veg Fried Momos or Veg Cocktail Momos + 1 L Coke',
    price: 229,
    items: ['Gravy / Cocktail Veg Momos (Full)', 'Coke 1 Litre'],
    active: true,
  },
  {
    title: 'Peri Peri Combo',
    offer_type: 'combo',
    description: 'Peri Peri Fries + 300 ml Coke',
    price: 79,
    items: ['Peri Peri Fries', 'Coke 300 ml'],
    active: true,
  },
  {
    title: 'Burger & Fries Pairing',
    offer_type: 'combo',
    description: 'Veg Makhni Paneer Burger + Classic Fries (Regular-price pairing)',
    price: 140,
    items: ['Veg Makhni Paneer Burger', 'Classic Fries'],
    active: true,
  },
];

const historicalOrders = [
  { daysAgo: 13, items: [['Veg Momos (Full)', 2], ['Hot Coffee', 2]] },
  { daysAgo: 12, items: [['Friends Combo', 1], ['Classic Cold Coffee', 1]] },
  { daysAgo: 11, items: [['Paneer Momos (Full)', 1], ['Peri Peri Fries', 1], ['Coke 300 ml', 2]] },
  { daysAgo: 10, items: [['Duo Combo', 1], ['Veg Spring Rolls', 1]] },
  { daysAgo: 9, items: [['Malai Veg Momos', 2], ['Hot Coffee', 3]] },
  { daysAgo: 8, items: [['Squad Combo', 1], ['Veg Grilled Cheese Sandwich', 1]] },
  { daysAgo: 7, items: [['Veg Momos (Half)', 3], ['Veg Makhni Paneer Burger', 1]] },
  { daysAgo: 6, items: [['Peri Peri Combo', 2], ['Gravy / Cocktail Veg Momos (Half)', 2]] },
  { daysAgo: 5, items: [['Cheese & Corn Momos (Full)', 1], ['Oreo Shake', 2]] },
  { daysAgo: 4, items: [['Afgani Paneer Momos', 1], ['Classic Cold Coffee', 2]] },
  { daysAgo: 3, items: [['Friends Combo', 2], ['Double Masala Maggie', 2]] },
  { daysAgo: 2, items: [['Pan Fried Veg Momos (Full)', 1], ['Veg Grilled Sandwich', 2]] },
  { daysAgo: 1, items: [['Duo Combo', 1], ['Peri Peri Fries', 1]] },
  { daysAgo: 0, items: [['Veg Momos (Half)', 2], ['Hot Coffee', 2]] },
  { daysAgo: 0, items: [['Friends Combo', 1], ['Hot Chocolate Coffee', 1]] },
];

function dayAgoString(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function seedShop(shop, options = { includeDemoHistory: true }) {
  shop.db.exec('BEGIN IMMEDIATE');
  let addedProducts = 0;
  let addedSales = 0;
  let addedOffers = 0;
  try {
    const exists = shop.db.prepare('SELECT 1 FROM products WHERE name = ?');
    for (const product of sampleCatalog) {
      if (exists.get(product.name)) continue;
      shop.product(product);
      addedProducts++;
    }

    const offerCount = shop.db.prepare('SELECT count(*) AS cnt FROM offers').get().cnt;
    if (offerCount === 0) {
      for (const offer of momoraOffers) {
        shop.saveOffer(offer);
        addedOffers++;
      }
    }

    if (options.includeDemoHistory !== false) {
      const byName = new Map(shop.db.prepare('SELECT id, name, unit, price FROM products').all().map((p) => [p.name, p]));
      const saleExists = shop.db.prepare('SELECT 1 FROM sales WHERE id = ?');
      const insertSale = shop.db.prepare('INSERT INTO sales(id, shop_id, payload, total, day) VALUES (?, ?, ?, ?, ?)');

      historicalOrders.forEach((order, idx) => {
        const billId = `momora-bill-${String(idx + 1).padStart(2, '0')}`;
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
          insertSale.run(billId, 'momora', JSON.stringify(lines), total, dayAgoString(order.daysAgo));
          addedSales++;
        }
      });

      // Seed 4 active running orders only if orders table is empty
      const orderCount = shop.db.prepare('SELECT count(*) AS cnt FROM orders').get().cnt;
      if (orderCount === 0) {
        const samples = [
          { label: 'Table 2', items: [['Veg Momos (Full)', 1], ['Hot Coffee', 2]] },
          { label: 'Parcel · Rahul', items: [['Friends Combo', 1], ['Classic Cold Coffee', 1]] },
          { label: 'Table 5', items: [['Malai Veg Momos', 1], ['Double Masala Maggie', 1]] },
          { label: 'Walk-in', items: [['Peri Peri Combo', 1]] },
        ];
        for (const s of samples) {
          const lines = s.items
            .map(([n, q]) => {
              const p = byName.get(n);
              return p ? { id: p.id, quantity: q } : null;
            })
            .filter(Boolean);
          if (lines.length) shop.createOrder({ label: s.label, lines });
        }
      }
    }

    shop.db.exec('COMMIT');
  } catch (e) {
    shop.db.exec('ROLLBACK');
    throw e;
  }
  return { addedProducts, addedOffers, addedSales, totalProducts: shop.state().products.length };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const directory = process.env.DATA_DIR || 'data';
  await mkdir(directory, { recursive: true });
  const shop = ledger(path.join(directory, 'shop.sqlite'));
  try {
    const res = seedShop(shop);
    console.log(
      `Added ${res.addedProducts} menu items, ${res.addedOffers} offers, and ${res.addedSales} historical bills. Catalog contains ${res.totalProducts} items.`
    );
  } finally {
    shop.db.close();
  }
}
