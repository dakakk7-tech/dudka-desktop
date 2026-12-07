import { $, api, esc, every, ago, hm } from './core.js';

export const title = ['Курьеры', 'Живая карта: кто где едет'];

const ML_JS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js';
const ML_CSS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css';
const STALE_MS = 2 * 60 * 1000;
const MAN = '<svg viewBox="0 0 32 40" class="cm-man"><rect x="19" y="24" width="10" height="11" rx="2.5" fill="rgba(0,0,0,.28)"/><circle cx="16" cy="11" r="6.5" fill="#fff"/><path d="M4 37c0-8.5 5-14 12-14s12 5.5 12 14z" fill="#fff"/></svg>';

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

const GEO_KEY = 'dudka-geo-v1';
let geo = {};
try { geo = JSON.parse(localStorage.getItem(GEO_KEY) || '{}'); } catch { geo = {}; }
const geoQ = []; let geoBusy = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Адрес текстом → [lon, lat]. Очередь раз в 1.1 с (правила OpenStreetMap), результат запоминается */
export function geocode(addr) {
  const key = String(addr || '').trim().toLowerCase();
  if (!key) return Promise.resolve(null);
  if (key in geo) return Promise.resolve(geo[key]);
  return new Promise((res) => { geoQ.push({ key, addr: String(addr).trim(), res }); pump(); });
}
async function pump() {
  if (geoBusy) return;
  geoBusy = true;
  while (geoQ.length) {
    const j = geoQ.shift();
    if (j.key in geo) { j.res(geo[j.key]); continue; }
    let v = null;
    try {
      const q = /владивосток/i.test(j.addr) ? j.addr : j.addr + ', Владивосток';
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ru&accept-language=ru&q=' + encodeURIComponent(q));
      if (r.ok) {
        const a = await r.json();
        if (a && a[0]) v = [Number(a[0].lon), Number(a[0].lat)];
        geo[j.key] = v;
        try { localStorage.setItem(GEO_KEY, JSON.stringify(geo)); } catch { /* ignore */ }
      }
    } catch { /* нет сети: попробуем позже */ }
    j.res(v);
    await sleep(1100);
  }
  geoBusy = false;
}
async function osrm(a, b) {
  const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson`);
  if (!r.ok) return null;
  const d = await r.json();
  const rt = d.routes && d.routes[0];
  return rt ? { line: rt.geometry.coordinates, km: rt.distance / 1000, min: rt.duration / 60 } : null;
}

export function kind(c) {
  const stale = !c.at || Date.now() - new Date(c.at).getTime() > STALE_MS;
  if (c.lunch) return c.lunch.overdue ? ['#ef4444', 'обед просрочен'] : ['#3b82f6', 'обед'];
  if (stale && c.onShift) return ['#64748b', 'нет связи'];
  if (c.orders.length) return ['#f59e0b', 'с заказом'];
  return ['#22c55e', 'свободен'];
}

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const okImg = (u) => typeof u === 'string' && /^data:image\/[a-z+.-]+;base64,/i.test(u) && u.length < 200000;
const stars = (c) => (num(c.rating) ? `<span class="stars">★ ${num(c.rating).toFixed(1)}<small> (${num(c.rated)})</small></span>` : '');
const ava = (c) => (okImg(c.thumb) ? `<img src="${esc(c.thumb)}" alt="">` : MAN);
const mins = (iso) => (iso ? Math.max(0, (Date.now() - new Date(iso).getTime()) / 60000) : null);
const hm2 = (m) => (m >= 60 ? Math.floor(m / 60) + 'ч ' + String(Math.floor(m % 60)).padStart(2, '0') + 'м' : Math.floor(m) + ' мин');
/** самый давний заказ, с которым курьер уже выехал */
const way = (c) => { const v = (c.orders || []).map((o) => mins(o.startedAt)).filter((x) => x != null); return v.length ? Math.max(...v) : null; };
const wayCls = (m) => (m > 45 ? 'late' : m > 30 ? 'slow' : '');
const dist = (a, b) => {
  const R = 6371000, r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

export function markerEl() {
  const el = document.createElement('div');
  el.className = 'cm';
  el.innerHTML = `<div class="cm-tag"></div><div class="cm-pin">${MAN}<span class="cm-bdg"></span></div>`;
  return el;
}
export function paint(el, c, [color, label], speed) {
  const wm = way(c);
  el.querySelector('.cm-tag').innerHTML = esc(c.name) + (wm != null ? ` <b class="cm-tm ${wayCls(wm)}">⏱${Math.floor(wm)}м</b>` : '') + (num(c.rating) ? ` <b class="cm-st">★${num(c.rating).toFixed(1)}</b>` : '');
  const man = el.querySelector('.cm-man, .cm-img'); const has = okImg(c.thumb), want = has ? 'img' : 'svg';
  if (man && man.tagName.toLowerCase() !== want) { const t = document.createElement('div'); t.innerHTML = has ? `<img class="cm-img" src="${esc(c.thumb)}" alt="">` : MAN; man.replaceWith(t.firstChild); } else if (has && man && man.src !== c.thumb) man.src = c.thumb;
  el.querySelector('.cm-pin').style.setProperty('--c', color);
  el.classList.toggle('walk', speed > 1.5);
  el.classList.toggle('lost', label === 'нет связи');
  el.classList.toggle('order', c.orders.length > 0 && label === 'с заказом');
  const b = el.querySelector('.cm-bdg');
  const txt = c.lunch ? '☕' : label === 'нет связи' ? '!' : c.orders.length ? String(c.orders.length) : '';
  b.textContent = txt; b.style.display = txt ? '' : 'none';
}

export function mount(box) {
  box.style.padding = '0 28px 24px';
  box.innerHTML = `<div style="display:grid;grid-template-columns:1fr 360px;gap:16px;height:100%;min-height:0">
    <div class="mapwrap"><div id="map"></div><div class="mapnote" id="note">Загружаю карту…</div>
      <button class="btn sm" id="all" style="position:absolute;left:12px;top:12px;z-index:2;background:rgba(10,14,19,.88)">Показать всех</button>
      <div class="legend"><span><i style="background:#22c55e"></i>свободен</span><span><i style="background:#f59e0b"></i>с заказом</span><span><i style="background:#3b82f6"></i>обед</span><span><i style="background:#ef4444"></i>обед просрочен</span><span><i style="background:#64748b"></i>нет связи</span></div></div>
    <div class="card pane" style="padding:14px"><div class="scroll" id="list"></div></div></div>`;
  let map = null, ml = null, fitted = false, data = [], follow = null, sel = null, ready = false;
  const marks = new Map(), hist = new Map(), dest = new Map(), dmarks = new Map();

  const track = (c) => {
    if (c.lat == null || c.lon == null) return;
    const h = hist.get(c.id) || [], last = h.at(-1), ll = [c.lon, c.lat];
    const t = c.at ? new Date(c.at).getTime() : Date.now();
    if (!last || (dist(last.ll, ll) > 6 && t > last.t)) { h.push({ ll, t }); if (h.length > 80) h.shift(); }
    hist.set(c.id, h);
  };
  const speed = (id) => {
    const h = hist.get(id);
    if (!h || h.length < 2 || Date.now() - h.at(-1).t > 90000) return 0;
    const a = h.at(-2), b = h.at(-1), dt = (b.t - a.t) / 3600000;
    const v = dt > 0 ? dist(a.ll, b.ll) / 1000 / dt : 0;
    return v > 90 ? 0 : v;
  };

  loadMapLibre().then((m) => {
    ml = m;
    map = new m.Map({ container: 'map', style: 'https://tiles.openfreemap.org/styles/liberty', center: [131.8855, 43.1155], zoom: 10, attributionControl: { compact: true } });
    map.addControl(new m.NavigationControl({ showCompass: false }), 'top-right');
    map.on('dragstart', () => { if (follow) { follow = null; drawList(); } });
    map.on('load', () => {
      $('#note', box)?.remove();
      map.addSource('routes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'routes-bg', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#07070c', 'line-width': 9, 'line-opacity': 0.55 } });
      map.addLayer({ id: 'routes', type: 'line', source: 'routes', filter: ['==', ['get', 'dash'], 0], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 5.5 } });
      map.addLayer({ id: 'routes-s', type: 'line', source: 'routes', filter: ['==', ['get', 'dash'], 1], paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-dasharray': [2, 2] } });
      map.addSource('trails', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'trails', type: 'line', source: 'trails', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-opacity': 0.65 } });
      ready = true; drawMarks();
    });
  }).catch(() => { const n = $('#note', box); if (n) n.textContent = 'Карта не загрузилась (нет интернета?). Список справа работает.'; });

  function drawMarks() {
    if (!map || !ready) return;
    const seen = new Set(), pts = [], feats = [];
    for (const c of data) {
      track(c);
      if (c.lat == null || c.lon == null) continue;
      seen.add(c.id);
      const k = kind(c), sp = speed(c.id);
      let m = marks.get(c.id);
      if (!m) {
        const el = markerEl();
        el.onclick = (e) => { e.stopPropagation(); choose(c.id); };
        m = { el, cur: [c.lon, c.lat], to: [c.lon, c.lat], marker: new ml.Marker({ element: el, anchor: 'bottom' }).setLngLat([c.lon, c.lat]).addTo(map) };
        marks.set(c.id, m);
      } else m.to = [c.lon, c.lat];
      paint(m.el, c, k, sp);
      pts.push([c.lon, c.lat]);
      const h = hist.get(c.id);
      if (h && h.length > 1) feats.push({ type: 'Feature', properties: { color: k[0] }, geometry: { type: 'LineString', coordinates: h.map((x) => x.ll) } });
    }
    for (const [id, m] of marks) if (!seen.has(id)) { m.marker.remove(); marks.delete(id); }
    map.getSource('trails')?.setData({ type: 'FeatureCollection', features: feats });
    drawRoutes();
    if (!fitted && pts.length) { fitted = true; fitAll(pts); }
  }
  function fitAll(pts) {
    pts ||= [...data.filter((c) => c.lat != null).map((c) => [c.lon, c.lat]), ...[...dest.values()].filter((e) => e.ll).map((e) => e.ll)];
    if (!map || !pts.length) return;
    if (pts.length === 1) map.flyTo({ center: pts[0], zoom: 14 });
    else { const b = new ml.LngLatBounds(pts[0], pts[0]); pts.forEach((p) => b.extend(p)); map.fitBounds(b, { padding: 90, maxZoom: 15, duration: 700 }); }
  }
  $('#all', box).onclick = () => { follow = null; sel = null; fitAll(); drawList(); };

  function choose(id) {
    const c = data.find((x) => x.id === id);
    if (!c) return;
    if (sel === id && follow === id) { follow = null; } else { sel = id; follow = c.lat != null ? id : null; if (map && c.lat != null) map.flyTo({ center: [c.lon, c.lat], zoom: 16, duration: 800 }); }
    drawList();
  }

  const straight = (a, b) => { const km = (dist(a, b) / 1000) * 1.3; return { line: [b], km, min: (km / 25) * 60, straight: true }; };
  const destOf = (c) => [...dest.values()].find((e) => e.cid === c.id);
  function drawRoutes() {
    if (!map || !ready) return;
    const feats = [], live = new Set();
    for (const c of data) {
      if (c.lat == null || c.lon == null) continue;
      const os = c.orders || [];
      const o = os.find((x) => x.started && x.address) || os.find((x) => x.address);
      if (!o) continue;
      const key = c.id + ':' + o.number;
      live.add(key);
      let e = dest.get(key);
      if (!e) {
        e = { cid: c.id, num: o.number, address: o.address, ll: null, route: null, at: 0, from: null, busy: false, failed: false };
        dest.set(key, e);
        geocode(o.address).then((ll) => { e.ll = ll; e.failed = !ll; drawRoutes(); drawList(); });
      }
      if (!e.ll) continue;
      const cur = [c.lon, c.lat];
      if (!e.busy && (!e.route || (Date.now() - e.at > 20000 && (!e.from || dist(e.from, cur) > 60)))) {
        e.busy = true; e.at = Date.now(); e.from = cur;
        osrm(cur, e.ll).then((r) => { e.route = r || straight(cur, e.ll); }).catch(() => { e.route = straight(cur, e.ll); }).finally(() => { e.busy = false; drawRoutes(); drawList(); });
      }
      if (e.route) feats.push({ type: 'Feature', properties: { color: kind(c)[0], dash: e.route.straight ? 1 : 0 }, geometry: { type: 'LineString', coordinates: [cur, ...e.route.line] } });
      if (!dmarks.has(key)) {
        const el = document.createElement('div');
        el.className = 'cm-dest';
        el.innerHTML = '<b>№' + esc(o.number) + '</b><i></i>';
        dmarks.set(key, new ml.Marker({ element: el, anchor: 'bottom' }).setLngLat(e.ll).addTo(map));
      }
    }
    for (const [k, m] of dmarks) if (!live.has(k)) { m.remove(); dmarks.delete(k); }
    for (const k of [...dest.keys()]) if (!live.has(k)) dest.delete(k);
    map.getSource('routes')?.setData({ type: 'FeatureCollection', features: feats });
  }

  let raf;
  const anim = () => {
    for (const m of marks.values()) {
      m.cur = [m.cur[0] + (m.to[0] - m.cur[0]) * 0.12, m.cur[1] + (m.to[1] - m.cur[1]) * 0.12];
      m.marker.setLngLat(m.cur);
    }
    if (follow && map && marks.get(follow)) map.setCenter(marks.get(follow).cur);
    raf = requestAnimationFrame(anim);
  };
  raf = requestAnimationFrame(anim);

  function drawList() {
    $('#list', box).innerHTML = data.length ? data.map((c, i) => {
      const [color, label] = kind(c), sp = speed(c.id), open = sel === c.id;
      return `<div class="row ${open ? 'on' : ''}" data-id="${esc(c.id)}" style="animation-delay:${i * 15}ms;flex-wrap:wrap">
        <div class="cl-ava" style="background:${color}">${ava(c)}</div>
        <div class="main"><div class="l1">${esc(c.name)} ${stars(c)}</div><div class="l2">${label}${(() => { const e = destOf(c); return e && e.route ? ` · ${e.route.km.toFixed(1)} км · ≈${Math.max(1, Math.round(e.route.min))} мин${e.route.straight ? ' (по прямой)' : ''}` : ''; })()}${c.orders.length ? ' · №' + c.orders.map((o) => esc(o.number)).join(', №') : ''}${sp > 1.5 ? ` · ≈ ${Math.round(sp)} км/ч` : ''}${(() => { const w = way(c); return w != null ? ` · <span class="tm ${wayCls(w)}">⏱ в пути ${hm2(w)}</span>` : ''; })()}</div></div>
        <div class="end"><small>${c.at ? ago(c.at) : '—'}</small>${follow === c.id ? '<span class="pill" style="--c:var(--accent)">следим</span>' : ''}</div>
        ${open ? `<div style="flex-basis:100%;padding:8px 2px 2px;font-size:13px;color:var(--muted);display:grid;gap:4px">
          ${c.phone ? `<div>Телефон: <b style="color:var(--text)">${esc(c.phone)}</b></div>` : ''}
          ${c.shiftEnd ? `<div>До конца смены: <b style="color:var(--text)">${hm2(Math.max(0, (new Date(c.shiftEnd).getTime() - Date.now()) / 60000))}</b></div>` : ''}
          ${c.lunch ? `<div>Обед с ${hm(c.lunch.startedAt)}: ${(() => { const left = c.lunch.limitMin - mins(c.lunch.startedAt); return left > 0 ? 'осталось ' + hm2(left) : '<b style="color:var(--danger)">просрочен на ' + hm2(-left) + '</b>'; })()}</div>` : ''}
          ${(() => { const e = destOf(c); return e ? (e.failed ? '<div>Адрес на карте не найден</div>' : e.ll ? `<div>Едет на: <b style="color:var(--text)">${esc(e.address)}</b></div>` : '<div>Ищу адрес на карте…</div>') : ''; })()}
          ${c.orders.map((o) => `<div>№${esc(o.number)}: ${esc(o.address || 'адрес не указан')} ${o.started ? '· выехал' : '· ещё не выехал'}</div>`).join('')}
          <div class="dim">Нажмите ещё раз, чтобы не следить за курьером</div></div>` : ''}</div>`;
    }).join('') : '<div class="empty"><div class="big">·</div>Сейчас никто не на смене</div>';
    box.querySelectorAll('#list .row').forEach((r) => (r.onclick = () => choose(r.dataset.id)));
  }

  const stop = every(2000, async () => {
    const d = await api('GET', '/admin/courier-map');
    data = d.items || [];
    try { data.forEach(track); drawList(); drawMarks(); }
    catch (e) { const l = $('#list', box); if (l) l.innerHTML = '<div class="empty"><div class="big">!</div>Ошибка карты:<br>' + esc(String(e && e.message || e)) + '</div>'; }
  });
  return () => { stop(); cancelAnimationFrame(raf); if (map) map.remove(); };
}
