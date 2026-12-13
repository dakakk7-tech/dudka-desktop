// PRINT_V1: печать чека и наклейки на заказ (обычный или термопринтер, через окно печати Windows)
import { esc, money, dt } from './core.js';

function printHtml(body, width) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentDocument;
  d.open();
  d.write(`<!doctype html><html><head><meta charset="utf-8"><style>
    @page{margin:4mm}body{font:12px/1.35 Arial,sans-serif;color:#000;width:${width};margin:0}
    h1{font-size:16px;margin:0 0 4px}table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}
    .r{text-align:right;white-space:nowrap}hr{border:0;border-top:1px dashed #000;margin:6px 0}.big{font-size:22px;font-weight:700}
  </style></head><body>${body}</body></html>`);
  d.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {} setTimeout(() => f.remove(), 4000); }, 250);
}

const lines = (o) => (o.items || []).map((it) => {
  const q = it.quantity ?? it.qty ?? 1, p = it.price ?? it.unitPrice ?? 0;
  return `<tr><td>${esc(it.name ?? it.title ?? it.productName ?? 'Товар')}<br>${q} × ${money(p)}</td><td class="r">${money(p * q)}</td></tr>`;
}).join('');

export function printReceipt(o) {
  printHtml(`<h1>Дудка Smoke</h1><div>Заказ №${o.number} · ${dt(o.createdAt)}</div><hr>
    <table>${lines(o)}</table><hr>
    <table><tr><td class="big">Итого</td><td class="r big">${money(o.total)}</td></tr></table>
    <div>Оплата: ${esc(o.paymentTitle || '')}</div><hr><div>Спасибо за покупку!</div>`, '72mm');
}

export function printLabel(o) {
  const addr = o.address ?? o.addressLine ?? o.deliveryAddress ?? '';
  const u = o.user || {};
  printHtml(`<div class="big">№${o.number}</div>
    <div>${o.deliveryType === 'PICKUP' ? 'САМОВЫВОЗ' : 'ДОСТАВКА'}</div><hr>
    <div><b>${esc(o.customerName || [u.firstName, u.lastName].filter(Boolean).join(' '))}</b></div>
    <div>${esc(o.phone || '')}</div><div>${esc(addr)}</div><hr>
    <div>${(o.items || []).reduce((s, it) => s + (it.quantity ?? it.qty ?? 1), 0)} поз. · ${money(o.total)} · ${esc(o.paymentTitle || '')}</div>`, '58mm');
}
