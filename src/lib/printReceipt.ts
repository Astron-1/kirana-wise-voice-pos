import { money } from './format';
import type { Product, SaleRecord } from '../types';

export function printReceipt(sale: SaleRecord, products: Product[]) {
  const rows = sale.lines
    .map((l) => {
      const p = products.find((prod) => prod.id === l.id);
      const rate = l.unitPrice ?? p?.price ?? 0;
      const lineTotal = Math.round(rate * l.quantity);
      return `
        <tr>
          <td style="padding:6px 0;border-bottom:1px dashed #d6d3d1;">
            <div style="font-weight:600;">${escapeHtml(p?.name || l.id)}</div>
            <div style="font-size:11px;color:#57534e;">${l.quantity} ${escapeHtml(p?.unit || '')} × ${escapeHtml(money(rate))}</div>
          </td>
          <td style="padding:6px 0;border-bottom:1px dashed #d6d3d1;text-align:right;font-weight:600;white-space:nowrap;">
            ${escapeHtml(money(lineTotal))}
          </td>
        </tr>`;
    })
    .join('');

  const discountRow = sale.discount
    ? `<tr><td style="padding:6px 0;color:#065f46;">Discount</td><td style="padding:6px 0;text-align:right;color:#065f46;">-${escapeHtml(money(sale.discount))}</td></tr>`
    : '';

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Kirana Wise Receipt #${escapeHtml(sale.id.slice(-8))}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #1c1917; margin: 0; padding: 24px; background: #fff; }
    .receipt { max-width: 340px; margin: 0 auto; border: 1px solid #e7e5e4; border-radius: 12px; padding: 20px; }
    .header { text-align: center; border-bottom: 2px solid #064e3b; padding-bottom: 12px; margin-bottom: 12px; }
    .header h1 { margin: 0; font-size: 20px; color: #064e3b; letter-spacing: -0.5px; }
    .meta { font-size: 12px; color: #57534e; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .total-row td { padding-top: 10px; font-size: 16px; font-weight: 700; border-top: 2px solid #1c1917; }
    .footer { text-align: center; margin-top: 16px; font-size: 11px; color: #78716c; }
    @media print { body { padding: 0; } .receipt { border: none; max-width: 100%; } }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="header">
      <h1>Kirana Wise</h1>
      <div class="meta">Receipt #${escapeHtml(sale.id.slice(-8))} · ${escapeHtml(sale.day)}</div>
    </div>
    <table>
      <tbody>
        ${rows}
        ${discountRow}
        <tr class="total-row">
          <td>Total Paid</td>
          <td style="text-align:right;">${escapeHtml(money(sale.total))}</td>
        </tr>
      </tbody>
    </table>
    <div class="footer">Thank you for shopping with Kirana Wise!</div>
  </div>
  <script>window.onload = () => { window.focus(); window.print(); };</script>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=420,height=640');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  } else {
    window.print();
  }
}

function escapeHtml(s: string) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
