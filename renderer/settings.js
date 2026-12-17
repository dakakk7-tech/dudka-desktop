import { echeckOn, setEcheck } from './echeck.js';
import { SELLER_KEYS, getSeller, setSeller, stationOn, setStation } from './print.js';
import { autoPrintOn, setAutoPrint, LABEL_SIZES, labelSize, setLabelSize, printLabel, sampleOrder, labelPrinter, setLabelPrinter, checkPrinter } from './print.js';
import { $, $$, esc, state, setSound, setCalm, setTheme, toast, emit, on, pushPref } from './core.js';

export const title = ['Настройки', 'Профиль и параметры программы'];

const ROLES = { FOUNDER: 'Основатель', COOWNER: 'Совладелец', ADMIN: 'Администратор', MANAGER: 'Менеджер', WAREHOUSE: 'Склад' };
const QR_DEFAULT = ['Принято, везите', 'Позвоните клиенту', 'Ожидайте, уточняю', 'Заказ готов, забирайте', 'Проверяю адрес, минуту', 'Клиент не отвечает: подождите 5 минут и завершайте', 'Спасибо, хорошая работа!'];
const loadQr = () => { try { const v = JSON.parse(localStorage.getItem('dudka-cq') || 'null'); return Array.isArray(v) ? v : QR_DEFAULT.slice(); } catch (e) { return QR_DEFAULT.slice(); } };
const saveQr = (a) => { try { localStorage.setItem('dudka-cq', JSON.stringify(a)); } catch (e) {} pushPref('all', 'quick', JSON.stringify(a)); };

