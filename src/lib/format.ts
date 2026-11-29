import type { Product } from '../types';

export function money(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(paise / 100);
}

export function available(p: Product): number {
  return p.stock / (p.unit === 'kg' ? 1000 : 1);
}

export function formatQty(qty: number, unit: string): string {
  if (unit === 'kg') {
    return `${Number(qty.toFixed(3))} kg`;
  }
  return `${qty} ${unit}`;
}
