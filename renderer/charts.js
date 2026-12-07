// Лёгкие графики на SVG: столбцы с подсказкой, кольцевая диаграмма.
import { esc } from './core.js';

export const compact = (n) => {
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',') + ' млн';
  if (a >= 1e3) return (n / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace('.', ',') + ' тыс';
  return String(Math.round(n));
};

export function bars(box, series, key, fmtVal, color = 'url(#bg)') {
  const W = 1000, H = 280, L = 54, R = 10, T = 12, B = 30;
  const pw = W - L - R, ph = H - T - B;
  const max = Math.max(1, ...series.map((s) => s[key]));
  const nice = (() => { const p = 10 ** Math.floor(Math.log10(max)); const m = max / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; })();
  const n = series.length, step = pw / Math.max(1, n), bw = Math.max(2, step * 0.68);
  const grid = [0, 1, 2, 3, 4].map((i) => {
    const v = (nice / 4) * i, y = T + ph - (v / nice) * ph;
    return `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#223040" stroke-dasharray="${i ? '3 5' : '0'}"/><text x="${L - 8}" y="${y + 4}" text-anchor="end" fill="#5d6d82" font-size="11">${compact(v)}</text>`;
  }).join('');
  const every = Math.max(1, Math.ceil(n / 8));
  const xs = series.map((s, i) => {
    const x = L + step * i + step / 2;
    return i % every === 0 ? `<text x="${x}" y="${H - 8}" text-anchor="middle" fill="#5d6d82" font-size="11">${s.date.slice(8)}.${s.date.slice(5, 7)}</text>` : '';
  }).join('');
  const rects = series.map((s, i) => {
    const h = (s[key] / nice) * ph, x = L + step * i + (step - bw) / 2;
    return `<rect x="${x}" y="${T + ph - h}" width="${bw}" height="${Math.max(h, s[key] ? 2 : 0)}" rx="${Math.min(4, bw / 2)}" fill="${color}"/>`;
  }).join('');
  const hit = series.map((s, i) => `<rect class="hit" data-i="${i}" x="${L + step * i}" y="${T}" width="${step}" height="${ph}" fill="transparent"/>`).join('');
  box.innerHTML = `<div style="position:relative"><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d946ef"/><stop offset="1" stop-color="#22d3ee" stop-opacity=".55"/></linearGradient></defs>
    ${grid}${rects}${xs}${hit}</svg><div class="tip" style="display:none"></div></div>`;
  const tip = box.querySelector('.tip'), wrap = box.firstElementChild;
  box.querySelectorAll('.hit').forEach((r) => {
    r.onmouseenter = () => {
      const s = series[+r.dataset.i];
      tip.innerHTML = `<b>${esc(s.date.split('-').reverse().join('.'))}</b><br>${fmtVal(s)}`;
      tip.style.display = 'block';
    };
    r.onmousemove = (e) => {
      const b = wrap.getBoundingClientRect();
      tip.style.left = Math.min(b.width - 150, e.clientX - b.left + 12) + 'px';
      tip.style.top = Math.max(0, e.clientY - b.top - 54) + 'px';
    };
    r.onmouseleave = () => { tip.style.display = 'none'; };
  });
}

export function donut(entries, total) {
  const R = 54, C = 2 * Math.PI * R;
  let off = 0;
  const arcs = entries.filter((e) => e.value > 0).map((e) => {
    const len = (e.value / total) * C;
    const s = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${e.color}" stroke-width="18" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`;
    off += len;
    return s;
  }).join('');
  return `<svg viewBox="0 0 140 140" style="width:150px;height:150px;flex:none"><circle cx="70" cy="70" r="${R}" fill="none" stroke="#17212c" stroke-width="18"/>${arcs}
    <text x="70" y="68" text-anchor="middle" fill="#e9eff7" font-size="24" font-weight="800">${total}</text><text x="70" y="86" text-anchor="middle" fill="#8696ab" font-size="11">заказов</text></svg>`;
}
