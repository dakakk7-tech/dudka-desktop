import { smart, $, $$, api, esc, money, dt, ago, every, toast } from './core.js';

export const title = ['Клиенты', 'Профили, заметки, бонусы и блокировки'];

const LEVELS = { BRONZE: 'Бронза', SILVER: 'Серебро', GOLD: 'Золото', PLATINUM: 'Платина' };
const ROLES = { CUSTOMER: 'Клиент', WAREHOUSE: 'Склад', MANAGER: 'Менеджер', ADMIN: 'Администратор', COOWNER: 'Совладелец', FOUNDER: 'Основатель' };
const FILTERS = [['', 'Все'], ['online', 'Сейчас онлайн'], ['blocked', 'Заблокированные'], ['BRONZE', 'Бронза'], ['SILVER', 'Серебро'], ['GOLD', 'Золото'], ['PLATINUM', 'Платина'], ['STAFF', 'Сотрудники']];

function ava(u, size) {
  const s = size || 36, name = [u.firstName, u.lastName].filter(Boolean).join(' ');
  const letter = esc((u.firstName || '?')[0].toUpperCase());
  const img = u.photoUrl ? `<img src="${esc(u.photoUrl)}" alt="" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover;border-radius:50%" onerror="this.remove()">` : '';
  return `<div class="avatar" title="${esc(name)}" style="flex:none;width:${s}px;height:${s}px;position:relative;overflow:hidden;font-size:${Math.round(s * 0.42)}px">${letter}<span style="position:absolute;inset:0">${img}</span></div>`;
}
const fullName = (u) => [u.firstName, u.lastName].filter(Boolean).join(' ') || 'Клиент';
const dmy = (d) => { if (!d) return ''; const x = new Date(d); return isNaN(x) ? '' : String(x.getUTCDate()).padStart(2, '0') + '.' + String(x.getUTCMonth() + 1).padStart(2, '0') + '.' + x.getUTCFullYear(); };

