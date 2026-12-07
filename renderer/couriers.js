import { $, api, esc, every, ago, hm } from './core.js';

export const title = ['Курьеры', 'Карта в реальном времени'];

const ML_JS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js';
const ML_CSS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css';
const STALE_MS = 2 * 60 * 1000;

function loadMapLibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  return new Promise((res, rej) => {
    if (!document.getElementById('ml-css')) {
      const l = document.createElement('link'); l.id = 'ml-css'; l.rel = 'stylesheet'; l.href = ML_CSS; document.head.appendChild(l);
    }
    const s = document.createElement('script'); s.src = ML_JS; s.async = true;
    s.onload = () => (window.maplibregl ? res(window.maplibregl) : rej(new Error('maplibre')));
    s.onerror = () => rej(new Error('maplibre'));
    document.head.appendChild(s);
  });
}

function kind(c) {
  const stale = !c.at || Date.now() - new Date(c.at).getTime() > STALE_MS;
  if (c.lunch) return c.lunch.overdue ? ['#ef4444', 'обед просрочен'] : ['#3b82f6', 'обед'];
  if (c.orders.length) return ['#f59e0b', 'с заказом'];
  if (stale && c.onShift) return ['#64748b', 'нет связи'];
  return ['#22c55e', 'свободен'];
}

export function mount(box) {
  box.style.padding = '0 28px 24px';
  box.innerHTML = `<div style="display:grid;grid-template-columns:1fr 340px;gap:16px;height:100%;min-height:0">
    <div class="mapwrap"><div id="map"></div><div class="mapnote" id="note">Загружаю карту…</div>
      <div class="legend"><span><i style="background:#22c55e"></i>свободен</span><span><i style="background:#f59e0b"></i>с заказом</span><span><i style="background:#3b82f6"></i>обед</span><span><i style="background:#ef4444"></i>обед просрочен</span><span><i style="background:#64748b"></i>нет связи</span></div></div>
    <div class="card pane" style="padding:14px"><div class="scroll" id="list"></div></div></div>`;
  let map = null, ml = null, fitted = false, data = [];
  const marks = new Map();

  loadMapLibre().then((m) => {
    ml = m;
    map = new m.Map({ container: 'map', style: 'https://tiles.openfreemap.org/styles/liberty', center: [37.62, 55.75], zoom: 10, attributionControl: { compact: true } });
    map.addControl(new m.NavigationControl({ showCompass: false }), 'top-right');
    map.on('load', () => { $('#note', box).remove(); drawMarks(); });
  }).catch(() => { const n = $('#note', box); if (n) n.textContent = 'Карта не загрузилась. Список справа работает.'; });

  function drawMarks() {
    if (!map) return;
    const seen = new Set();
    const pts = [];
    for (const c of data) {
      if (c.lat == null || c.lon == null) continue;
      seen.add(c.id);
      const [color, label] = kind(c);
      let m = marks.get(c.id);
      const html = `<b>${esc(c.name)}</b><br>${label}${c.orders.length ? '<br>заказов: ' + c.orders.length : ''}${c.at ? '<br><small>' + ago(c.at) + '</small>' : ''}`;
      if (!m) {
        const el = document.createElement('div'); el.className = 'mk';
        m = { el, cur: [c.lon, c.lat], to: [c.lon, c.lat], marker: new ml.Marker({ element: el }).setLngLat([c.lon, c.lat]).setPopup(new ml.Popup({ offset: 14 }).setHTML(`<div style="color:#111">${html}</div>`)).addTo(map) };
        marks.set(c.id, m);
      } else { m.to = [c.lon, c.lat]; m.marker.getPopup().setHTML(`<div style="color:#111">${html}</div>`); }
      m.el.style.background = color;
      m.el.style.borderColor = color === '#64748b' ? '#ef4444' : '#fff';
      pts.push([c.lon, c.lat]);
    }
    for (const [id, m] of marks) if (!seen.has(id)) { m.marker.remove(); marks.delete(id); }
    if (!fitted && pts.length) {
      fitted = true;
      if (pts.length === 1) map.jumpTo({ center: pts[0], zoom: 14 });
      else { const b = new ml.LngLatBounds(pts[0], pts[0]); pts.forEach((p) => b.extend(p)); map.fitBounds(b, { padding: 80, maxZoom: 15, duration: 600 }); }
    }
  }
  let raf;
  const anim = () => {
    for (const m of marks.values()) {
      m.cur = [m.cur[0] + (m.to[0] - m.cur[0]) * 0.18, m.cur[1] + (m.to[1] - m.cur[1]) * 0.18];
      m.marker.setLngLat(m.cur);
    }
    raf = requestAnimationFrame(anim);
  };
  raf = requestAnimationFrame(anim);

  function drawList() {
    $('#list', box).innerHTML = data.length ? data.map((c, i) => {
      const [color, label] = kind(c);
      return `<div class="row" data-id="${esc(c.id)}" style="animation-delay:${i * 15}ms"><span class="dot" style="background:${color};box-shadow:0 0 10px ${color}"></span>
        <div class="main"><div class="l1">${esc(c.name)}</div>
        <div class="l2">${label}${c.orders.length ? ' · №' + c.orders.map((o) => o.number).join(', №') : ''}${c.lunch ? ' · с ' + hm(c.lunch.startedAt) : ''}</div></div>
        <div class="end"><small>${c.at ? ago(c.at) : '—'}</small></div></div>`;
    }).join('') : '<div class="empty"><div class="big">·</div>Сейчас никто не на смене</div>';
    box.querySelectorAll('.row').forEach((r) => (r.onclick = () => {
      const c = data.find((x) => x.id === r.dataset.id);
      if (map && c && c.lat != null) { map.flyTo({ center: [c.lon, c.lat], zoom: 15 }); marks.get(c.id)?.marker.togglePopup(); }
    }));
  }

  const stop = every(2000, async () => { const d = await api('GET', '/admin/courier-map'); data = d.items; drawList(); drawMarks(); });
  return () => { stop(); cancelAnimationFrame(raf); if (map) map.remove(); };
}
