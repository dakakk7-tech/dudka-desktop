import { $, api, esc, money, every, toast, state } from './core.js';

export const title = ['Выплаты курьерам', 'Сколько заработали, сколько выдали и сколько ещё должны'];

const hm = (d) => { if (!d) return '—'; const x = new Date(d); return x.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ' ' + x.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); };
const mins = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)) + ' мин' : '—');

export function mount(box) {
  const boss = state.role === 'FOUNDER';
  box.innerHTML = '<div id="pbody"><div class="spin" style="margin-top:60px"></div></div>';
  let editing = false;

  async function load() {
    if (editing) return;
    let d, t, cs = null;
    try { [d, t, cs] = await Promise.all([api('GET', '/admin/courier-pay'), api('GET', '/admin/courier-trips'), api('GET', '/admin/courier-cash').catch(() => null)]); }
    catch (e) { $('#pbody', box).innerHTML = `<div class="card"><div class="empty"><div class="big">⛔</div>${esc(e.message)}</div></div>`; return; }
    const owedAll = d.couriers.reduce((s, c) => s + c.owed, 0);
    // CASH_V1: наличные у курьеров: собрано, сдано, на руках
    const cashAll = cs ? cs.couriers.reduce((s, c) => s + c.held, 0) : 0;
    const cashHtml = cs ? `<div class="card" style="margin-bottom:16px"><h3>Наличные у курьеров</h3><div class="muted" style="margin-bottom:6px">Должны сдать: <b>${money(cashAll)}</b>. Считаем заказы с оплатой наличными с момента запуска.</div>${cs.couriers.length ? cs.couriers.map((c) => `<div class="row" style="display:flex;gap:12px;align-items:center;padding:10px 0;border-top:1px solid var(--line)"><b style="min-width:150px">${esc(c.name)}</b><span class="muted">собрал ${money(c.collected)} · сдал ${money(c.handed)}</span><span style="margin-left:auto;color:${c.held > 0 ? '#fbbf24' : 'var(--dim)'}">на руках <b>${money(c.held)}</b></span><input class="input" data-ca="${c.id}" type="number" value="${c.held > 0 ? c.held : ''}" placeholder="сумма ₽" style="max-width:110px"><button class="btn primary sm" data-cash="${c.id}">Сдал</button></div>`).join('') : '<div class="empty" style="padding:14px">Пока нет доставленных заказов с оплатой наличными</div>'}</div>` : '';
    const ctl = boss ? `
      <div class="card" style="margin-bottom:16px"><h3>Ставка за доставку</h3>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <input class="input" id="bf" type="number" min="0" style="max-width:160px" value="${d.baseFee}"><span class="muted">₽ за один заказ (общая)</span>
          <button class="btn primary sm" id="bfs">Сохранить</button></div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px">
          <input class="input" id="on" type="number" placeholder="№ заказа" style="max-width:130px">
          <input class="input" id="of" type="number" min="0" placeholder="сумма" style="max-width:130px">
          <button class="btn sm" id="ofs">Своя сумма за заказ</button>
          <button class="btn sm" id="ofr">Вернуть общую</button></div></div>` : '';
    $('#pbody', box).innerHTML = `
      <div class="grid g4" style="margin-bottom:16px">
        <div class="kpi"><small>Ставка сейчас</small><b>${money(d.baseFee)}</b></div>
        <div class="kpi ${owedAll > 0 ? 'warn' : ''}"><small>Мы должны курьерам</small><b>${money(owedAll)}</b></div>
        <div class="kpi"><small>Выдано всего</small><b>${money(d.couriers.reduce((s, c) => s + c.paid, 0))}</b></div>
        <div class="kpi"><small>Доставок</small><b>${d.couriers.reduce((s, c) => s + c.deliveries, 0)}</b></div></div>
      ${ctl}
      <div class="card" style="margin-bottom:16px"><h3>Курьеры</h3>
        ${d.couriers.length ? d.couriers.map((c) => `<div class="row" style="display:flex;gap:12px;align-items:center;padding:10px 0;border-top:1px solid var(--line)">
          <b style="min-width:150px">${esc(c.name)}</b><span class="muted">доставок: ${c.deliveries}</span>
          <span style="margin-left:auto">заработал <b>${money(c.earned)}</b></span><span>выдано <b>${money(c.paid)}</b></span>
          <span style="min-width:150px;text-align:right;color:${c.owed > 0 ? '#fbbf24' : 'var(--dim)'}">должны <b>${money(c.owed)}</b></span>
          ${boss ? `<input class="input" data-pa="${c.id}" type="number" placeholder="выдать ₽" style="max-width:110px"><button class="btn primary sm" data-pay="${c.id}">Выдал</button>` : ''}</div>`).join('') : '<div class="muted">Курьеров пока нет</div>'}</div>
      ${cashHtml}
      <div class="card" style="margin-bottom:16px"><h3>Выдачи</h3>
        ${d.payouts.length ? d.payouts.slice(0, 15).map((p) => { const c = d.couriers.find((x) => x.id === p.courierId); return `<div style="display:flex;gap:12px;padding:6px 0;border-top:1px solid var(--line)"><span class="muted" style="min-width:110px">${hm(p.at)}</span><span>${esc(c ? c.name : 'курьер')}</span><b style="margin-left:auto">${money(p.amount)}</b><span class="muted">${esc(p.note || '')}</span></div>`; }).join('') : '<div class="muted">Выдач пока не было</div>'}</div>
      <div class="card"><h3>Поездки: время по каждому заказу</h3>
        <div style="display:grid;grid-template-columns:70px 1.1fr 1fr 1fr 1fr 1fr 90px;gap:8px;font-size:13px">
          <b class="muted">Заказ</b><b class="muted">Курьер</b><b class="muted">Взял</b><b class="muted">Выехал</b><b class="muted">На месте</b><b class="muted">Завершил</b><b class="muted" style="text-align:right">Оплата</b>
          ${t.trips.map((x) => `<span>№${x.number}</span><span>${esc(x.courier)}</span><span>${hm(x.takenAt)}</span><span>${hm(x.startedAt)}</span><span>${hm(x.arrivedAt)}</span><span>${hm(x.deliveredAt)}${x.deliveredAt && x.takenAt ? `<small class="muted"> · ${mins(x.takenAt, x.deliveredAt)}</small>` : ''}</span><span style="text-align:right">${x.fee == null ? '—' : money(x.fee)}</span>`).join('')}</div></div>`;
    const lock = (el) => { el.addEventListener('focus', () => { editing = true; }); el.addEventListener('blur', () => { editing = false; }); };
    box.querySelectorAll('input').forEach(lock);
    const act = async (fn, ok) => { try { const r = await fn(); if (r && r.ok === false) throw new Error(r.error || 'Не вышло'); toast(ok); editing = false; load(); } catch (e) { toast('Ошибка', e.message, 'warn'); } };
    box.querySelectorAll('[data-cash]').forEach((b) => (b.onclick = () => {
      const id = b.dataset.cash, v = Number(box.querySelector(`[data-ca="${id}"]`).value);
      if (!v) { toast('Укажите сумму', '', 'warn'); return; }
      act(() => api('POST', '/admin/courier-cash', { courierId: id, amount: v }), 'Сдача наличных записана');
    }));
    if (boss) {
      $('#bfs', box).onclick = () => act(() => api('PUT', '/admin/courier-pay/base', { fee: Number($('#bf', box).value) }), 'Ставка сохранена');
      $('#ofs', box).onclick = () => act(() => api('PUT', '/admin/courier-pay/order/' + Number($('#on', box).value), { fee: Number($('#of', box).value) }), 'Сумма за заказ сохранена');
      $('#ofr', box).onclick = () => act(() => api('PUT', '/admin/courier-pay/order/' + Number($('#on', box).value), { fee: null }), 'Вернул общую ставку');
      box.querySelectorAll('[data-pay]').forEach((b) => (b.onclick = () => {
        const id = b.dataset.pay, v = Number(box.querySelector(`[data-pa="${id}"]`).value);
        if (!v) { toast('Укажите сумму', '', 'warn'); return; }
        act(() => api('POST', '/admin/courier-payouts', { courierId: id, amount: v }), 'Выдача записана');
      }));
    }
  }
  load();
  const stop = every(15000, load);
  return () => stop();
}
