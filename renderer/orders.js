import { printReceipt, printLabel } from './print.js'; // PRINT_V1
import { smart, $, $$, api, esc, money, dt, ago, every, on, toast, state, STATUS_NAME, NEXT } from './core.js';

export const title = ['Заказы', 'Живая лента, статусы и состав'];

// SLOTUI_V1: интервал доставки или самовывоза лежит в начале комментария заказа («⏰ Доставка: Сегодня 09.12, 21:00–22:00»)
const slotOf = (c) => { const m = /⏰\s*(?:Доставка|Самовывоз):\s*([^\n]+)/.exec(c || ''); return m ? m[1].trim() : ''; };
const restOf = (c) => String(c || '').replace(/⏰[^\n]*\n?/, '').trim();
const slotTag = (c) => (slotOf(c) ? ` · <b style="color:#ffb020">⏰ ${esc(slotOf(c))}</b>` : '');

const FILTERS = [['ACTIVE', 'Активные'], ['NEW', 'Новые'], ['ACCEPTED', 'Принятые'], ['ASSEMBLING', 'Сборка'], ['SHIPPED', 'Отгружены'], ['COMPLETED', 'Выданы'], ['CANCELLED', 'Отменены']];
const KNOWN = new Set(['id', 'number', 'status', 'statusLabel', 'items', 'user', 'history', 'store', 'paymentTitle', 'promoCode', 'customerName', 'phone', 'total', 'createdAt', 'updatedAt', 'deliveryType', 'userId', 'trackUrl']);

