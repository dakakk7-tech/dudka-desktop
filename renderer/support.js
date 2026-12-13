import { smart, $, $$, api, esc, ago, hm, dt, every, toast, state } from './core.js';

export const title = ['Поддержка', 'Обращения клиентов и ответы'];

export function mount(box, nav, arg) {
  let sel = arg || null, items = [], thread = null, lastKey = '';
  box.style.padding = '0 28px 24px';
  box.innerHTML = `<div class="split">
    <div class="pane card" style="padding:14px"><div class="scroll" id="list"></div></div>
    <div class="pane card" style="padding:18px" id="det"><div class="empty"><div class="big">✉</div>Выберите обращение слева</div></div></div>`;

  function drawList() {
    const el = smart($('#list', box));
    el.innerHTML = items.length ? items.map((s, i) => `<div class="row ${s.user.id === sel ? 'on' : ''}" data-u="${esc(s.user.id)}" style="animation-delay:${i * 12}ms">
      <div class="avatar" style="flex:none">${esc((s.user.firstName || '?')[0].toUpperCase())}</div>
      <div class="main"><div class="l1">${esc([s.user.firstName, s.user.lastName].filter(Boolean).join(' ') || 'Клиент')}${s.user.username ? ` <span class="dim">@${esc(s.user.username)}</span>` : ''}</div>
      <div class="l2">${s.fromStaff ? 'Вы: ' : ''}${esc(s.text || '[вложение]')}</div></div>
      <div class="end">${s.waiting ? '<span class="badge pulse">!</span>' : ''}<small>${ago(s.at)}</small></div></div>`).join('') : '<div class="empty"><div class="big">✓</div>Обращений пока нет</div>';
    $$('.row', el).forEach((r) => (r.onclick = () => open(r.dataset.u)));
  }

  async function loadList() {
    const d = await api('GET', '/admin/support');
    items = d.items; state.waiting = d.waiting; drawList();
  }

  async function open(id, keep) {
    sel = id;
    if (!keep) { drawList(); $('#det', box).innerHTML = '<div class="spin"></div>'; }
    try { thread = await api('GET', '/admin/support/' + encodeURIComponent(id)); } catch (e) { $('#det', box).innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    drawThread(keep);
  }

  function drawThread(keep) {
    const t = thread, u = t.user;
    const key = t.items.length + ':' + (t.items.at(-1)?.id || '');
    if (keep && key === lastKey) return;
    lastKey = key;
    const draft = keep ? ($('#txt', box)?.value ?? '') : '';
    const wasBottom = !keep || ($('#msgs', box) && $('#msgs', box).scrollHeight - $('#msgs', box).scrollTop - $('#msgs', box).clientHeight < 80);
    $('#det', box).innerHTML = `<div class="chat">
      <div class="dhead" style="margin-bottom:8px"><div class="avatar">${esc((u.firstName || '?')[0].toUpperCase())}</div>
        <div><b style="font-size:17px">${esc([u.firstName, u.lastName].filter(Boolean).join(' ') || 'Клиент')}</b>
        <div class="muted">${u.username ? '@' + esc(u.username) + ' · ' : ''}${u.phone ? esc(u.phone) + ' · ' : ''}заказов: ${u._count?.orders ?? 0}${u.lastSeenAt ? ' · был ' + ago(u.lastSeenAt) : ''}</div></div></div>
      <div class="msgs" id="msgs">${t.items.map((m) => `<div class="bub ${m.fromStaff ? 'out' : 'in'}">${esc(m.text || '[вложение]')}<small>${m.fromStaff && m.staffName ? esc(m.staffName) + ' · ' : ''}${dt(m.createdAt)}</small></div>`).join('') || '<div class="empty">Переписка пуста</div>'}</div>
      <div class="chips" style="margin-top:10px">${(t.templates || []).map((x, i) => `<button class="chip" data-t="${i}" title="${esc(x)}">${esc(x.length > 34 ? x.slice(0, 34) + '…' : x)}</button>`).join('')}</div>
      <div class="composer"><textarea class="input" id="txt" rows="2" placeholder="Ответ клиенту. Ctrl+Enter — отправить"></textarea>
        ${t.ai ? '<button class="btn" id="ai" title="Черновик ответа от ИИ">✨ Черновик</button>' : ''}<button class="btn primary" id="send">Отправить</button></div></div>`;
    const txt = $('#txt', box), msgs = $('#msgs', box);
    txt.value = draft;
    if (wasBottom) msgs.scrollTop = msgs.scrollHeight;
    $$('[data-t]', box).forEach((b) => (b.onclick = () => { txt.value = (txt.value ? txt.value + ' ' : '') + t.templates[+b.dataset.t]; txt.focus(); }));
    const send = async () => {
      const text = txt.value.trim();
      if (!text) return;
      $('#send', box).disabled = true;
      try { await api('POST', '/admin/support/' + encodeURIComponent(sel), { text }); lastKey = ''; await open(sel, true); loadList(); }
      catch (e) { toast('Не отправлено', e.message, 'err'); $('#send', box).disabled = false; }
    };
    $('#send', box).onclick = send;
    txt.onkeydown = (e) => { if (e.key === 'Enter' && e.ctrlKey) send(); };
    const ai = $('#ai', box);
    if (ai) ai.onclick = async () => {
      ai.disabled = true; ai.textContent = '…';
      try { const r = await api('POST', '/admin/support/' + encodeURIComponent(sel) + '/draft', {}); txt.value = r.text || ''; txt.focus(); }
      catch (e) { toast('Черновик не получен', e.message, 'err'); }
      ai.disabled = false; ai.textContent = '✨ Черновик';
    };
    if (!keep) txt.focus();
  }

  const s1 = every(6000, loadList);
  const s2 = every(4000, async () => { if (sel && !document.hidden) await open(sel, true); });
  if (sel) open(sel);
  return () => { s1(); s2(); };
}
