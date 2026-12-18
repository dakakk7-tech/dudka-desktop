// COOWNER_FEE_PC: отчисления основателю (совладелец отмечает «Перевёл», основатель — «Получено»)
import { $, $$, api, esc, money, toast } from './core.js';

export const title = ['Отчисления', 'Процент основателю с выручки города за месяц'];
const ST = { ACCRUING: 'Копится (текущий месяц)', DUE: 'К оплате до 10 числа', SENT: 'Переведено, ждёт подтверждения', CONFIRMED: 'Получено ✓' };

export function mount(box) {
  box.innerHTML = '<div id="fx"><div class="spin" style="margin-top:60px"></div></div>';
  async function load() {
    let d;
    try { d = await api('GET', '/coowner/status'); } catch (e) { $('#fx', box).innerHTML = `<div class="card muted">${esc(e.message || 'Нет доступа')}</div>`; return; }
    $('#fx', box).innerHTML = `
      ${d.role === 'COOWNER' && !d.accepted ? '<div class="card" style="margin-bottom:14px;border-color:var(--warn)">Примите «Условия работы совладельца» в мини-приложении (Управление), иначе админка закрыта.</div>' : ''}
      <div class="card" style="margin-bottom:14px">${d.percent}% выручки города за месяц (выданные заказы без доставки). Оплата — до 10 числа следующего месяца.
      ${d.role === 'FOUNDER' ? `<div style="display:flex;gap:8px;margin-top:10px;max-width:360px"><input class="input" id="fpc" type="number" placeholder="${d.percent}"><button class="btn primary" id="fps">Сохранить %</button></div>` : ''}</div>
      <div class="grid g3">${(d.fees || []).map((f) => `<div class="card kpi ${f.status === 'DUE' ? 'warn' : f.status === 'CONFIRMED' ? 'cy' : ''}">
        <div class="t" style="text-transform:capitalize">${esc(f.monthName)} · ${esc(f.cityName)}</div>
        <div class="n" style="font-size:30px">${money(f.amount)}</div>
        <div class="hint">выручка ${money(f.revenue)} · ${f.percent}%</div>
        <div style="margin:8px 0">${ST[f.status] || f.status}</div>
        ${d.role === 'COOWNER' && f.status === 'DUE' && f.amount > 0 ? `<button class="btn primary" data-a="sent" data-c="${f.city}" data-m="${f.ym}">Перевёл</button>` : ''}
        ${d.role === 'FOUNDER' && (f.status === 'DUE' || f.status === 'SENT') && f.amount > 0 ? `<button class="btn primary" data-a="confirm" data-c="${f.city}" data-m="${f.ym}">Получено</button>` : ''}
      </div>`).join('') || '<div class="card muted">Данных пока нет</div>'}</div>`;
    $$('[data-a]', box).forEach((b) => (b.onclick = async () => {
      if (!confirm(b.dataset.a === 'sent' ? 'Подтвердить, что вы перевели отчисление?' : 'Подтвердить получение?')) return;
      try { await api('POST', `/coowner/fees/${b.dataset.c}/${b.dataset.m}/${b.dataset.a}`, {}); toast('Готово'); load(); } catch (e) { toast('Ошибка', e.message, 'warn'); }
    }));
    const s = $('#fps', box); if (s) s.onclick = async () => { const v = $('#fpc', box).value; if (!v) return; try { await api('PUT', '/coowner/percent', { percent: +v }); toast('Процент сохранён'); load(); } catch (e) { toast('Ошибка', e.message, 'warn'); } };
  }
  load();
  return () => {};
}