export function mount(box, nav, arg) {
  let filter = 'ACTIVE', page = 1, q = '', sel = arg || null, list = null, detail = null;
  box.style.padding = '0 28px 24px';
  box.innerHTML = `<div class="split">
    <div class="pane card" style="padding:14px"><input class="input" id="q" placeholder="Поиск: номер, имя, телефон, @ник">
      <div class="chips" id="chips" style="margin:12px 0"></div><div class="scroll" id="list"></div><div class="pager" id="pager"></div></div>
    <div class="pane card" style="padding:20px" id="det"><div class="empty"><div class="big">☰</div>Выберите заказ слева</div></div></div>`;

  const chips = () => {
    const c = state.counts;
    const act = (c.NEW || 0) + (c.ACCEPTED || 0) + (c.ASSEMBLING || 0) + (c.SHIPPED || 0);
    $('#chips', box).innerHTML = FILTERS.map(([k, n]) => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${n}<i>${k === 'ACTIVE' ? act : c[k] ?? 0}</i></button>`).join('');
    $$('[data-f]', box).forEach((b) => (b.onclick = () => { filter = b.dataset.f; page = 1; chips(); load(); }));
  };

  async function load() {
    const p = new URLSearchParams({ status: filter, page: String(page) });
    if (q) p.set('q', q);
    try { list = await api('GET', '/admin/orders?' + p); } catch (e) { $('#list', box).innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    drawList();
  }
  function drawList() {
    const el = smart($('#list', box));
    el.innerHTML = list.items.length ? list.items.map((o, i) => `<div class="row ${o.id === sel ? 'on' : ''}" data-id="${esc(o.id)}" style="animation-delay:${i * 15}ms">
      ${o.status === 'NEW' ? '<span class="new-dot"></span>' : ''}
      <div class="main"><div class="l1">№${o.number} <span class="pill s-${o.status}">${esc(o.statusLabel || STATUS_NAME[o.status])}</span></div>
      <div class="l2">${esc(o.customerName || o.user?.username || '')} · ${o.deliveryType === 'PICKUP' ? 'самовывоз' : 'доставка'} · ${o._count?.items ?? ''} поз.${slotTag(o.comment)}</div></div>
      <div class="end"><b>${money(o.total)}</b><small>${ago(o.createdAt)}</small></div></div>`).join('') : '<div class="empty"><div class="big">∅</div>Ничего не найдено</div>';
    $$('.row', el).forEach((r) => (r.onclick = () => select(r.dataset.id)));
    $('#pager', box).innerHTML = list.pages > 1 ? `<button class="btn sm" id="pp" ${page <= 1 ? 'disabled' : ''}>←</button><span>${page} из ${list.pages}</span><button class="btn sm" id="pn" ${page >= list.pages ? 'disabled' : ''}>→</button>` : `<span>Всего: ${list.total}</span><span></span>`;
    const pp = $('#pp', box), pn = $('#pn', box);
    if (pp) pp.onclick = () => { page--; load(); };
    if (pn) pn.onclick = () => { page++; load(); };
  }

  async function select(id) {
    sel = id; drawList();
    $('#det', box).innerHTML = '<div class="spin"></div>';
    try { detail = await api('GET', '/admin/orders/' + encodeURIComponent(id)); } catch (e) { $('#det', box).innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    drawDetail();
  }

  function drawDetail() {
    const o = detail, u = o.user || {};
    const next = NEXT[o.status];
    const items = (o.items || []).map((it) => {
      const name = it.name ?? it.title ?? it.productName ?? 'Товар';
      const qty = it.quantity ?? it.qty ?? 1;
      const price = it.price ?? it.unitPrice ?? 0;
      return `<tr><td>${esc(name)}${it.variantName || it.variant ? `<div class="dim">${esc(it.variantName || it.variant)}</div>` : ''}</td><td class="r">${qty}</td><td class="r">${money(price)}</td><td class="r">${money(price * qty)}</td></tr>`;
    }).join('');
    const extra = Object.entries(o).filter(([k, v]) => !KNOWN.has(k) && v !== null && v !== '' && typeof v !== 'object');
    const addr = o.address ?? o.addressLine ?? o.deliveryAddress ?? (o.deliveryType === 'PICKUP' ? o.store?.address : null);
    const kv = (rows) => `<div class="kv">${rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `<div class="k">${k}</div><div class="v">${v}</div>`).join('')}</div>`;
    $('#det', box).innerHTML = `<div style="overflow:auto;height:100%;padding-right:6px">
      <div class="dhead"><h2>Заказ №${o.number}</h2><span class="pill s-${o.status}">${esc(o.statusLabel || STATUS_NAME[o.status])}</span><span class="muted">${dt(o.createdAt)}</span>
        <div style="margin-left:auto;display:flex;gap:8px">
          <button class="btn" id="prc" title="Печать чека">Чек</button><button class="btn" id="prl" title="Печать наклейки">Наклейка</button>
          ${next ? `<button class="btn primary" id="adv">${next[1]}</button>` : ''}
          ${o.status !== 'COMPLETED' && o.status !== 'CANCELLED' ? '<button class="btn danger" id="cnl">Отменить</button>' : ''}</div></div>
      <div class="grid g2">
        <div class="card"><h3>Клиент</h3>${kv([
          ['Имя', esc(o.customerName || [u.firstName, u.lastName].filter(Boolean).join(' '))],
          ['Телефон', o.phone ? esc(o.phone) + ` <button class="btn cp" data-cp="${esc(o.phone)}" style="padding:2px 8px;margin-left:6px">Копировать</button>` : ''], ['Telegram', u.username ? '@' + esc(u.username) : ''],
          ['Уровень', u.loyaltyLevel ? esc(u.loyaltyLevel) : ''], ['Заказов всего', u._count?.orders ?? ''],
          ['Паспорт', u.idVerifiedAt ? 'подтверждён' : 'не подтверждён']])}</div>
        <div class="card"><h3>Получение и оплата</h3>${kv([
          ['Способ', o.deliveryType === 'PICKUP' ? 'Самовывоз' : 'Доставка'], ['Время', slotOf(o.comment) ? `<b style="color:#ffb020">⏰ ${esc(slotOf(o.comment))}</b>` : ''], ['Адрес', addr ? esc(addr) + ` <button class="btn cp" data-cp="${esc(addr)}" style="padding:2px 8px;margin-left:6px">Копировать</button>` : ''],
          ['Точка', o.store ? esc(o.store.title || o.store.name || '') : ''], ['Оплата', esc(o.paymentTitle || '')],
          ['Промокод', o.promoCode?.code ? esc(o.promoCode.code) : ''], ['Комментарий', restOf(o.comment) ? esc(restOf(o.comment)) : ''],
          ['Назначен', o.assignedName ? esc(o.assignedName) : '']])}</div></div>
      ${o.deliveryType === 'DELIVERY' && o.status !== 'COMPLETED' && o.status !== 'CANCELLED' ? `<div class="card" style="margin-top:16px"><h3>Внешняя доставка (Яндекс и др.)</h3>
        <div class="muted" style="margin-bottom:10px">Вызвали доставку сами? Вставьте ссылку на отслеживание: клиент получит её в боте и кнопкой в заказе.</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><input class="input" id="trk" style="flex:1;min-width:220px" placeholder="https://..." value="${esc(o.trackUrl || '')}">
          <button class="btn primary" id="trkgo">Отправить клиенту</button>${o.trackUrl ? '<button class="btn" id="trkdel">Убрать</button>' : ''}</div>
        ${o.trackUrl ? '<div class="muted" style="margin-top:8px">Ссылка уже у клиента.</div>' : ''}</div>` : ''}
      <div class="card" style="margin-top:16px"><h3>Состав заказа</h3>
        <table class="items"><tr><th>Товар</th><th class="r">Кол.</th><th class="r">Цена</th><th class="r">Сумма</th></tr>${items || '<tr><td colspan="4" class="muted">Нет данных</td></tr>'}</table>
        <div style="text-align:right;font-size:20px;font-weight:800;margin-top:12px">Итого: ${money(o.total)}</div></div>
      <div class="card" style="margin-top:16px"><h3>История</h3><div class="tl">${(o.history || []).map((h) => `<div class="ev"><b>${esc(h.label || STATUS_NAME[h.status] || h.status)}</b>
        <div><small>${dt(h.at)}${h.by ? ' · ' + esc(h.by) : ''}${h.source ? ' · ' + esc(h.source) : ''}</small></div>${h.note ? `<div class="muted">${esc(h.note)}</div>` : ''}</div>`).join('') || '<span class="muted">Пока пусто</span>'}</div></div>
      ${extra.length ? `<details style="margin-top:12px"><summary>Все поля заказа</summary>${kv(extra.map(([k, v]) => [esc(k), esc(String(v))]))}</details>` : ''}</div>`;
    box.querySelectorAll('.cp').forEach((b) => {
      b.onclick = async () => {
        const v = b.getAttribute('data-cp') || '';
        try { await navigator.clipboard.writeText(v); } catch (e) {
          const ta = document.createElement('textarea'); ta.value = v; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e2) {} ta.remove();
        }
        toast('Скопировано', v);
      };
    });
    $('#prc', box).onclick = () => printReceipt(detail);
    $('#prl', box).onclick = () => printLabel(detail);
    const adv = $('#adv', box), cnl = $('#cnl', box);
    if (adv) adv.onclick = () => setStatus(next[0], adv);
    if (cnl) cnl.onclick = () => { if (confirm(`Отменить заказ №${o.number}?`)) setStatus('CANCELLED', cnl); };
    // TRACK_V1
    const tgo = $('#trkgo', box), tdel = $('#trkdel', box);
    const sendTrack = async (url, btn) => {
      btn.disabled = true;
      try {
        const r = await api('POST', `/admin/orders/${encodeURIComponent(detail.id)}/track`, { url });
        toast('Готово', url ? (r && r.sent === false ? 'Ссылка сохранена, но сообщение клиенту не ушло' : 'Ссылка отправлена клиенту') : 'Ссылка убрана');
        await select(detail.id);
      } catch (e) { toast('Не получилось', e.message, 'err'); btn.disabled = false; }
    };
    if (tgo) tgo.onclick = () => {
      const url = ($('#trk', box).value || '').trim();
      if (!/^https?:\/\//i.test(url)) { toast('Нужна ссылка', 'Вставьте ссылку, которая начинается с https://', 'err'); return; }
      // YANDEX_CASH_V1: внешний курьер наличные не принимает
      if (/налич|cash/i.test(String(detail.paymentTitle || '') + ' ' + String(detail.paymentMethod || '')) && !confirm('Яндекс-курьер не принимает наличные.\nКлиент должен оплатить заказ переводом до отправки.\nОтправить ссылку клиенту?')) return;
      sendTrack(url, tgo);
    };
    if (tdel) tdel.onclick = () => { if (confirm('Убрать ссылку у клиента?')) sendTrack('', tdel); };
  }

  async function setStatus(status, btn) {
    btn.disabled = true;
    try {
      await api('POST', `/admin/orders/${encodeURIComponent(detail.id)}/status`, { status });
      toast('Готово', `Заказ №${detail.number}: ${STATUS_NAME[status]}`);
      await select(detail.id); await load();
    } catch (e) { toast('Не получилось', e.message, 'err'); btn.disabled = false; }
  }

  let t;
  $('#q', box).oninput = (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value.trim(); page = 1; load(); }, 350); };
  chips(); load();
  if (sel) select(sel);
  const stop = every(7000, async () => { if (!document.hidden && !q) await load(); });
  const off = on('counts', chips);
  return () => { stop(); off(); };
}
