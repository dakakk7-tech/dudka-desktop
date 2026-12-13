import { smart, $, $$, api, esc, ago, dt, every, toast, state, pushPref } from './core.js';

export const title = ['Связь с курьерами', 'Обращения курьеров и ответы'];

const PLAIN = new Set(['', 'message', 'text', 'msg', 'chat']);
const DEFAULT_QR = ['Принято, везите', 'Позвоните клиенту', 'Ожидайте, уточняю', 'Заказ готов, забирайте', 'Проверяю адрес, минуту', 'Клиент не отвечает: подождите 5 минут и завершайте', 'Спасибо, хорошая работа!'];
const loadQr = () => { try { const v = JSON.parse(localStorage.getItem('dudka-cq') || 'null'); return Array.isArray(v) ? v : DEFAULT_QR.slice(); } catch (e) { return DEFAULT_QR.slice(); } };
const saveQr = (a) => { try { localStorage.setItem('dudka-cq', JSON.stringify(a)); } catch (e) {} pushPref('all', 'quick', JSON.stringify(a)); };

export function mount(box, nav, arg) {
  let sel = arg || null, threads = [], thread = null, lastKey = '';
  box.style.padding = '0 28px 24px';
  box.innerHTML = `<div class="split">
    <div class="pane card" style="padding:14px"><div class="scroll" id="list"></div></div>
    <div class="pane card" style="padding:18px" id="det"><div class="empty"><div class="big">✉</div>Выберите курьера слева</div></div></div>`;

  function drawList() {
    const el = smart($('#list', box));
    el.innerHTML = threads.length ? threads.map((t, i) => `<div class="row ${t.courierId === sel ? 'on' : ''}" data-c="${esc(t.courierId)}" style="animation-delay:${i * 12}ms">
      <div class="avatar" style="flex:none">${esc((t.name || '?')[0].toUpperCase())}</div>
      <div class="main"><div class="l1">${esc(t.name || 'Курьер')}${t.lastKind && !PLAIN.has(t.lastKind) ? ' <span class="pill" style="--c:#fbbf24">проблема</span>' : ''}</div>
      <div class="l2">${esc(t.last || '')}</div></div>
      <div class="end">${t.unread ? `<span class="badge pulse">${t.unread}</span>` : ''}<small>${ago(t.lastAt)}</small></div></div>`).join('') : '<div class="empty"><div class="big">✓</div>Обращений от курьеров пока нет</div>';
    $$('.row', el).forEach((r) => (r.onclick = () => open(r.dataset.c)));
  }

  async function loadList() {
    const d = await api('GET', '/admin/courier-support');
    threads = d.threads || []; state.cunread = d.unread || 0; drawList();
  }

  async function open(id, keep) {
    sel = id;
    if (!keep) { drawList(); $('#det', box).innerHTML = '<div class="spin"></div>'; }
    try { thread = await api('GET', '/admin/courier-support/' + encodeURIComponent(id)); } catch (e) { $('#det', box).innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    drawThread(keep);
  }

  function drawThread(keep) {
    const t = thread, c = t.courier || {};
    const key = t.messages.length + ':' + (t.messages.at(-1)?.id || '');
    if (keep && key === lastKey) return;
    lastKey = key;
    const draft = keep ? ($('#txt', box)?.value ?? '') : '';
    const m0 = $('#msgs', box);
    const wasBottom = !keep || (m0 && m0.scrollHeight - m0.scrollTop - m0.clientHeight < 80);
    $('#det', box).innerHTML = `<div class="chat">
      <div class="dhead" style="margin-bottom:8px"><div class="avatar">${esc((c.name || '?')[0].toUpperCase())}</div>
        <div><b style="font-size:17px">${esc(c.name || 'Курьер')}</b>
        <div class="muted">${c.phone ? esc(c.phone) : ''}</div></div></div>
      <div class="msgs" id="msgs">${t.messages.map((m) => {
        const prob = m.kind && !PLAIN.has(m.kind);
        const o = m.order;
        return `<div class="bub ${m.fromStaff ? 'out' : 'in'}">${prob ? '<div style="color:#fbbf24;font-weight:700;margin-bottom:2px">⚠ Проблема с заказом</div>' : ''}${esc(m.body || '')}
          ${o ? `<div class="dim" style="margin-top:4px">Заказ №${esc(o.number)}${o.customerName ? ' · ' + esc(o.customerName) : ''}${o.phone ? ' · ' + esc(o.phone) : ''}${o.address ? '<br>' + esc(o.address) : ''} <a href="#" data-o="${esc(o.id)}" style="margin-left:6px">открыть заказ</a></div>` : ''}
          <small>${m.fromStaff && m.staffName ? esc(m.staffName) + ' · ' : ''}${dt(m.createdAt)}</small></div>`;
      }).join('') || '<div class="empty">Переписка пуста</div>'}</div>
      <div class="chips" id="qr" style="margin-top:10px"></div>
      <div class="composer"><textarea class="input" id="txt" rows="2" placeholder="Ответ курьеру. Ctrl+Enter — отправить"></textarea>
        <button class="btn primary" id="send">Отправить</button></div></div>`;
    const txt = $('#txt', box), msgs = $('#msgs', box);
    txt.value = draft;
    if (wasBottom) msgs.scrollTop = msgs.scrollHeight;
    const drawQr = () => {
      const qr = loadQr();
      $('#qr', box).innerHTML = qr.map((x, i) => `<span class="chip" style="display:inline-flex;gap:8px;align-items:center" title="${esc(x)}"><span data-q="${i}" style="cursor:pointer">${esc(x.length > 34 ? x.slice(0, 34) + '…' : x)}</span><span data-qd="${i}" style="cursor:pointer;opacity:.55" title="Убрать">✕</span></span>`).join('')
        + '<button class="chip" id="qadd" title="Сохранить текст из поля как быстрый ответ">＋ Сохранить текст</button>';
      $$('[data-q]', box).forEach((b) => (b.onclick = () => { txt.value = (txt.value ? txt.value + ' ' : '') + qr[+b.dataset.q]; txt.focus(); }));
      $$('[data-qd]', box).forEach((b) => (b.onclick = () => { const a = loadQr(); a.splice(+b.dataset.qd, 1); saveQr(a); drawQr(); }));
      $('#qadd', box).onclick = () => {
        const v = txt.value.trim();
        if (!v) return toast('Сначала напишите текст', 'Он станет быстрым ответом', 'err');
        const a = loadQr(); if (!a.includes(v)) { a.push(v); saveQr(a); }
        drawQr(); toast('Сохранено', 'Быстрый ответ добавлен');
      };
    };
    drawQr();
    $$('[data-o]', box).forEach((a) => (a.onclick = (e) => { e.preventDefault(); nav('orders', a.dataset.o); }));
    const send = async () => {
      const text = txt.value.trim();
      if (!text) return;
      $('#send', box).disabled = true;
      try { await api('POST', '/admin/courier-support/' + encodeURIComponent(sel), { text }); lastKey = ''; await open(sel, true); loadList(); }
      catch (e) { toast('Не отправлено', e.message, 'err'); $('#send', box).disabled = false; }
    };
    $('#send', box).onclick = send;
    txt.onkeydown = (e) => { if (e.key === 'Enter' && e.ctrlKey) send(); };
    if (!keep) txt.focus();
  }

  loadList().catch((e) => { $('#list', box).innerHTML = `<div class="empty">${esc(e.message)}</div>`; });
  const s1 = every(6000, loadList);
  const s2 = every(4000, async () => { if (sel && !document.hidden) await open(sel, true); });
  if (sel) open(sel);
  return () => { s1(); s2(); };
}
