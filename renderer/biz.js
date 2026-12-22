// BIZ_V1: прибыль, план, сравнение городов, причины отмен и выгрузки в Excel
import { $, $$, api, esc, money, toast } from './core.js';
export const title = ['Бизнес', 'Чистая прибыль, план, города и выгрузки'];
const nowYm = () => new Date(Date.now() + 36e6).toISOString().slice(0, 7);
const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
const minus = (n) => (n ? '−' + money(n) : money(0));

export function mount(box) {
  let ym = nowYm(), alive = true;
  const row = (l, v, b) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:7px 0;${b ? 'border-top:1px solid var(--line);font-weight:700' : ''}"><span class="${b ? '' : 'muted'}">${l}</span><span>${v}</span></div>`;
  const bar = (p, c) => `<div style="height:8px;border-radius:8px;background:rgba(255,255,255,.08);overflow:hidden"><div style="height:100%;width:${Math.max(0, Math.min(100, p))}%;border-radius:8px;background:${c}"></div></div>`;
  const kpi = (cls, t, v, h) => `<div class="card kpi ${cls}"><div class="t">${t}</div><div class="n" style="font-size:28px">${v}</div><div class="hint">${h || ''}</div></div>`;
  async function load() {
    box.innerHTML = '<div class="spin" style="margin-top:60px"></div>';
    let d, c, x;
    try { [d, c, x] = await Promise.all([api('GET', '/admin/biz/month?ym=' + ym), api('GET', '/admin/biz/compare?ym=' + ym), api('GET', '/admin/biz/cancels?days=30')]); }
    catch (e) { if (alive) box.innerHTML = `<div class="card"><div class="empty"><div class="big">⛔</div>${esc(e.status === 404 ? 'Сначала обновите магазин на сервере' : e.message)}</div></div>`; return; }
    if (!alive) return;
    const s = d.cur, f = d.forecast, max = Math.max(1, ...c.items.map((i) => i.revenue));
    box.innerHTML = `<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px"><button class="btn" id="pv">‹</button><b style="min-width:150px;text-align:center;text-transform:capitalize">${esc(d.name)}</b><button class="btn" id="nx" ${ym >= nowYm() ? 'disabled' : ''}>›</button><span class="muted">${esc(d.cityName)}</span>
      <span style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-x="orders">Заказы в Excel</button><button class="btn" data-x="stock">Остатки в Excel</button><button class="btn" data-x="accounting">Бухгалтеру</button></span></div>
      <div class="grid g4">${kpi('', 'Выручка', money(s.revenue), `заказов: ${s.orders}`)}${kpi('blue', 'Чистая прибыль', money(s.profit), s.revenue > 0 ? Math.round((s.profit / s.revenue) * 100) + '% от выручки' : '')}${kpi('cy', 'План', d.plan ? Math.round((s.revenue / d.plan) * 100) + '%' : 'не задан', d.plan ? 'из ' + money(d.plan) : '')}${kpi('red', 'Прогноз', f && f.enough ? money(f.total) : '—', f ? (f.enough ? 'на конец месяца' : 'нужна неделя продаж') : 'только для текущего месяца')}</div>
      <div class="grid g2" style="margin-top:16px"><div class="card"><h3>Из чего прибыль</h3>${row('Выручка с доставкой', money(s.revenue))}${row('Закупка товара', minus(s.cost))}${row('Курьеры', minus(s.courier))}${row('Партнёры', minus(s.partners))}${row('Списания', minus(s.writeoff))}${d.kinds.map((k) => row(esc(k.category), minus(k.amount))).join('')}${s.fee ? row('Отчисления основателю', minus(s.fee)) : ''}${row('Чистая прибыль', money(s.profit), 1)}${s.unknownCost ? `<div class="muted" style="font-size:13px">У ${s.unknownCost} проданных шт. нет закупочной цены: прибыль завышена</div>` : ''}</div>
      <div class="card"><h3>Города</h3>${c.items.map((i) => `<div style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;margin-bottom:5px"><b>${esc(i.name)}</b><span>${money(i.revenue)}</span></div>${bar((i.revenue / max) * 100, 'linear-gradient(90deg,#d946ef,#22d3ee)')}<div class="muted" style="font-size:13px">прибыль ${money(i.profit)}, заказов ${i.orders}, средний чек ${money(i.avgCheck)}</div></div>`).join('')}<div class="muted" style="font-size:13px">Чтобы сравнить все города, выберите вверху «Все»</div></div></div>
      <div class="card" style="margin-top:16px"><h3>Почему отменяют, 30 дней: ${x.cancelled} из ${x.all}</h3>${x.items.map((i) => `<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;margin-bottom:4px"><span>${esc(i.reason)}</span><span>${i.count} · ${money(i.lost)}</span></div>${bar((i.count / x.cancelled) * 100, '#f43f5e')}</div>`).join('') || '<div class="empty">Отмен нет</div>'}</div>
      <div class="muted" style="font-size:13px;margin-top:12px">Файлы Excel бот присылает вам в личные сообщения Telegram. Расходы, план и остальные разделы — в «Управлении», плитка «Бизнес».</div>`;
    $('#pv', box).onclick = () => { ym = shift(ym, -1); load(); };
    $('#nx', box).onclick = () => { ym = shift(ym, 1); load(); };
    $$('[data-x]', box).forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      try { const r = await api('POST', '/admin/biz/export/' + b.dataset.x, { ym }); toast('Файл отправлен', `Строк: ${r.rows}. Откройте чат с ботом`); } catch (e) { toast('Не получилось', e.message, 'err'); }
      b.disabled = false;
    }));
  }
  load();
  return () => { alive = false; };
}
