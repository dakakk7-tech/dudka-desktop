// RAFFLE_PC: розыгрыши в программе — список, создание, участники и проведение с анимацией
import { $, $$, api, esc, money, toast } from './core.js';

export const title = ['Розыгрыши', 'Билеты за покупки, условия, проведение итогов'];
const ST = { ACTIVE: 'Идёт', DRAWING: 'Проводится', DONE: 'Проведён', CANCELLED: 'Отменён', DRAFT: 'Черновик' };
const dt = (s) => (s ? new Date(s).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const loc = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function mount(box) {
  let list = [], form = false;
  box.innerHTML = `<div style="display:flex;gap:10px;margin-bottom:16px"><button class="btn primary" id="rnew">+ Новый розыгрыш</button><button class="btn" id="rref">Обновить</button></div><div id="rform"></div><div id="rlist"><div class="spin" style="margin-top:60px"></div></div>`;
  $('#rref', box).onclick = load;
  $('#rnew', box).onclick = () => { form = !form; drawForm(); };

  function drawForm() {
    const f = $('#rform', box);
    if (!form) { f.innerHTML = ''; return; }
    const now = new Date(), wk = new Date(Date.now() + 7 * 864e5);
    f.innerHTML = `<div class="card" style="margin-bottom:16px;display:grid;gap:10px;grid-template-columns:1fr 1fr">
      <input class="input" id="ft" placeholder="Название" value="Новогодний розыгрыш">
      <input class="input" id="fp" placeholder="Приз">
      <label class="muted" style="grid-column:1/-1">Вид розыгрыша<select class="input" id="fmode"><option value="TICKETS">С билетами за покупки</option><option value="FREE">Без билетов: участвуют бесплатно кнопкой, шансы равные</option></select></label>
      <label class="muted" id="fpl">1 билет за каждые, ₽<input class="input" id="fprice" type="number" value="1000"></label>
      <label class="muted">Победителей<input class="input" id="fw" type="number" value="1"></label>
      <label class="muted">Заказы с<input class="input" id="fs" type="datetime-local" value="${loc(now)}"></label>
      <label class="muted">Заказы по<input class="input" id="fe" type="datetime-local" value="${loc(wk)}"></label>
      <label class="muted">Итоги автоматически (пусто — вручную)<input class="input" id="fd" type="datetime-local" value="${loc(new Date(wk.getTime() + 36e5))}"></label>
      <label class="muted" style="display:flex;align-items:center;gap:8px;margin-top:22px"><input type="checkbox" id="fsub" checked> Только подписчики новостного канала</label>
      <textarea class="input" id="fdesc" rows="3" placeholder="Описание (необязательно)" style="grid-column:1/-1"></textarea>
      <div style="grid-column:1/-1;display:flex;gap:10px"><button class="btn primary" id="fok">Создать</button><span class="muted" style="align-self:center">Фото, кнопки и условия можно добавить в мини-приложении.</span></div></div>`;
    $('#fmode', f).onchange = (e) => { $('#fpl', f).style.visibility = e.target.value === 'FREE' ? 'hidden' : ''; };
    $('#fok', f).onclick = async () => {
      const v = (id) => $(id, f).value;
      if (!v('#fp').trim()) return toast('Укажите приз', '', 'warn');
      try {
        await api('POST', '/admin/raffles', { mode: v('#fmode'), title: v('#ft'), prize: v('#fp'), description: v('#fdesc') || null, ticketPrice: +v('#fprice'), winnersCount: +v('#fw'), startsAt: new Date(v('#fs')), endsAt: new Date(v('#fe')), drawAt: v('#fd') ? new Date(v('#fd')) : null, requireSub: $('#fsub', f).checked });
        toast('Розыгрыш создан'); form = false; drawForm(); load();
      } catch (e) { toast('Не получилось', e.message, 'warn'); }
    };
  }

  function draw() {
    const el = $('#rlist', box);
    if (!list.length) { el.innerHTML = '<div class="card muted">Розыгрышей пока нет</div>'; return; }
    el.innerHTML = list.map((r) => `<div class="card" style="margin-bottom:14px;display:flex;gap:16px">
      ${r.imageUrl ? `<img src="${esc(r.imageUrl.startsWith('http') ? r.imageUrl : 'https://45-10-219-56.sslip.io' + r.imageUrl)}" style="width:120px;height:120px;object-fit:cover;border-radius:14px;flex:none" onerror="this.remove()">` : ''}
      <div style="flex:1;min-width:0">
        <div style="display:flex;gap:10px;align-items:center"><b style="font-size:18px">${esc(r.title)}</b><span class="pill">${ST[r.status] || r.status}${{ AMR: ' · Амурск', KHV: ' · Хабаровск' }[r.city] || (r.city !== 'KMS' && window.__dudkaCities && window.__dudkaCities[r.city] ? ' · ' + esc(window.__dudkaCities[r.city].short) : '')}</span></div>
        <div style="margin:4px 0">Приз: <b>${esc(r.prize)}</b> · победителей ${r.winnersCount}</div>
        <div class="muted" style="font-size:13px">${r.mode === 'FREE' ? 'Без билетов · участие' : `1 билет / ${money(r.ticketPrice)} · заказы`} ${dt(r.startsAt)} — ${dt(r.endsAt)} · итоги: ${r.drawAt ? dt(r.drawAt) : 'вручную'}</div>
        <div style="margin-top:8px;display:flex;gap:18px">${r.mode === 'FREE' ? '' : `<span>Билетов: <b>${r.totalTickets}</b></span>`}<span>Участников: <b>${r.participants}</b></span></div>
        ${r.status === 'DONE' ? `<div style="margin-top:8px">${(r.winners || []).map((w) => `🏆 ${w.place}. ${esc(w.name)}${w.username ? ' @' + esc(w.username) : ''} — ${r.mode === 'FREE' ? 'участник' : 'билет'} №${w.ticket}${w.prize ? ` · ${esc(w.prize)}${w.bonus ? ' (начислено)' : ''}` : ''}`).join('<br>') || '<span class="muted">Участников не было</span>'}</div>` : ''}
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
          <button class="btn" data-p="${r.id}">Участники</button><button class="btn" data-x="${r.id}">Скачать Excel</button>
          ${r.status === 'ACTIVE' ? `<button class="btn primary" data-d="${r.id}">Провести сейчас</button><button class="btn" data-pub="${r.id}">${r.postedAt ? 'Опубликовать ещё раз' : 'Опубликовать в канал'}</button><button class="btn danger" data-c="${r.id}">Отменить</button>` : ''}
        </div>
        <div id="pp-${r.id}"></div>
      </div></div>`).join('');
    $$('[data-p]', el).forEach((b) => (b.onclick = () => parts(b.dataset.p)));
    $$('[data-d]', el).forEach((b) => (b.onclick = () => drawRaffle(list.find((x) => x.id === b.dataset.d))));
    $$('[data-pub]', el).forEach((b) => (b.onclick = async () => { try { await api('POST', `/admin/raffles/${b.dataset.pub}/publish`); toast('Анонс опубликован в канале'); load(); } catch (e) { toast('Не получилось', e.message, 'warn'); } }));
    $$('[data-x]', el).forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      try {
        const d = await api('POST', `/admin/raffles/${b.dataset.x}/export`, { download: true });
        const bytes = Uint8Array.from(atob(d.base64), (c) => c.charCodeAt(0));
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        a.download = d.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      } catch (e) { toast('Не получилось', e.message, 'warn'); }
      b.disabled = false;
    }));
    $$('[data-c]', el).forEach((b) => (b.onclick = async () => { if (!confirm('Отменить розыгрыш?')) return; try { await api('POST', `/admin/raffles/${b.dataset.c}/cancel`); load(); } catch (e) { toast('Ошибка', e.message, 'warn'); } }));
  }

  async function parts(id) {
    const el = $('#pp-' + id, box);
    if (el.innerHTML) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="spin"></div>';
    try {
      const d = await api('GET', `/admin/raffles/${id}/participants`);
      el.innerHTML = `<div style="margin-top:10px;max-height:260px;overflow:auto">${d.participants.map((p) => `<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--line)"><span>${esc([p.user.firstName, p.user.lastName].filter(Boolean).join(' ') || 'Клиент')}${p.user.username ? ' <span class="muted">@' + esc(p.user.username) + '</span>' : ''}</span><b>${p.tickets} бил.</b></div>`).join('') || '<span class="muted">Пока нет билетов</span>'}</div>`;
    } catch (e) { el.innerHTML = `<div class="muted">${esc(e.message)}</div>`; }
  }

  /** Проведение с барабаном: номера крутятся, затем открываются победители */
  async function drawRaffle(r) {
    if (!confirm(`Провести «${r.title}» сейчас? Это нельзя отменить.`)) return;
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="card modal" style="width:560px;text-align:center;padding:36px">
      <div class="muted" style="letter-spacing:3px;text-transform:uppercase;font-size:12px">Розыгрыш · ${esc(r.prize)}</div>
      <div id="drum" style="font-size:96px;font-weight:900;margin:22px 0;font-variant-numeric:tabular-nums;background:linear-gradient(90deg,#d946ef,#22d3ee);-webkit-background-clip:text;color:transparent">№0</div>
      <div id="dres" style="min-height:60px;font-size:18px"></div>
      <button class="btn" id="dx" style="margin-top:16px;display:none">Закрыть</button></div>`;
    document.body.appendChild(ov);
    const drum = $('#drum', ov), max = Math.max(1, r.totalTickets);
    let spin = true; const t0 = Date.now();
    (function tick() { if (!spin) return; drum.textContent = '№' + (1 + Math.floor(Math.random() * max)); const el = Date.now() - t0; setTimeout(tick, 40 + Math.min(260, el / 15)); })();
    let res = null, err = null;
    try { [res] = await Promise.all([api('POST', `/admin/raffles/${r.id}/draw`), new Promise((ok) => setTimeout(ok, 3500))]); } catch (e) { err = e; }
    spin = false;
    if (err) { drum.textContent = '—'; $('#dres', ov).innerHTML = `<span style="color:var(--danger)">${esc(err.message)}</span>`; }
    else {
      const ws = res.winners || [];
      drum.textContent = ws[0] ? '№' + ws[0].ticket : '—';
      $('#dres', ov).innerHTML = ws.length ? ws.map((w) => `🏆 <b>${w.place}. ${esc(w.name)}</b>${w.username ? ' @' + esc(w.username) : ''} — ${r.mode === 'FREE' ? 'участник' : 'билет'} №${w.ticket}${w.prize ? ` · ${esc(w.prize)}${w.bonus ? ' (начислено)' : ''}` : ''}`).join('<br>') + '<div class="muted" style="font-size:13px;margin-top:8px">Победителям ушли сообщения, итоги опубликованы в канале.</div>' : 'Участников не было — победителей нет';
    }
    const x = $('#dx', ov); x.style.display = ''; x.onclick = () => { ov.remove(); load(); };
  }

  async function load() {
    try { list = (await api('GET', '/admin/raffles')).raffles || []; draw(); }
    catch (e) { $('#rlist', box).innerHTML = `<div class="card muted">${esc(e.message || 'Нет доступа')}</div>`; }
  }
  load();
  return () => {};
}
