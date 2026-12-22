import { $, $$, api, esc, money, every, on, emit, state, setSound, chime, notify, toast, icon, pullPrefs } from './core.js';
import { showLogin } from './login.js';
import * as dash from './dash.js';
import * as orders from './orders.js';
import * as support from './support.js';
import * as couriers from './couriers.js';
import * as analytics from './analytics.js';
import * as purchasing from './purchasing.js'; // PURCHASE_V1
import { autoPrintOn, autoPrintLabel, runPrintQueue } from './print.js'; // PRINT_V3
import { showReceipt, echeckOn } from './echeck.js'; // ECHECK_V1
import * as health from './health.js';
import * as pay from './pay.js';
import * as clients from './clients.js';
import * as csupport from './csupport.js';
import * as settings from './settings.js';
import { makeHub } from './hub.js';
import * as raffles from './raffles.js'; // RAFFLE_PC
import * as fees from './fees.js'; // COOWNER_FEE_PC
import * as biz from './biz.js'; // BIZ_V1
import { LEGAL_FOOT, bindLegal } from './legal.js'; // LEGAL_DOCS_API

/* HUB_V1: меню сокращено с 9 до 6 пунктов, остальное во вкладках внутри разделов */
const hubCtx = {
  views: () => VIEWS,
  ok: (k) => Boolean(VIEWS[k]) && (VIEWS[k].hidden ? false : true) && (VIEWS[k].roles === undefined || VIEWS[k].roles.includes(state.role)),
  badge: (k) => ({ support: state.waiting, csupport: state.cunread }[k] || 0),
};
const hubMessages = makeHub(['Сообщения', 'Клиенты и курьеры'], ['support', 'csupport'], { support: 'Клиенты', csupport: 'Курьеры' }, hubCtx);
const hubCouriers = makeHub(['Курьеры', 'Карта и выплаты'], ['couriersMap', 'pay'], { couriersMap: 'Карта', pay: 'Выплаты' }, hubCtx);
const hubReports = makeHub(['Отчёты', 'Аналитика, бизнес, закупка, отчисления и сервер'], ['analytics', 'biz', 'purchasing', 'fees', 'server'], { analytics: 'Аналитика', biz: 'Бизнес', purchasing: 'Закупка', fees: 'Отчисления', server: 'Сервер' }, hubCtx);
const VIEWS = {
  dash: { m: dash, name: 'Обзор', ic: 'home' },
  orders: { m: orders, name: 'Заказы', ic: 'box' },
  messages: { m: hubMessages, name: 'Сообщения', ic: 'chat', kids: ['support', 'csupport'] },
  couriers: { m: hubCouriers, name: 'Курьеры', ic: 'map', kids: ['couriersMap', 'pay'] },
  clients: { m: clients, name: 'Клиенты', ic: 'users', roles: ['FOUNDER', 'COOWNER', 'ADMIN', 'MANAGER'] },
  raffles: { m: raffles, name: 'Розыгрыши', ic: 'gift', roles: ['FOUNDER', 'COOWNER', 'ADMIN'] }, // RAFFLE_PC
  reports: { m: hubReports, name: 'Отчёты', ic: 'chart', roles: ['FOUNDER', 'COOWNER', 'ADMIN'], kids: ['analytics', 'biz', 'purchasing', 'fees', 'server'] },
  support: { m: support, name: 'Поддержка', ic: 'chat', nav: false },
  csupport: { m: csupport, name: 'Связь с курьерами', ic: 'chat', roles: ['FOUNDER', 'COOWNER', 'ADMIN', 'MANAGER'], nav: false },
  couriersMap: { m: couriers, name: 'Карта', ic: 'map', nav: false },
  pay: { m: pay, name: 'Выплаты', ic: 'chart', roles: ['FOUNDER', 'COOWNER', 'ADMIN', 'MANAGER'], nav: false },
  analytics: { m: analytics, name: 'Аналитика', ic: 'chart', roles: ['FOUNDER', 'COOWNER', 'ADMIN'], nav: false },
  purchasing: { m: purchasing, name: 'Закупка', ic: 'box', roles: ['FOUNDER', 'COOWNER'], nav: false },
  fees: { m: fees, name: 'Отчисления', ic: 'chart', roles: ['FOUNDER', 'COOWNER'], nav: false }, // COOWNER_FEE_PC
  biz: { m: biz, name: 'Бизнес', ic: 'chart', roles: ['FOUNDER', 'COOWNER'], nav: false }, // BIZ_V1
  server: { m: health, name: 'Сервер', ic: 'pulse', roles: ['FOUNDER', 'COOWNER', 'ADMIN'], nav: false },
  settings: { m: settings, name: 'Настройки', ic: 'home', nav: false },
};
const ALIAS = { support: 'messages', csupport: 'messages', couriersMap: 'couriers', pay: 'couriers', analytics: 'reports', purchasing: 'reports', biz: 'reports', fees: 'reports', server: 'reports' };
const visible = () => Object.entries(VIEWS).filter(([, v]) => v.nav !== false).filter(([, v]) => !v.roles || v.roles.includes(state.role));
const ROLE_NAME = { FOUNDER: 'Основатель', COOWNER: 'Совладелец', ADMIN: 'Администратор', MANAGER: 'Менеджер', WAREHOUSE: 'Склад' };
const root = $('#root');
let cur = null, unmount = null, stops = [];

