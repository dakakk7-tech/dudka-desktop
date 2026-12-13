// ECHECK_V1: всплывающее окно с электронным чеком для сотрудников (новый заказ и выдача заказа)
import { $, api, toast } from './core.js';
import { receiptBody, printReceipt, printLabel } from './print.js';

export const echeckOn = () => { try { return localStorage.getItem('dudka-echeck') !== '0'; } catch (e) { return true; } };
export const setEcheck = (v) => { try { localStorage.setItem('dudka-echeck', v ? '1' : '0'); } catch (e) {} };

const queue = [];
let busy = false;

export function showReceipt(id, kind) {
  if (!echeckOn() || !id) return;
  queue.push({ id, kind });
  pump();
}

async function pump() {
  if (busy || !queue.length) return;
  busy = true;
  const { id, kind } = queue.shift();
  let o;
  try { o = await api('GET', '/admin/orders/' + encodeURIComponent(id)); } catch (e) { busy = false; pump(); return; }
  try { window.dudka.attention(); } catch (e) {}
  const ov = document.createElement('div');
  ov.className = 'overlay';
  const title = kind === 'done' ? '✅ Заказ выдан' : '🆕 Новый заказ';
  ov.innerHTML = `<div class="card modal echeck"><div class="eh"><h2>${title} №${o.number}</h2><button class="btn sm" id="ecx">Закрыть</button></div>
    <div class="paper">${receiptBody(o)}</div>
    <div class="ef"><button class="btn primary" id="ecp">Печать чека</button><button class="btn" id="ecl">Наклейка</button>${queue.length ? `<span class="muted">Ещё в очереди: ${queue.length}</span>` : ''}</div></div>`;
  document.body.appendChild(ov);
  const close = () => { document.removeEventListener('keydown', esc); ov.remove(); busy = false; pump(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc);
  $('#ecx', ov).onclick = close;
  $('#ecp', ov).onclick = () => printReceipt(o);
  $('#ecl', ov).onclick = () => printLabel(o, false);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
}