export function mount(box) {
  box.style.padding = '0 28px 24px';
  const me = state.me || { name: 'Сотрудник', role: state.role, photo: '' };
  let autostart = null;
  const sw = (id, on) => `<div class="sw ${on ? 'on' : ''}" id="${id}"><i></i></div>`;

  function draw() {
    const calm = document.documentElement.classList.contains('calm');
    box.innerHTML = `<div style="max-width:760px;overflow:auto;height:100%;padding-right:6px">
      <div class="card"><div class="dhead" style="gap:16px">
        <div class="avatar" style="width:72px;height:72px;font-size:30px;position:relative;overflow:hidden;flex:none">${esc((me.name || '?')[0].toUpperCase())}${me.photo ? `<img src="${esc(me.photo)}" alt="" referrerpolicy="no-referrer" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : ''}</div>
        <div><h2 style="margin:0">${esc(me.name)}</h2><div class="muted">${esc(ROLES[me.role] || me.role || '')} · имя и фото берутся из вашего Telegram</div></div></div></div>
      <div class="card" style="margin-top:16px"><h3>Программа</h3>
        <div class="setrow"><div class="st"><b>Звук уведомлений</b><small>Новые заказы, сообщения клиентов и курьеров</small></div>${sw('s-snd', state.sound)}</div>
        <div class="setrow"><div class="st"><b>Печатать наклейку на каждый новый заказ</b><small>Сама, без вопросов, на принтер по умолчанию в Windows. Работает, пока программа открыта</small></div>${sw('s-ap', autoPrintOn())}</div>
        <div class="setrow"><div class="st"><b>Окно с электронным чеком</b><small>Всплывает при новом заказе и когда заказ выдан</small></div>${sw('s-ec', echeckOn())}</div>
        <div class="setrow"><div class="st"><b>Этот компьютер печатает для всех</b><small>Включите на компьютере, где подключён принтер этикеток. Печать с телефона и других устройств придёт сюда</small></div>${sw('s-st', stationOn())}</div>
        <div class="setrow"><div class="st"><b>Принтер этикеток</b><small id="s-pst">Нажмите «Проверить связь»</small></div><div style="display:flex;gap:8px"><select class="input" id="s-prn" style="width:auto;max-width:220px"><option value="">По умолчанию в Windows</option></select><button class="btn sm" id="s-pchk">Проверить связь</button></div></div>
        <div class="setrow"><div class="st"><b>Размер этикетки</b><small>Ширина × высота в мм, написано на упаковке рулона</small></div><div style="display:flex;gap:8px"><select class="input" id="s-lsz" style="width:auto">${LABEL_SIZES.map((x) => `<option value="${x}" ${x === labelSize() ? 'selected' : ''}>${x.replace('x', ' × ')} мм</option>`).join('')}</select><button class="btn sm" id="s-ltest">Пробная</button></div></div>
        <div class="setrow"><div class="st"><b>Светлая тема</b><small>Светлое оформление вместо тёмного</small></div>${sw('s-light', document.documentElement.classList.contains('light'))}</div>
        <div class="setrow"><div class="st"><b>Облегчённый режим</b><small>Без анимаций и размытия: меньше нагрузка, если интерфейс тормозит</small></div>${sw('s-calm', calm)}</div>
        <div class="setrow"><div class="st"><b>Запускать вместе с Windows</b><small>Программа откроется при входе в систему</small></div>${autostart === null ? '<span class="muted">…</span>' : sw('s-auto', autostart)}</div>
      </div>
      <div class="card" style="margin-top:16px"><h3>Реквизиты на чеке</h3>
        <div class="muted" style="margin-bottom:8px">Печатаются в шапке чека. Впишите свои данные, я их не подставляю.</div>
        ${SELLER_KEYS.map(([k, n]) => `<div style="margin-top:8px"><div class="muted" style="font-size:12px">${n}</div><input class="input" data-sl="${k}" value="${esc(getSeller()[k] || '')}"></div>`).join('')}</div>
      <div class="card" style="margin-top:16px"><h3>Быстрые ответы курьерам</h3>
        <div id="qrl"></div>
        <div style="display:flex;gap:8px;margin-top:10px"><input class="input" id="qin" maxlength="200" placeholder="Новая фраза"><button class="btn primary" id="qadd">Добавить</button></div>
        <div style="margin-top:8px"><button class="btn sm" id="qres">Вернуть стандартные</button></div></div>
      <div class="card" style="margin-top:16px"><h3>Безопасность</h3>
        <div class="setrow"><div class="st"><b>Запросить код подтверждения заново</b><small>Код из аутентификатора спрашивается один раз, повторно при смене IP или через 24 часа</small></div><button class="btn" id="s-pass">Сбросить</button></div>
        <div class="setrow"><div class="st"><b>Выйти из программы</b><small>На этом компьютере потребуется новый вход через телефон</small></div><button class="btn danger" id="s-out">Выйти</button></div>
      </div></div>`;
    $('#s-snd', box).onclick = () => { setSound(!state.sound); emit('sound-changed'); draw(); };
    $('#s-ec', box).onclick = () => { setEcheck(!echeckOn()); draw(); };
    $$('[data-sl]', box).forEach((i) => (i.onchange = () => { const v = getSeller(); v[i.dataset.sl] = i.value.trim(); setSeller(v); }));
    $('#s-st', box).onclick = () => { setStation(!stationOn()); draw(); };
    const pchk = async () => {
      const st = $('#s-pst', box), sel = $('#s-prn', box);
      st.textContent = 'Проверяю…';
      const r = await checkPrinter();
      sel.innerHTML = '<option value="">По умолчанию в Windows</option>' + (r.list || []).map((x) => `<option value="${esc(x.name)}" ${x.name === labelPrinter() ? 'selected' : ''}>${esc(x.title)}</option>`).join('');
      st.textContent = (r.ok ? '✅ ' : '⚠️ ') + r.text;
    };
    $('#s-pchk', box).onclick = pchk;
    $('#s-prn', box).onchange = (e) => { setLabelPrinter(e.target.value); pchk(); };
    pchk();
    $('#s-lsz', box).onchange = (e) => setLabelSize(e.target.value);
    $('#s-ltest', box).onclick = () => printLabel(sampleOrder(), false);
    $('#s-ap', box).onclick = () => { setAutoPrint(!autoPrintOn()); draw(); };
    $('#s-light', box).onclick = () => { setTheme(!document.documentElement.classList.contains('light')); draw(); };
    $('#s-calm', box).onclick = () => { setCalm(!document.documentElement.classList.contains('calm')); draw(); };
    const au = $('#s-auto', box);
    if (au) au.onclick = async () => { try { autostart = await window.dudka.setAutostart(!autostart); } catch (e) { toast('Не получилось', 'Не удалось изменить автозапуск', 'err'); } draw(); };
    drawQr();
    $('#s-pass', box).onclick = async () => { await window.dudka.setPass(''); toast('Готово', 'Код спросят при следующем действии'); };
    $('#s-out', box).onclick = () => { if (confirm('Выйти из программы на этом компьютере?')) emit('logout'); };
  }

  function drawQr() {
    const qr = loadQr();
    $('#qrl', box).innerHTML = qr.length ? qr.map((x, i) => `<div class="setrow" style="padding:8px 0"><div class="st">${esc(x)}</div><button class="btn sm" data-d="${i}" title="Удалить">✕</button></div>`).join('') : '<span class="muted">Фраз нет</span>';
    $$('[data-d]', box).forEach((b) => (b.onclick = () => { const a = loadQr(); a.splice(+b.dataset.d, 1); saveQr(a); drawQr(); }));
    const add = () => { const v = $('#qin', box).value.trim(); if (!v) return; const a = loadQr(); if (!a.includes(v)) a.push(v); saveQr(a); $('#qin', box).value = ''; drawQr(); };
    $('#qadd', box).onclick = add;
    $('#qin', box).onkeydown = (e) => { if (e.key === 'Enter') add(); };
    $('#qres', box).onclick = () => { saveQr(QR_DEFAULT.slice()); drawQr(); };
  }

  const offq = on('quick-changed', () => { if ($('#qrl', box)) drawQr(); });
  draw();
  window.dudka.getAutostart().then((v) => { autostart = !!v; draw(); }).catch(() => { autostart = false; draw(); });
  return () => { offq(); };
}
