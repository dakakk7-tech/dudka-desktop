import { smart, $, api, esc, money, ago, every, on, state, STATUS_NAME } from './core.js';
import { judge as judgeServer } from './health.js';

export const title = ['Обзор', 'Что происходит в магазине прямо сейчас'];

export function mount(box, nav) {
  const boss = ['FOUNDER', 'COOWNER', 'ADMIN'].includes(state.role);
  box.innerHTML = `${boss ? '<div class="grid g3" id="boss" style="margin-bottom:16px"></div>' : ''}<div class="grid g4" id="kpi"></div>
    <div class="grid g3" style="margin-top:16px;grid-template-columns:1.4fr 1fr 1fr">
      <div class="card"><h3>Свежие заказы</h3><div id="ords"></div></div>
      <div class="card"><h3>Ждут ответа</h3><div id="sup"></div></div>
      <div class="card"><h3>Курьеры</h3><div id="cou"></div></div></div>`;
  let orders = null, support = null, couriers = null;

  const kpi = () => {
    const c = state.counts;
    const work = (c.ACCEPTED || 0) + (c.ASSEMBLING || 0) + (c.SHIPPED || 0);
    const onShift = couriers ? couriers.filter((x) => x.onShift).length : '–';
    const free = couriers ? couriers.filter((x) => x.onShift && !x.orders.length).length : null;
    smart($('#kpi', box)).innerHTML = [
      ['red', 'Новые заказы', c.NEW ?? '–', 'ждут принятия'],
      ['blue', 'В работе', work, 'приняты, сборка, в пути'],
      ['warn', 'Ждут ответа', state.waiting, 'обращения клиентов'],
      ['cy', 'Курьеры на смене', onShift, free === null ? '' : `свободных: ${free}`],
    ].map(([k, t, n, h]) => `<div class="card kpi ${k}"><div class="t">${t}</div><div class="n">${n}</div><div class="hint">${h || '&nbsp;'}</div></div>`).join('');
  };
  const lists = () => {
    smart($('#ords', box)).innerHTML = !orders ? '<div class="spin"></div>' : orders.length ? orders.map((o) => `
      <div class="row" data-o="${esc(o.id)}"><div class="main"><div class="l1">№${o.number} <span class="pill s-${o.status}">${esc(o.statusLabel || STATUS_NAME[o.status])}</span></div>
      <div class="l2">${esc(o.customerName || '')} · ${esc(o.deliveryType === 'PICKUP' ? 'самовывоз' : 'доставка')}</div></div>
      <div class="end"><b>${money(o.total)}</b><small>${ago(o.createdAt)}</small></div></div>`).join('') : '<div class="empty"><div class="big">✓</div>Активных заказов нет</div>';
    $$('[data-o]', box).forEach((r) => (r.onclick = () => nav('orders', r.dataset.o)));
    smart($('#sup', box)).innerHTML = !support ? '<div class="spin"></div>' : support.length ? support.map((s) => `
      <div class="row" data-u="${esc(s.user.id)}"><div class="main"><div class="l1">${esc(s.user.firstName || 'Клиент')}</div>
      <div class="l2">${esc(s.text || '[вложение]')}</div></div><div class="end"><small>${ago(s.at)}</small></div></div>`).join('') : '<div class="empty"><div class="big">✓</div>Все обращения отвечены</div>';
    $$('[data-u]', box).forEach((r) => (r.onclick = () => nav('support', r.dataset.u)));
    smart($('#cou', box)).innerHTML = !couriers ? '<div class="spin"></div>' : couriers.length ? couriers.map((c) => `
      <div class="row" data-c="1"><div class="main"><div class="l1">${esc(c.name)}</div>
      <div class="l2">${c.orders.length ? 'заказов: ' + c.orders.length : c.onShift ? 'свободен' : 'не на смене'}</div></div>
      <div class="end"><span class="pill" style="--c:${c.lunch ? 'var(--info)' : c.orders.length ? 'var(--warn)' : 'var(--ok)'}">${c.lunch ? 'обед' : c.orders.length ? 'в пути' : 'свободен'}</span></div></div>`).join('') : '<div class="empty"><div class="big">·</div>Сейчас никто не на смене</div>';
    $$('[data-c]', box).forEach((r) => (r.onclick = () => nav('couriers')));
  };
  const $$ = (s, el) => [...el.querySelectorAll(s)];

  const stops = [
    every(6000, async () => { const d = await api('GET', '/admin/orders?status=ACTIVE'); orders = d.items.slice(0, 8); lists(); kpi(); }),
    every(8000, async () => { const d = await api('GET', '/admin/support'); support = d.items.filter((i) => i.waiting).slice(0, 8); lists(); kpi(); }),
    every(5000, async () => { const d = await api('GET', '/admin/courier-map'); couriers = d.items; lists(); kpi(); }),
  ];
  if (boss) {
    stops.push(every(30000, async () => {
      const [a, p, s] = await Promise.all([
        api('GET', '/admin/analytics?days=1'),
        api('GET', '/admin/analytics?days=7').catch(() => null),
        api('GET', '/admin/server').catch(() => null),
      ]);
      const bad = s ? judgeServer(s) : [];
      smart($('#boss', box)).innerHTML = [
        ['', 'Выручка за сутки', money(a.revenue), `заказов: ${a.orders}, средний чек ${money(a.avgCheck)}`],
        ['blue', 'Выручка за 7 дней', p ? money(p.revenue) : '–', p ? `заказов: ${p.orders}, новых клиентов: ${p.newCustomers}` : ''],
        [bad.length ? 'red' : 'cy', 'Сервер', bad.length ? 'Проблема' : 'В порядке', bad.length ? esc(bad.join(', ')) : s ? `база ${s.dbMs} мс, Telegram ${s.telegramMs ?? '—'} мс` : ''],
      ].map(([k, t, n, h]) => `<div class="card kpi ${k}"><div class="t">${t}</div><div class="n" style="font-size:30px">${n}</div><div class="hint">${h || '&nbsp;'}</div></div>`).join('');
    }));
  }
  const off = on('counts', kpi);
  kpi(); lists();
  return () => { stops.forEach((s) => s()); off(); };
}