function stopAll() { stops.forEach((s) => s()); stops = []; if (unmount) { unmount(); unmount = null; } }

/* ---------- вход ---------- */
function login() {
  stopAll();
  const off = showLogin(root, () => { off(); boot(); });
  stops.push(off);
}
on('logout', async () => { await window.dudka.logout(); login(); });
on('twofa-setup', () => toast('Нужна двухэтапная проверка', 'Включите её в Telegram: управление → безопасность.', 'warn'));

/* ---------- каркас ---------- */
function shell(me) {
  root.innerHTML = `<aside class="side">
      <div class="brand"><div class="logo">Д</div><div><b>Дудка Smoke</b><span>Управление</span></div></div>
      <nav class="nav">${visible().map(([k, v]) => `<button data-v="${k}">${icon(v.ic)}${v.name}<span class="badge" id="b-${k}" style="display:none"></span></button>`).join('')}</nav>
      <div class="grow"></div>
      <div id="upd"></div>
      <div id="ptr" style="padding:0 14px 8px;font-size:12px;color:var(--dim)"></div>
      ${LEGAL_FOOT}
      <div class="conn"><span class="dot" id="dot"></span><span id="ctext">На связи</span><span id="ver" style="margin-left:auto;color:var(--dim)"></span><button class="iconbtn" id="updchk" title="Проверить обновления" style="width:26px;height:26px"><svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 11-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg></button></div>
      <div class="me"><div class="avatar" style="position:relative;overflow:hidden;flex:none">${esc((me.name || '?')[0].toUpperCase())}${me.photo ? `<img src="${esc(me.photo)}" alt="" referrerpolicy="no-referrer" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : ''}</div>
        <div class="who"><b>${esc(me.name)}</b><small>${esc(ROLE_NAME[me.role] || me.role)}</small></div>
        <button class="iconbtn" id="snd" title="Звук уведомлений"></button>
        <button class="iconbtn" id="out" title="Выйти">${icon('out')}</button></div>
    </aside><main><div class="top"><div><h1 id="h1"></h1><div class="sub" id="sub"></div></div><div id="citysw" style="margin-left:auto;display:flex;flex-direction:column;gap:6px;align-items:flex-end"></div></div><div class="view" id="view"></div></main>`;
  $$('.nav button').forEach((b, i) => { b.onclick = () => go(b.dataset.v); if (i < 9) b.title = 'Ctrl+' + (i + 1); });
  bindLegal(root); // LEGAL_DOCS_API
  // HOTKEYS_V1: Ctrl+1…9 — разделы, «/» — поиск, Ctrl+R — обновить раздел
  addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if ((e.ctrlKey || e.metaKey) && /^[1-9]$/.test(e.key)) {
      const b = $$('.nav button')[+e.key - 1];
      if (b) { e.preventDefault(); go(b.dataset.v); }
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 'r' || e.key === 'R') && cur) { e.preventDefault(); go(cur); }
    else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(tag)) { const q = $('#q') || $('input.input'); if (q) { e.preventDefault(); q.focus(); } }
  });
  $$('.me .avatar, .me .who').forEach((x) => (x.onclick = () => go('settings')));
  const snd = () => { $('#snd').innerHTML = icon(state.sound ? 'bell' : 'mute'); $('#snd').style.color = state.sound ? 'var(--accent)' : ''; };
  snd();
  on('sound-changed', snd);
  $('#snd').onclick = () => { setSound(!state.sound); snd(); if (state.sound) chime('support'); };
  $('#out').onclick = async () => { if (confirm('Выйти из программы на этом компьютере?')) { await window.dudka.logout(); login(); } };
  window.dudka.version().then((v) => { $('#ver').textContent = 'v' + v; }).catch(() => {});
  $('#updchk').onclick = async () => {
    const r = await window.dudka.checkUpdate();
    if (r === 'dev') toast('Проверка обновлений', 'В режиме разработки отключена');
    else if (r === 'error') toast('Проверка обновлений', 'Не удалось связаться с GitHub', 'warn');
  };
  let lastInput = Date.now(), ready = false;
  ['mousemove', 'keydown', 'mousedown', 'wheel'].forEach((ev) => addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true }));
  // Новая версия ставится сама, когда за компьютером никого нет 2 минуты
  setInterval(() => { if (ready && Date.now() - lastInput > 120000) window.dudka.installUpdate(); }, 20000);
  window.dudka.onUpdate((u) => {
    if (u.state === 'latest') { toast('Обновления', 'У вас последняя версия'); return; }
    if (u.state === 'error') return;
    if (u.state === 'ready') ready = true;
    const el = $('#upd');
    if (!el) return;
    if (u.state === 'downloading') el.innerHTML = `<div class="upd"><b>Обновление</b><span>Загружаю${u.version ? ' версию ' + esc(u.version) : ''}… ${u.percent || 0}%</span><i style="width:${u.percent || 0}%"></i></div>`;
    else if (u.state === 'ready') {
      el.innerHTML = `<div class="upd ready"><b>Обновление готово</b><span>Версия ${esc(u.version)}. Поставится сама, когда вы отойдёте.</span><button class="btn primary sm" id="updgo">Перезапустить и обновить</button></div>`;
      $('#updgo').onclick = () => window.dudka.installUpdate();
      toast('Обновление готово', 'Поставится само, когда вы отойдёте от компьютера.');
    }
  });
  on('printer', (c) => { const el = $('#ptr'); if (el) { el.textContent = (c.ok ? '🖨 ' : '⚠️ ') + c.text; el.style.color = c.ok ? 'var(--ok)' : 'var(--warn)'; } });
  on('online', (v) => { document.body.classList.toggle('offline', !v); $('#dot').classList.toggle('off', !v); $('#ctext').textContent = v ? 'На связи' : 'Нет связи с сервером'; });
}

function go(name, arg) {
  if (ALIAS[name]) { arg = { tab: name, arg }; name = ALIAS[name]; }
  if (unmount) { unmount(); unmount = null; }
  cur = name;
  $$('.nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === name));
  const v = VIEWS[name].m;
  $('#h1').textContent = v.title[0];
  $('#sub').textContent = v.title[1];
  const box = $('#view');
  const fresh = box.cloneNode(false);
  box.replaceWith(fresh);
  fresh.style.padding = '';
  unmount = v.mount(fresh, go, arg);
}

function badges() {
  const n = state.counts.NEW || 0;
  const set = (id, val) => { const el = $('#b-' + id); if (!el) return; el.style.display = val ? '' : 'none'; el.textContent = val; el.classList.toggle('pulse', val > 0); };
  set('orders', n); set('messages', (state.waiting || 0) + (state.cunread || 0)); set('reports', state.serverBad || 0);
}
on('counts', badges);

/* ---------- фоновые опросы: уведомления о заказах и обращениях ---------- */
function startPollers() {
  let seenOrders = null;
  stops.push(every(5000, async () => {
    if (!state.can.orders) return;
    let d;
    try { d = await api('GET', '/admin/orders?status=NEW&pc=1'); } catch (e) { if (e.status === 403 && !/TWO_FA/.test(e.code || '')) state.can.orders = false; return; }
    state.counts = d.counts || {};
    if (seenOrders === null) seenOrders = new Set(d.items.map((o) => o.id));
    else {
      const fresh = d.items.filter((o) => !seenOrders.has(o.id));
      fresh.forEach((o) => seenOrders.add(o.id));
      if (fresh.length) {
        if (autoPrintOn()) fresh.filter((o) => o.deliveryType !== 'PICKUP').forEach((o, i) => setTimeout(() => autoPrintLabel(o.id), i * 1500)); // только доставка
        if (echeckOn()) fresh.forEach((o) => showReceipt(o.id, 'new'));
        chime('order');
        fresh.forEach((o) => { notify(`Новый заказ №${o.number}`, `${o.customerName || ''} · ${money(o.total)}`, 'o' + o.id); toast(`Новый заказ №${o.number}`, `${o.customerName || ''} · ${money(o.total)}`, 'warn'); });
      }
    }
    emit('counts');
  }));
  stops.push(every(3000, () => { runPrintQueue(); })); // PRINTQ_V1
  // ECHECK_V1: окно с чеком, когда заказ выдан (кем бы ни был выдан: ПК, мини-приложение или курьер)
  let seenDone = null;
  stops.push(every(10000, async () => {
    if (!state.can.orders || !echeckOn()) return;
    let d;
    try { d = await api('GET', '/admin/orders?status=COMPLETED'); } catch (e) { return; }
    if (seenDone === null) { seenDone = new Set(d.items.map((o) => o.id)); return; }
    d.items.filter((o) => !seenDone.has(o.id)).forEach((o) => { seenDone.add(o.id); showReceipt(o.id, 'done'); });
  }));
  if (['FOUNDER', 'COOWNER', 'ADMIN'].includes(state.role)) {
    let lastWarn = 0;
    stops.push(every(60000, async () => {
      const s = await api('GET', '/admin/server');
      const bad = health.judge(s);
      if (bad.length && Date.now() - lastWarn > 30 * 60000) { lastWarn = Date.now(); chime('support'); notify('Проблема с сервером', bad.join(', '), 'srv'); toast('Проблема с сервером', bad.join(', '), 'err'); }
      state.serverBad = bad.length;
      emit('counts');
    }));
  }
  // CSUPPORT_V1: новые сообщения от курьеров
  let seenCs = null;
  stops.push(every(8000, async () => {
    if (VIEWS.csupport.hidden) return;
    let d;
    try { d = await api('GET', '/admin/courier-support'); } catch (e) { return; }
    state.cunread = d.unread || 0;
    const cur3 = new Map((d.threads || []).filter((t) => t.unread > 0).map((t) => [t.courierId, t]));
    if (seenCs === null) seenCs = new Map([...cur3].map(([k, v]) => [k, v.lastAt]));
    else {
      for (const [id, t] of cur3) {
        if (!seenCs.has(id) || new Date(t.lastAt) > new Date(seenCs.get(id))) {
          chime('support');
          notify('Сообщение от курьера', `${t.name || 'Курьер'}: ${t.last || ''}`, 'c' + id);
          toast(`Курьер: ${t.name || ''}`, t.last || '');
        }
        seenCs.set(id, t.lastAt);
      }
    }
    emit('counts');
  }));
  let seenSup = null;
  stops.push(every(7000, async () => {
    if (!state.can.support) return;
    let d;
    try { d = await api('GET', '/admin/support'); } catch (e) { if (e.status === 403 && !/TWO_FA/.test(e.code || '')) state.can.support = false; return; }
    state.waiting = d.waiting;
    const cur2 = new Map(d.items.filter((i) => i.waiting).map((i) => [i.user.id, i]));
    if (seenSup === null) seenSup = new Map([...cur2].map(([k, v]) => [k, v.at]));
    else {
      for (const [id, i] of cur2) {
        if (!seenSup.has(id) || new Date(i.at) > new Date(seenSup.get(id))) {
          chime('support');
          notify('Сообщение от клиента', `${i.user.firstName || 'Клиент'}: ${i.text || '[вложение]'}`, 's' + id);
          toast(`Сообщение: ${i.user.firstName || 'Клиент'}`, i.text || '[вложение]');
        }
        seenSup.set(id, i.at);
      }
    }
    emit('counts');
  }));
}

/* ---------- запуск ---------- */
/* ACCESS_V1: вкладки, к которым у сотрудника нет доступа, скрываем */
const PROBES = {
  orders: '/admin/orders?status=NEW', support: '/admin/support', couriersMap: '/admin/courier-map', csupport: '/admin/courier-support/unread',
  clients: '/admin/users?page=1', pay: '/admin/courier-pay', analytics: '/admin/analytics?days=1', server: '/admin/server',
};
async function hideNoAccess() {
  await Promise.all(Object.entries(PROBES).map(async ([name, path]) => {
    if (!VIEWS[name] || (VIEWS[name].roles && !VIEWS[name].roles.includes(state.role))) return;
    try { await api('GET', path); } catch (e) {
      if (e.status === 403 && !/TWO_FA/.test(e.code || '')) {
        VIEWS[name].hidden = true;
        const b = $(`.nav button[data-v="${name}"]`); if (b) b.style.display = 'none';
        if (cur === name) go('dash');
      }
    }
  }));
  for (const [hn, hv] of Object.entries(VIEWS)) {
    if (hv.kids === undefined) continue;
    if (hv.kids.every((k) => hubCtx.ok(k) === false)) {
      hv.hidden = true;
      const hb = $(`.nav button[data-v="${hn}"]`); if (hb) hb.style.display = 'none';
      if (cur === hn) go('dash');
    }
  }
}

/* CITY_25: вкладки городов. Основатель смотрит любой город и отдельно выбирает, что печатает этот ПК */
const CITY_NAMES = { KMS: 'Комсомольск', AMR: 'Амурск', KHV: 'Хабаровск', ALL: 'Все' };
// BIZ_V1: города приходят с сервера, новые появляются без обновления программы
function takeCities(d) { for (const c of (d && d.cities) || []) { CITY_NAMES[c.id] = c.short; (window.__dudkaCities ||= {})[c.id] = c; } }
const cityKeys = () => [...Object.keys(CITY_NAMES).filter((k) => k !== 'ALL' && (!window.__dudkaCities || window.__dudkaCities[k])), 'ALL'];
async function drawCity(role) {
  const box = $('#citysw'); if (!box) return;
  let d = {};
  try { d = await api('GET', '/admin/city'); } catch (e) { return; }
  takeCities(d);
  if (d.blocked) { box.innerHTML = `<span class="pill" style="background:rgba(244,63,94,.18);color:#f43f5e">${esc(d.blocked)}</span>`; return; }
  if (role !== 'FOUNDER') { box.innerHTML = `<span class="pill">📍 ${esc(CITY_NAMES[d.city] || 'Комсомольск')}</span>`; return; }
  const row = (lbl, cur, attr) => `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><span class="muted" style="font-size:12px">${lbl}</span>` + cityKeys().map((k) => `<button class="btn ${k === cur ? 'primary' : ''}" style="padding:6px 12px" ${attr}="${k}">${CITY_NAMES[k]}</button>`).join('') + '</div>';
  box.innerHTML = row('Город', d.city || 'ALL', 'data-view') + row('🖨 Печать', d.print || 'KMS', 'data-print');
  $$('[data-view]', box).forEach((b) => (b.onclick = async () => { try { await api('GET', '/admin/city/set?c=' + b.dataset.view); } catch (e) {} boot(); }));
  $$('[data-print]', box).forEach((b) => (b.onclick = async () => { try { await api('GET', '/admin/city/print?c=' + b.dataset.print); toast('Печать', 'Этот ПК печатает: ' + CITY_NAMES[b.dataset.print]); } catch (e) {} drawCity(role); }));
}

async function boot() {
  stopAll();
  root.innerHTML = '<div class="login"><div class="spin"></div></div>';
  try {
    const chk = await api('GET', '/pc/check');
    state.role = chk.role; window.__dudkaRole = chk.role;
    state.me = { name: chk.name || ROLE_NAME[chk.role] || 'Сотрудник', role: chk.role, photo: chk.photoUrl || '' };
    shell({ name: chk.name || ROLE_NAME[chk.role] || 'Сотрудник', role: chk.role, photo: chk.photoUrl || '' });
    drawCity(chk.role);
    startPollers();
    go('dash');
    hideNoAccess();
    pullPrefs();
    stops.push(every(60000, pullPrefs));
  } catch (e) {
    if (e.status === 401) return login();
    root.innerHTML = `<div class="login"><div class="card lcard"><div class="big" style="font-size:40px">⚠</div><h2>Нет связи с сервером</h2><div class="muted">${esc(e.message)}</div><button class="btn primary" id="rt" style="margin-top:18px">Повторить</button></div></div>`;
    $('#rt').onclick = boot;
  }
}

(async () => {
  if (await window.dudka.hasSession()) boot(); else login();
})();
