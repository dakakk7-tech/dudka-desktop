import { $, $$, api, esc, money, every, state } from './core.js';
import { bars, donut, compact } from './charts.js';

export const title = ['Аналитика', 'Выручка, заказы, клиенты и товары'];

const DAY = 86400000;
const PERIODS = [[1, 'Сутки'], [7, '7 дней'], [30, '30 дней'], [90, '90 дней'], [365, 'Год']];
const ST = { NEW: ['Новые', '#fbbf24'], ACCEPTED: ['Приняты', '#60a5fa'], ASSEMBLING: ['Сборка', '#a78bfa'], SHIPPED: ['Отгружены', '#22d3ee'], COMPLETED: ['Выданы', '#d946ef'], CANCELLED: ['Отменены', '#f87171'] };

const delta = (cur, prev) => {
  if (!prev) return cur ? '<span class="dl up">новое</span>' : '';
  const p = Math.round(((cur - prev) / prev) * 100);
  return `<span class="dl ${p >= 0 ? 'up' : 'down'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}%</span>`;
};

export function mount(box) {
  let days = +localStorage.getItem('dudka-an-days') || 30, metric = 'revenue';
  box.innerHTML = `<div style="display:flex;align-items:center;gap:12px;margin-bottom:16px"><div class="chips" id="per"></div><span class="muted" id="rng"></span></div><div id="body"><div class="spin" style="margin-top:60px"></div></div>`;

  const per = () => {
    $('#per', box).innerHTML = PERIODS.map(([d, n]) => `<button class="chip ${d === days ? 'on' : ''}" data-d="${d}">${n}</button>`).join('');
    $$('[data-d]', box).forEach((b) => (b.onclick = () => { days = +b.dataset.d; localStorage.setItem('dudka-an-days', days); per(); load(); }));
  };

  async function load() {
    const body = $('#body', box);
    const now = Date.now();
    const prevFrom = new Date(now - 2 * days * DAY).toISOString().slice(0, 10);
    const prevTo = new Date(now - days * DAY - DAY).toISOString().slice(0, 10);
    let a, p = null;
    try {
      a = await api('GET', '/admin/analytics?days=' + days);
      p = await api('GET', `/admin/analytics?from=${prevFrom}&to=${prevTo}`).catch(() => null);
    } catch (e) { body.innerHTML = `<div class="card"><div class="empty"><div class="big">⛔</div>${esc(e.message)}</div></div>`; return; }
    let pr = null; // PROFIT_V1: прибыль видит только основатель
    if (['FOUNDER', 'COOWNER'].includes(state.role)) pr = await api('GET', '/admin/analytics/profit?days=' + days).catch(() => null);
    $('#rng', box).textContent = `${new Date(a.period.from).toLocaleDateString('ru-RU')} — ${new Date(a.period.to).toLocaleDateString('ru-RU')}`;
    const rep = a.buyers ? Math.round((a.repeatBuyers / a.buyers) * 100) : 0;
    const k = (cls, t, v, d, h) => `<div class="card kpi ${cls}"><div class="t">${t}</div><div class="n" style="font-size:30px">${v}</div><div class="hint">${d || ''} ${h || ''}</div></div>`;
    const total = Object.values(a.byStatus).reduce((x, y) => x + y, 0);
    const tops = a.topProducts, topMax = Math.max(1, ...tops.map((t) => t.revenue));
    body.innerHTML = `
      <div class="grid g4">
        ${k('', 'Выручка', money(a.revenue), p ? delta(a.revenue, p.revenue) : '', p ? 'к прошлому периоду' : '')}
        ${k('blue', 'Заказы', a.orders, p ? delta(a.orders, p.orders) : '', p ? 'к прошлому периоду' : '')}
        ${k('cy', 'Средний чек', money(a.avgCheck), p ? delta(a.avgCheck, p.avgCheck) : '', '')}
        ${k('red', 'Отменено', a.cancelled, a.orders + a.cancelled ? Math.round((a.cancelled / (a.orders + a.cancelled)) * 100) + '% от всех' : '', '')}
      </div>
      ${pr ? `<div class="card" style="margin-top:16px"><h3>Прибыль</h3><div class="grid g4">${k('blue', 'Прибыль', money(pr.profit), pr.marginPct + '% маржа', '')}${k('', 'Закупка товара', money(pr.cost), '', '')}${k('cy', 'Выплаты курьерам', money(pr.fees), '', '')}${k('', 'Выручка', money(pr.revenue), '', '')}</div>${pr.unknownUnits ? `<div class="hint" style="margin-top:10px">У ${pr.unknownUnits} из ${pr.units} проданных шт. не указана закупка, прибыль завышена. Заполните в разделе «Закупка».</div>` : ''}</div>` : ''}
      <div class="card" style="margin-top:16px"><div style="display:flex;align-items:center;margin-bottom:6px"><h3 style="margin:0">По дням</h3>
        <div class="chips" style="margin-left:auto"><button class="chip ${metric === 'revenue' ? 'on' : ''}" data-m="revenue">Выручка</button><button class="chip ${metric === 'orders' ? 'on' : ''}" data-m="orders">Заказы</button></div></div><div id="chart"></div></div>
      <div class="grid" style="margin-top:16px;grid-template-columns:1.3fr 1fr">
        <div class="card"><h3>Топ товаров</h3>${tops.length ? tops.map((t, i) => `<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:10px"><span>${i + 1}. ${esc(t.name)}</span><b>${money(t.revenue)}</b></div>
          <div style="height:6px;border-radius:6px;background:#17212c;margin-top:5px"><div style="height:100%;width:${Math.round((t.revenue / topMax) * 100)}%;border-radius:6px;background:linear-gradient(90deg,#d946ef,#22d3ee)"></div></div><div class="dim" style="font-size:12px;margin-top:3px">${t.quantity} шт.</div></div>`).join('') : '<div class="empty">Продаж за период нет</div>'}</div>
        <div style="display:grid;gap:16px;align-content:start">
          <div class="card"><h3>Статусы заказов</h3><div style="display:flex;align-items:center;gap:18px">${donut(Object.entries(ST).map(([s, [, c]]) => ({ value: a.byStatus[s] || 0, color: c })), total)}
            <div style="display:grid;gap:6px;flex:1">${Object.entries(ST).map(([s, [n, c]]) => `<div style="display:flex;gap:8px;align-items:center"><i style="width:10px;height:10px;border-radius:50%;background:${c}"></i><span class="muted">${n}</span><b style="margin-left:auto">${a.byStatus[s] || 0}</b></div>`).join('')}</div></div></div>
          <div class="card"><h3>Клиенты</h3><div class="kv" style="grid-template-columns:1fr auto"><div class="k">Новых клиентов</div><div class="v"><b>${a.newCustomers}</b></div>
            <div class="k">Покупали</div><div class="v"><b>${a.buyers}</b></div><div class="k">Вернулись снова</div><div class="v"><b>${a.repeatBuyers}</b> <span class="dim">(${rep}%)</span></div></div></div></div></div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h3>Скидки и бонусы</h3><div class="kv" style="grid-template-columns:1fr auto"><div class="k">Скидок выдано</div><div class="v"><b>${money(a.discounts)}</b></div>
          <div class="k">Оплачено бонусами</div><div class="v"><b>${money(a.bonusPaid)}</b></div><div class="k">Бонусов начислено</div><div class="v"><b>${compact(a.bonusAccrued)}</b></div><div class="k">Бонусов потрачено</div><div class="v"><b>${compact(a.bonusSpent)}</b></div></div></div>
        <div class="card"><h3>Промокоды</h3>${a.promoUsage.length ? a.promoUsage.map((x) => `<div style="display:flex;gap:10px;padding:6px 0;border-bottom:1px solid var(--line)"><b class="mono">${esc(x.code)}</b><span class="muted">${x.uses} исп.</span><span style="margin-left:auto">${money(x.discount)}</span></div>`).join('') : '<div class="empty">Промокоды не использовались</div>'}</div></div>`;
    const draw = () => {
      const fmt = metric === 'revenue' ? (s) => `Выручка: <b>${money(s.revenue)}</b><br>Заказов: ${s.orders}` : (s) => `Заказов: <b>${s.orders}</b><br>Выручка: ${money(s.revenue)}`;
      bars($('#chart', body), a.series, metric, fmt);
    };
    draw();
    $$('[data-m]', body).forEach((b) => (b.onclick = () => { metric = b.dataset.m; $$('[data-m]', body).forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
  }
  per(); load();
  const stop = every(60000, async () => { if (!document.hidden) await load(); });
  return () => stop();
}
