// PURCHASE_V1: раздел «Закупка» (только основатель): все товары, закупочная цена, продажи и прибыль
import { $, $$, api, esc, money, toast } from './core.js';

export const title = ['Закупка', 'Все товары: закупочная цена, продажи и прибыль'];

const PERIODS = [[7, '7 дней'], [30, '30 дней'], [90, '90 дней'], [365, 'Год']];
const COLS = 'minmax(220px,2fr) 70px 90px 120px 70px 80px 110px 110px';

export function mount(box) {
  let days = +localStorage.getItem('dudka-pu-days') || 30, q = '', onlyNoCost = false, data = null;
  box.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap">
      <div class="chips" id="pper"></div>
      <input class="input" id="pq" placeholder="Поиск по названию или артикулу" style="max-width:300px">
      <button class="chip" id="pnc">Без закупки</button>
    </div>
    <div id="pkpi"></div><div id="plist"><div class="spin" style="margin-top:60px"></div></div>`;

  const per = () => {
    $('#pper', box).innerHTML = PERIODS.map(([d, n]) => `<button class="chip ${d === days ? 'on' : ''}" data-d="${d}">${n}</button>`).join('');
    $$('[data-d]', box).forEach((b) => (b.onclick = () => { days = +b.dataset.d; localStorage.setItem('dudka-pu-days', days); per(); load(); }));
  };

  const rows = () => {
    if (!data) return [];
    const s = q.trim().toLowerCase();
    return data.products.filter((p) => (!onlyNoCost || p.costPrice == null) && (!s || (p.name + ' ' + p.brand + ' ' + p.sku).toLowerCase().includes(s)));
  };

  function draw() {
    if (!data) return;
    const t = data.totals;
    $('#pkpi', box).innerHTML = `<div class="grid g4" style="margin-bottom:16px">
      <div class="card kpi"><div class="t">Выручка</div><div class="n" style="font-size:28px">${money(t.revenue)}</div><div class="hint">за ${data.days} дн.</div></div>
      <div class="card kpi blue"><div class="t">Прибыль</div><div class="n" style="font-size:28px">${money(t.profit)}</div><div class="hint">по товарам с закупкой</div></div>
      <div class="card kpi ${t.withoutCost ? 'warn' : ''}"><div class="t">Без закупки</div><div class="n" style="font-size:28px">${t.withoutCost}</div><div class="hint">товаров без цены закупки</div></div>
      <div class="card kpi cy"><div class="t">Остатки по закупке</div><div class="n" style="font-size:28px">${money(t.stockValue)}</div><div class="hint">сколько стоит склад</div></div></div>`;
    const list = rows();
    $('#plist', box).innerHTML = `<div class="card" style="padding:0;overflow:auto">
      <div style="display:grid;grid-template-columns:${COLS};gap:10px;padding:12px 16px;font-size:12px;color:var(--muted);font-weight:700;border-bottom:1px solid var(--line)">
        <span>Товар</span><span>Остаток</span><span>Цена</span><span>Закупка, ₽</span><span>Маржа</span><span>Продано</span><span>Выручка</span><span>Прибыль</span></div>
      ${list.length ? list.map((p) => `<div style="display:grid;grid-template-columns:${COLS};gap:10px;align-items:center;padding:9px 16px;border-bottom:1px solid var(--line);font-size:13px">
        <span><b>${esc(p.name)}</b><br><small class="muted">${esc(p.brand)} · ${esc(p.sku)}</small></span>
        <span style="${p.stock <= 0 ? 'color:#f87171' : ''}">${p.stock}</span>
        <span>${money(p.price)}</span>
        <span><input class="input" data-id="${esc(p.id)}" type="number" min="0" value="${p.costPrice ?? ''}" placeholder="не задана" style="padding:6px 9px"></span>
        <span style="color:${p.margin == null ? 'var(--dim)' : p.margin < 15 ? '#fbbf24' : 'inherit'}">${p.margin == null ? '—' : p.margin + '%'}</span>
        <span>${p.sold}</span><span>${money(p.revenue)}</span>
        <span>${p.profit == null ? '<small class="muted">нет закупки</small>' : '<b>' + money(p.profit) + '</b>'}</span></div>`).join('') : '<div class="empty" style="padding:30px">Ничего не найдено</div>'}</div>`;
    $$('input[data-id]', box).forEach((inp) => {
      const save = async () => {
        const row = data.products.find((x) => x.id === inp.dataset.id);
        const v = inp.value === '' ? null : Math.round(Number(inp.value));
        if (!row || v === row.costPrice) return;
        try {
          const r = await api('PUT', '/admin/purchasing/' + encodeURIComponent(inp.dataset.id), { costPrice: v });
          if (r && r.ok === false) throw new Error(r.error || 'Не вышло');
          toast('Закупка сохранена', row.name);
          await load();
        } catch (e) { toast('Ошибка', e.message, 'warn'); }
      };
      inp.addEventListener('change', save);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
    });
  }

  async function load() {
    try { data = await api('GET', '/admin/purchasing?days=' + days); }
    catch (e) { $('#plist', box).innerHTML = `<div class="card"><div class="empty"><div class="big">⛔</div>${esc(e.message)}</div></div>`; return; }
    draw();
  }

  per();
  $('#pq', box).oninput = (e) => { q = e.target.value; draw(); $('#pq', box).focus(); };
  $('#pnc', box).onclick = (e) => { onlyNoCost = !onlyNoCost; e.currentTarget.classList.toggle('on', onlyNoCost); draw(); };
  load();
  return () => {};
}
