import { $, api, esc, every } from './core.js';

export const title = ['Сервер', 'Состояние магазина и связи'];

const gb = (b) => (b / 1073741824).toFixed(1).replace('.', ',') + ' ГБ';
const dur = (s) => { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d} д ${h} ч` : h ? `${h} ч ${m} мин` : `${m} мин`; };
const lvl = (v, warn, bad) => (v >= bad ? 'bad' : v >= warn ? 'warn' : 'ok');
const COL = { ok: '#34d399', warn: '#fbbf24', bad: '#f87171' };

export function judge(s) {
  const out = [];
  if (s.dbMs != null && s.dbMs > 800) out.push('база отвечает медленно');
  if (s.telegramMs == null || s.telegramMs > 3000) out.push('Telegram отвечает медленно или недоступен');
  if (s.disk && s.disk.used / s.disk.total > 0.9) out.push('на диске мало места');
  if (s.memory && s.memory.used / s.memory.total > 0.92) out.push('не хватает памяти');
  if (s.load / Math.max(1, s.cores) > 1.5) out.push('высокая нагрузка процессора');
  return out;
}

export function mount(box) {
  box.innerHTML = '<div id="body"><div class="spin" style="margin-top:60px"></div></div>';
  const bar = (frac, lv) => `<div style="height:8px;border-radius:8px;background:#17212c;margin-top:12px"><div style="height:100%;width:${Math.min(100, Math.round(frac * 100))}%;border-radius:8px;background:${COL[lv]};transition:width .5s"></div></div>`;
  const tile = (t, big, sub, frac, lv) => `<div class="card"><h3>${t}</h3><div style="display:flex;align-items:center;gap:10px"><span class="dot" style="background:${COL[lv]};box-shadow:0 0 10px ${COL[lv]}"></span><div style="font-size:30px;font-weight:800">${big}</div></div><div class="muted" style="margin-top:4px">${sub}</div>${frac == null ? '' : bar(frac, lv)}</div>`;

  const stop = every(5000, async () => {
    let s;
    try { s = await api('GET', '/admin/server'); } catch (e) { $('#body', box).innerHTML = `<div class="card"><div class="empty"><div class="big">⛔</div>${esc(e.message)}</div></div>`; return; }
    const problems = judge(s);
    const memF = s.memory.used / s.memory.total, diskF = s.disk ? s.disk.used / s.disk.total : null, loadF = s.load / Math.max(1, s.cores);
    $('#body', box).innerHTML = `
      <div class="card" style="margin-bottom:16px;border-color:${problems.length ? 'rgba(248,113,113,.5)' : 'rgba(52,211,153,.4)'}">
        <div style="display:flex;align-items:center;gap:12px"><span class="dot ${problems.length ? 'off' : ''}"></span>
        <b style="font-size:18px">${problems.length ? 'Есть проблемы: ' + esc(problems.join(', ')) : 'Всё работает нормально'}</b></div></div>
      <div class="grid g3">
        ${tile('База данных', s.dbMs + ' мс', 'время ответа', null, lvl(s.dbMs, 200, 800))}
        ${tile('Telegram', s.telegramMs == null ? 'нет связи' : s.telegramMs + ' мс', 'связь ' + esc(s.telegramVia), null, s.telegramMs == null ? 'bad' : lvl(s.telegramMs, 1500, 3000))}
        ${tile('Нагрузка процессора', s.load.toFixed(2).replace('.', ','), `ядер: ${s.cores}`, Math.min(1, loadF), lvl(loadF, 0.8, 1.5))}
        ${tile('Память', Math.round(memF * 100) + '%', `${gb(s.memory.used)} из ${gb(s.memory.total)}`, memF, lvl(memF, 0.8, 0.92))}
        ${s.disk ? tile('Диск с фото', Math.round(diskF * 100) + '%', `${gb(s.disk.used)} из ${gb(s.disk.total)}`, diskF, lvl(diskF, 0.8, 0.9)) : tile('Диск', '—', 'нет данных', null, 'ok')}
        ${tile('Работает без перезапуска', dur(s.appUptime), 'сервер включён: ' + dur(s.serverUptime), null, 'ok')}
      </div>`;
  });
  return () => stop();
}