export function mount(box, nav, arg) {
  let filter = '', page = 1, q = '', sel = arg || null, list = null, detail = null, notes = null;
  box.style.padding = '0 28px 24px';
  box.innerHTML = `<div class="split">
    <div class="pane card" style="padding:14px"><input class="input" id="q" placeholder="Поиск: имя, @ник, телефон, Telegram ID">
      <div class="chips" id="chips" style="margin:12px 0"></div><div class="scroll" id="list"></div><div class="pager" id="pager"></div></div>
    <div class="pane card" style="padding:20px" id="det"><div class="empty"><div class="big">☺</div>Выберите клиента слева</div></div></div>`;

  const chips = () => {
    $('#chips', box).innerHTML = FILTERS.map(([k, n]) => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${n}</button>`).join('');
    $$('[data-f]', box).forEach((b) => (b.onclick = () => { filter = b.dataset.f; page = 1; chips(); load(); }));
  };

  async function load() {
    const p = new URLSearchParams({ page: String(page) });
    if (q) p.set('q', q);
    if (filter === 'online') p.set('online', 'true');
    else if (filter === 'blocked') p.set('blocked', 'true');
    else if (filter === 'STAFF') p.set('role', 'STAFF');
    else if (filter) p.set('level', filter);
    try { list = await api('GET', '/admin/users?' + p); } catch (e) { $('#list', box).innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    drawList();
  }

  function drawList() {
    const el = smart($('#list', box));
    el.innerHTML = list.items.length ? list.items.map((u, i) => `<div class="row ${u.id === sel ? 'on' : ''}" data-id="${esc(u.id)}" style="animation-delay:${i * 12}ms">
      ${ava(u, 40)}
      <div class="main"><div class="l1">${esc(fullName(u))}${u.isBlocked ? ' <span class="pill" style="--c:#ff6b6b">блок</span>' : ''}${u.role !== 'CUSTOMER' ? ` <span class="pill">${esc(ROLES[u.role] || u.role)}</span>` : ''}</div>
      <div class="l2">${u.username ? '@' + esc(u.username) + ' · ' : ''}${u.phone ? esc(u.phone) + ' · ' : ''}заказов: ${u._count?.orders ?? 0}</div></div>
      <div class="end"><b>${money(u.totalSpent)}</b><small>${u.lastSeenAt ? 'был ' + ago(u.lastSeenAt) : ''}</small></div></div>`).join('') : '<div class="empty"><div class="big">∅</div>Никого не найдено</div>';
    $$('.row', el).forEach((r) => (r.onclick = () => select(r.dataset.id)));
    $('#pager', box).innerHTML = list.pages > 1 ? `<button class="btn sm" id="pp" ${page <= 1 ? 'disabled' : ''}>←</button><span>${page} из ${list.pages}</span><button class="btn sm" id="pn" ${page >= list.pages ? 'disabled' : ''}>→</button>` : `<span>Всего: ${list.total}</span><span></span>`;
    const pp = $('#pp', box), pn = $('#pn', box);
    if (pp) pp.onclick = () => { page--; load(); };
    if (pn) pn.onclick = () => { page++; load(); };
  }

  async function select(id) {
    sel = id; if (list) drawList();
    $('#det', box).innerHTML = '<div class="spin"></div>';
    try { detail = await api('GET', '/admin/users/' + encodeURIComponent(id)); } catch (e) { $('#det', box).innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    try { notes = (await api('GET', '/admin/users/' + encodeURIComponent(id) + '/notes')).items || []; } catch (e) { notes = null; }
    drawDetail();
  }

  function drawDetail() {
    const u = detail;
    const kv = (rows) => `<div class="kv">${rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `<div class="k">${k}</div><div class="v">${v}</div>`).join('')}</div>`;
    const cp = (v) => `<button class="btn cp" data-cp="${esc(v)}" style="padding:2px 8px;margin-left:6px">Копировать</button>`;
    const blocked = u.isBlocked ? `Заблокирован${u.blockedUntil ? ' до ' + dt(u.blockedUntil) : ' навсегда'}${u.blockReason ? ' · ' + esc(u.blockReason) : ''}` : '';
    $('#det', box).innerHTML = `<div style="overflow:auto;height:100%;padding-right:6px">
      <div class="dhead" style="gap:16px">${ava(u, 84)}
        <div><h2 style="margin:0">${esc(fullName(u))}</h2>
          <div class="muted">${u.username ? '@' + esc(u.username) + ' · ' : ''}${esc(ROLES[u.role] || u.role)} · ${esc(LEVELS[u.loyaltyLevel] || u.loyaltyLevel)}${u.personalDiscount ? ' · скидка ' + u.personalDiscount + '%' : ''}</div>
          ${blocked ? `<div style="color:#ff6b6b;margin-top:4px">${blocked}</div>` : ''}</div>
        <div style="margin-left:auto;display:flex;gap:8px">${u.username ? `<button class="btn" id="tg">Открыть в Telegram</button>` : ''}<button class="btn" id="sup">Переписка</button></div></div>
      <div class="grid g2" style="margin-top:12px">
        <div class="card"><h3>Профиль</h3>${kv([
          ['Телефон', u.phone ? esc(u.phone) + (u.phoneVerified ? ' <span class="dim">(подтверждён)</span>' : '') + cp(u.phone) : ''],
          ['Дата рождения', u.birthday ? dmy(u.birthday) + (u.age != null ? ' · ' + u.age + ' лет' : '') : ''],
          ['Telegram ID', esc(String(u.tgId ?? ''))],
          ['Документ', u.idVerifiedAt ? 'проверен ' + dt(u.idVerifiedAt) + (u.idVerifiedBy ? ' · ' + esc(u.idVerifiedBy.firstName) : '') : 'не проверен'],
          ['Регистрация', dt(u.createdAt)], ['Был в сети', u.lastSeenAt ? ago(u.lastSeenAt) + ' · ' + dt(u.lastSeenAt) : ''],
          ['Пригласил', u.referredBy ? esc(u.referredBy.firstName) + (u.referredBy.username ? ' @' + esc(u.referredBy.username) : '') : '']])}</div>
        <div class="card"><h3>Покупки и бонусы</h3>${kv([
          ['Потрачено', money(u.totalSpent)], ['Заказов', u._count?.orders ?? 0],
          ['Бонусы', (u.bonusBalance ?? 0) + ' ₽'], ['Приглашено друзей', u._count?.referrals ?? 0], ['Отзывов', u._count?.reviews ?? 0],
          ['Средний чек', u._count?.orders ? money(u.totalSpent / u._count.orders) : '']])}</div></div>
      <div class="card" style="margin-top:16px"><h3>Последние заказы</h3>
        ${(u.orders || []).length ? `<table class="items"><tr><th>№</th><th>Статус</th><th>Способ</th><th class="r">Сумма</th><th>Дата</th></tr>${u.orders.map((o) => `<tr class="lnk" data-o="${esc(o.id)}" style="cursor:pointer"><td>№${o.number}</td><td><span class="pill s-${o.status}">${esc(o.statusLabel || o.status)}</span></td><td>${o.deliveryType === 'PICKUP' ? 'самовывоз' : 'доставка'}</td><td class="r">${money(o.total)}</td><td>${dt(o.createdAt)}</td></tr>`).join('')}</table>` : '<span class="muted">Заказов пока нет</span>'}</div>
      <div class="card" style="margin-top:16px"><h3>Заметки о клиенте</h3>
        ${notes === null ? '<span class="muted">Заметки недоступны (обновите сервер)</span>' : `<div style="display:flex;gap:8px"><input class="input" id="nt" maxlength="1000" placeholder="Например: постоянный, любит крепкие; просит без звонка"><button class="btn primary" id="nadd">Добавить</button></div>
        <div style="margin-top:10px">${notes.length ? notes.map((n) => `<div class="ev" style="display:flex;gap:10px;align-items:flex-start"><div style="flex:1"><div>${esc(n.text)}</div><small class="dim">${esc(n.authorName || '')}${n.authorName ? ' · ' : ''}${dt(n.at)}</small></div><button class="btn sm" data-nd="${esc(n.id)}" title="Удалить">✕</button></div>`).join('') : '<span class="muted">Заметок пока нет</span>'}</div>`}</div>
      <div class="card" style="margin-top:16px"><h3>Действия</h3>
        <div class="kv" style="grid-template-columns:150px 1fr;row-gap:12px">
          <div class="k">Бонусы</div><div style="display:flex;gap:8px;flex-wrap:wrap"><input class="input" id="ba" type="number" step="1" placeholder="+100 или -50" style="width:130px"><input class="input" id="bc" placeholder="Причина (видит клиент)" style="flex:1;min-width:160px"><button class="btn primary" id="bgo">Применить</button></div>
          <div class="k">Скидка, %</div><div style="display:flex;gap:8px"><input class="input" id="dc" type="number" min="0" max="50" value="${u.personalDiscount || 0}" style="width:90px"><button class="btn" id="dgo">Сохранить</button></div>
          <div class="k">Уровень</div><div style="display:flex;gap:8px"><select class="input" id="lv" style="width:160px">${Object.entries(LEVELS).map(([k, n]) => `<option value="${k}" ${u.loyaltyLevel === k ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn" id="lgo">Задать</button></div>
          <div class="k">Документ</div><div style="display:flex;gap:8px;flex-wrap:wrap"><select class="input" id="vm" style="width:150px"><option value="PASSPORT">Паспорт</option><option value="DRIVER">Права</option><option value="MAX_ID">MAX ID</option><option value="OTHER">Другое</option></select><input class="input" id="vb" type="date" value="${u.birthday ? new Date(u.birthday).toISOString().slice(0, 10) : ''}" title="Дата рождения из документа"><button class="btn primary" id="vgo">${u.idVerifiedAt ? 'Перепроверить' : 'Подтвердить'}</button>${u.idVerifiedAt ? '<button class="btn danger" id="vno">Снять отметку</button>' : ''}</div>
          <div class="k">Блокировка</div>${u.isBlocked ? '<div><button class="btn primary" id="unb">Разблокировать</button></div>' : '<div style="display:flex;gap:8px;flex-wrap:wrap"><input class="input" id="br" placeholder="Причина (увидит клиент)" style="flex:1;min-width:160px"><input class="input" id="bd" type="number" min="1" max="3650" placeholder="дней" style="width:90px" title="Пусто — навсегда"><button class="btn danger" id="blk">Заблокировать</button></div>'}
        </div></div>
      <div class="card" style="margin-top:16px"><h3>История бонусов</h3>
        ${(u.bonusOps || []).length ? `<table class="items"><tr><th>Дата</th><th>Причина</th><th class="r">Сумма</th></tr>${u.bonusOps.map((b) => `<tr><td>${dt(b.createdAt)}</td><td>${esc(b.reason || b.note || b.type || '')}</td><td class="r" style="color:${(b.amount ?? b.delta ?? 0) >= 0 ? '#4ade80' : '#ff6b6b'}">${(b.amount ?? b.delta ?? 0) > 0 ? '+' : ''}${b.amount ?? b.delta ?? 0}</td></tr>`).join('')}</table>` : '<span class="muted">Операций нет</span>'}</div></div>`;
    $$('.cp', box).forEach((b) => (b.onclick = async () => {
      const v = b.getAttribute('data-cp') || '';
      try { await navigator.clipboard.writeText(v); } catch (e) { const ta = document.createElement('textarea'); ta.value = v; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e2) {} ta.remove(); }
      toast('Скопировано', v);
    }));
    $$('[data-o]', box).forEach((r) => (r.onclick = () => nav('orders', r.dataset.o)));
    const done = async (msg) => { toast('Готово', msg); await select(sel); load(); };
    const act = async (fn, msg, btn) => { if (btn) btn.disabled = true; try { await fn(); await done(msg); } catch (e) { toast('Не получилось', e.message, 'err'); if (btn) btn.disabled = false; } };
    const U = '/admin/users/' + encodeURIComponent(u.id);
    const nadd = $('#nadd', box);
    if (nadd) { const go = () => { const t = $('#nt', box).value.trim(); if (t) act(() => api('POST', U + '/notes', { text: t }), 'Заметка добавлена', nadd); }; nadd.onclick = go; $('#nt', box).onkeydown = (e) => { if (e.key === 'Enter') go(); }; }
    $$('[data-nd]', box).forEach((b) => (b.onclick = () => act(() => api('DELETE', U + '/notes/' + encodeURIComponent(b.dataset.nd)), 'Заметка удалена', b)));
    $('#bgo', box).onclick = (ev) => {
      const amount = parseInt($('#ba', box).value, 10), comment = $('#bc', box).value.trim();
      if (!amount) return toast('Укажите сумму', 'Например 100 или -50', 'err');
      if (comment.length < 2) return toast('Укажите причину', 'Её увидит клиент в боте', 'err');
      if (!confirm(`${amount > 0 ? 'Начислить' : 'Списать'} ${Math.abs(amount)} бонусов клиенту ${fullName(u)}?`)) return;
      act(() => api('POST', U + '/bonus', { amount, comment }), 'Бонусы изменены', ev.currentTarget);
    };
    $('#dgo', box).onclick = (ev) => act(() => api('PATCH', U, { personalDiscount: Math.max(0, Math.min(50, parseInt($('#dc', box).value, 10) || 0)) }), 'Скидка сохранена', ev.currentTarget);
    $('#lgo', box).onclick = (ev) => { if (confirm('Уровень будет закреплён вручную. Продолжить?')) act(() => api('PATCH', U, { loyaltyLevel: $('#lv', box).value }), 'Уровень задан', ev.currentTarget); };
    $('#vgo', box).onclick = (ev) => { const b = $('#vb', box).value; act(() => api('POST', U + '/verify-id', { verified: true, method: $('#vm', box).value, ...(b ? { birthday: b } : {}) }), 'Документ подтверждён', ev.currentTarget); };
    const vno = $('#vno', box); if (vno) vno.onclick = () => { if (confirm('Снять отметку о проверке документа?')) act(() => api('POST', U + '/verify-id', { verified: false }), 'Отметка снята', vno); };
    const blk = $('#blk', box);
    if (blk) blk.onclick = () => {
      const days = parseInt($('#bd', box).value, 10), reason = $('#br', box).value.trim();
      if (!confirm(`Заблокировать ${fullName(u)}${days ? ' на ' + days + ' дн.' : ' навсегда'}? Клиенту придёт сообщение в боте.`)) return;
      act(() => api('PATCH', U, { isBlocked: true, ...(reason ? { blockReason: reason } : {}), blockDays: days || null }), 'Клиент заблокирован', blk);
    };
    const unb = $('#unb', box); if (unb) unb.onclick = () => act(() => api('PATCH', U, { isBlocked: false }), 'Клиент разблокирован', unb);
    const sup = $('#sup', box); if (sup) sup.onclick = () => nav('support', u.id);
    const tg = $('#tg', box); if (tg) tg.onclick = () => window.open('https://t.me/' + u.username, '_blank');
  }

  let t;
  $('#q', box).oninput = (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value.trim(); page = 1; load(); }, 350); };
  chips(); load();
  if (sel) select(sel);
  const stop = every(30000, async () => { if (!document.hidden && !q) await load(); });
  return () => stop();
}
