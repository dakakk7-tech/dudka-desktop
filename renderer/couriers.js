import { smart, $, api, esc, every, ago, hm } from './core.js';

export const title = ['Курьеры', 'Живая карта: кто где едет'];

const ML_JS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js';
const ML_CSS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css';
const STALE_MS = 2 * 60 * 1000;
const MAN = '<svg viewBox="0 0 32 40" class="cm-man"><rect x="19" y="24" width="10" height="11" rx="2.5" fill="rgba(0,0,0,.28)"/><circle cx="16" cy="11" r="6.5" fill="#fff"/><path d="M4 37c0-8.5 5-14 12-14s12 5.5 12 14z" fill="#fff"/></svg>';

// MLHOST_V1: библиотека карты сначала с нашего сервера (jsdelivr в России нередко недоступен), потом запасной адрес
const ML_SOURCES = [
  ['https://45-10-219-56.sslip.io/media/vendor/maplibre-gl.js', 'https://45-10-219-56.sslip.io/media/vendor/maplibre-gl.css'],
  [ML_JS, ML_CSS],
];
function loadMapLibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  const tryAt = (i) => new Promise((res, rej) => {
    if (i >= ML_SOURCES.length) { rej(new Error('maplibre')); return; }
    const [js, css] = ML_SOURCES[i];
    const old = document.getElementById('ml-css'); if (old) old.remove();
    const l = document.createElement('link'); l.id = 'ml-css'; l.rel = 'stylesheet'; l.href = css; document.head.appendChild(l);
    const s = document.createElement('script'); s.src = js; s.async = true;
    const to = setTimeout(() => { s.remove(); tryAt(i + 1).then(res, rej); }, 10000);
    s.onload = () => { clearTimeout(to); if (window.maplibregl) res(window.maplibregl); else tryAt(i + 1).then(res, rej); };
    s.onerror = () => { clearTimeout(to); s.remove(); tryAt(i + 1).then(res, rej); };
    document.head.appendChild(s);
  });
  return tryAt(0);
}

const GEO_KEY = 'dudka-geo-v4'; // v4: старый кэш с ненайденными адресами сброшен
const CITY = 'Комсомольск-на-Амуре';
const CENTER = [137.0, 50.55];
// CITY_MAP_V1: центр карты по городу сотрудника
const CITY_CENTER = { KMS: [137.0, 50.55], AMR: [136.9, 50.227], KHV: [135.08, 48.48] };
const CITY_TITLE = { KMS: CITY, AMR: 'Амурск', KHV: 'Хабаровск' };
let cityId = 'KMS';
let cityCenter = CENTER;
let geo = {};
try { geo = JSON.parse(localStorage.getItem(GEO_KEY) || '{}'); } catch { geo = {}; }
const geoQ = []; let geoBusy = false; let geoErr = '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Адрес текстом → [lon, lat]. Очередь раз в 1.1 с (правила OpenStreetMap), результат запоминается */
export function geocode(addr) {
  const key = String(addr || '').trim().toLowerCase();
  if (!key) return Promise.resolve(null);
  if (key in geo) return Promise.resolve(geo[key]);
  return new Promise((res) => { geoQ.push({ key, addr: String(addr).trim(), res }); pump(); });
}
/** Адрес → запросы от точного к простому: без квартиры/подъезда/домофона, потом только улица и дом */
function addrVariants(addr) {
  const hasCity = /(^|[^а-яё])(комсомольск|владивосток|хабаровск|благовещенск|амурск|москва|санкт-петербург|новосибирск|екатеринбург)(?![а-яё])/i.test(addr); // «Амурский бульвар» — улица, а не город
  const withCity = (t) => (hasCity ? [t] : [t + ', ' + CITY_TITLE[cityId], t]); // CITY_MAP_V1
  const parts = String(addr).split(',').map((x) => x.trim()).filter(Boolean);
  const clean = parts.filter((p) => !/(^|\s)(кв|квартира|под|подъезд|этаж|эт|домофон|код|офис|оф|комн)\b/i.test(p));
  const c1 = clean.join(', '), c2 = clean.slice(0, 2).join(', ');
  return [...new Set([...withCity(addr), ...withCity(c1), ...withCity(c2)].filter(Boolean))];
}
async function pump() {
  if (geoBusy) return;
  geoBusy = true;
  while (geoQ.length) {
    const j = geoQ.shift();
    if (j.key in geo) { j.res(geo[j.key]); continue; }
    let v = null, lastErr = '';
    try {
      const variants = addrVariants(j.addr);
      // SRVGEO_V1: сначала ищем адрес через наш сервер (DaData), потом прежним путём
      for (const q0 of variants) {
        const t = q0.replace(/[\s,]+$/, '');
        try {
          const r = await fetch('https://45-10-219-56.sslip.io/api/geo/suggest?q=' + encodeURIComponent(t));
          if (r.ok) {
            const d = await r.json();
            const it = d && d.items && d.items[0];
            if (it && Number.isFinite(it.lat) && Number.isFinite(it.lon)) { v = [it.lon, it.lat]; break; }
          }
        } catch (e) { /* дальше обычный путь */ }
      }
      let ok = v !== null;
      for (const q of (v === null ? variants : [])) {
        let res;
        if (window.dudka && window.dudka.geocode) res = await window.dudka.geocode(q);
        else res = { err: 'нет моста с программой' };
        if (res && res.err) { lastErr = res.err; continue; }
        ok = true;
        if (res && res.ll) { v = res.ll; break; }
        await sleep(1100);
      }
      if (ok) {
        geo[j.key] = v;
        try { localStorage.setItem(GEO_KEY, JSON.stringify(geo)); } catch { /* ignore */ }
      } else if (lastErr) geoErr = lastErr;
    } catch { /* нет сети: попробуем позже */ }
    j.res(v);
    await sleep(300);
  }
  geoBusy = false;
}
async function osrmMulti(pts) {
  const r = await fetch('https://router.project-osrm.org/route/v1/driving/' + pts.map((p) => p[0] + ',' + p[1]).join(';') + '?overview=full&geometries=geojson');
  if (!r.ok) return null;
  const d = await r.json();
  const rt = d.routes && d.routes[0];
  return rt ? { line: rt.geometry.coordinates, km: rt.distance / 1000, min: rt.duration / 60, legs: (rt.legs || []).map((l) => ({ km: l.distance / 1000, min: l.duration / 60 })) } : null;
}
async function osrm(a, b) {
  const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson`);
  if (!r.ok) return null;
  const d = await r.json();
  const rt = d.routes && d.routes[0];
  return rt ? { line: rt.geometry.coordinates, km: rt.distance / 1000, min: rt.duration / 60 } : null;
}

// DUDKA_MAP_V2: настройки карты хранятся на этом компьютере
const STYLE = 'https://45-10-219-56.sslip.io/api/map/style.json?theme=';
const DEF = { theme: 'light', d3: false, poi: false, labels: true, routes: true, trails: true, size: 'm' };
let P = DEF;
try { P = { ...DEF, ...JSON.parse(localStorage.getItem('dudka-map-prefs') || '{}') }; } catch (e) {}
const saveP = () => { try { localStorage.setItem('dudka-map-prefs', JSON.stringify(P)); } catch (e) {} };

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
      <button class="btn sm" id="mset" style="position:absolute;left:134px;top:12px;z-index:3;background:rgba(10,14,19,.88)">Настройки карты</button>
      <div class="mset" id="msetp" hidden></div>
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

  Promise.all([loadMapLibre(), api('GET', '/admin/city').catch(() => ({}))]).then(([m, cd]) => {
    ml = m;
    const cc = window.__dudkaCities && window.__dudkaCities[cd && cd.city]; // BIZ_V1: добавленный город
    if (cc && cc.center && !CITY_CENTER[cc.id]) { CITY_CENTER[cc.id] = cc.center; CITY_TITLE[cc.id] = cc.name; }
    cityId = CITY_CENTER[cd && cd.city] ? cd.city : 'KMS';
    cityCenter = CITY_CENTER[cityId];
    map = new m.Map({ container: 'map', style: STYLE + P.theme, center: cityCenter, zoom: cd && cd.city === 'AMR' ? 12 : 11, attributionControl: { compact: true } });
    map.addControl(new m.NavigationControl({ visualizePitch: true }), 'top-right');
    map.on('dragstart', () => { if (follow) { follow = null; drawList(); } });
    // после смены вида карта загружает новый стиль — наши маршруты и следы добавляем заново
    map.on('style.load', () => {
      $('#note', box)?.remove();
      map.addSource('routes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'routes-bg', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#07070c', 'line-width': 9, 'line-opacity': 0.55 } });
      map.addLayer({ id: 'routes', type: 'line', source: 'routes', filter: ['==', ['get', 'dash'], 0], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 5.5 } });
      map.addLayer({ id: 'routes-s', type: 'line', source: 'routes', filter: ['==', ['get', 'dash'], 1], paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-dasharray': [2, 2] } });
      map.addSource('trails', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'trails', type: 'line', source: 'trails', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-opacity': 0.65 } });
      applyP(); ready = true; drawMarks();
    });
  }).catch(() => { const n = $('#note', box); if (n) n.textContent = 'Карта не загрузилась (нет интернета?). Список справа работает.'; });

  const wrap = box.querySelector('.mapwrap');
  function applyP() {
    wrap.classList.toggle('ms-s', P.size === 's'); wrap.classList.toggle('ms-l', P.size === 'l');
    wrap.classList.toggle('ms-nolabel', !P.labels); wrap.classList.toggle('ms-noroutes', !P.routes);
    if (!map) return;
    for (const l of (map.getStyle()?.layers || [])) {
      const v = l.type === 'fill-extrusion' ? P.d3 : l['source-layer'] === 'poi' ? P.poi : /^routes/.test(l.id) ? P.routes : l.id === 'trails' ? P.trails : null;
      if (v !== null) map.setLayoutProperty(l.id, 'visibility', v ? 'visible' : 'none');
    }
  }
  function drawSet() {
    const seg = (k, t, o) => `<div class="ml">${t}</div><div class="seg">${o.map(([v, n]) => `<button data-k="${k}" data-v="${v}" class="${P[k] === v ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    const chk = (k, t) => `<label><span>${t}</span><input type="checkbox" data-c="${k}" ${P[k] ? 'checked' : ''}></label>`;
    const el = $('#msetp', box);
    el.innerHTML = seg('theme', 'Вид карты', [['light', 'Светлая'], ['dark', 'Тёмная'], ['gray', 'Серая']]) + seg('size', 'Размер значков', [['s', 'Мелкие'], ['m', 'Средние'], ['l', 'Крупные']])
      + chk('labels', 'Имена курьеров') + chk('routes', 'Маршруты и адреса') + chk('trails', 'След: где курьер проехал') + chk('d3', 'Объёмные дома') + chk('poi', 'Магазины, кафе, остановки') + '<button class="btn sm" data-reset>Сбросить</button>';
    const set = (x) => {
      const old = P; P = { ...P, ...x }; saveP(); drawSet();
      if (map && old.theme !== P.theme) { ready = false; map.setStyle(STYLE + P.theme, { diff: false }); } else applyP();
      if (map && old.d3 !== P.d3) map.easeTo(P.d3 ? { pitch: 50, zoom: Math.max(15, map.getZoom()) } : { pitch: 0, bearing: 0 });
    };
    el.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => set({ [b.dataset.k]: b.dataset.v })));
    el.querySelectorAll('[data-c]').forEach((b) => (b.onchange = () => set({ [b.dataset.c]: b.checked })));
    el.querySelector('[data-reset]').onclick = () => set(DEF);
  }
  drawSet(); applyP();
  $('#mset', box).onclick = () => { const e = $('#msetp', box); e.hidden = !e.hidden; };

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
    if (!map) return;
    if (!pts.length) { map.flyTo({ center: cityCenter, zoom: 12 }); return; }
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

  const routes = new Map(); // курьер -> маршрут по всем его адресам
  const straightMulti = (pts) => {
    let km = 0; const legs = [];
    for (let i = 1; i < pts.length; i++) { const k = (dist(pts[i - 1], pts[i]) / 1000) * 1.3; km += k; legs.push({ km: k, min: (k / 25) * 60 }); }
    return { line: pts.slice(1), km, min: (km / 25) * 60, legs, straight: true };
  };
  /** заказы курьера с адресом: сначала выехавшие, потом по времени взятия */
  const stopsOf = (c) => (c.orders || []).filter((o) => o.address).sort((a, b) => (b.started ? 1 : 0) - (a.started ? 1 : 0) || String(a.takenAt || '').localeCompare(String(b.takenAt || '')) || String(a.number).localeCompare(String(b.number)));
  const stopEntry = (c, o) => dest.get(c.id + ':' + o.number);
  function drawRoutes() {
    if (!map || !ready) return;
    const feats = [], live = new Set(), liveR = new Set();
    for (const c of data) {
      if (c.lat == null || c.lon == null) continue;
      const os = stopsOf(c);
      if (!os.length) continue;
      const pts = [];
      os.forEach((o, i) => {
        const key = c.id + ':' + o.number;
        live.add(key);
        let e = dest.get(key);
        if (!e) {
          e = { cid: c.id, num: o.number, address: o.address, ll: null, failed: false, idx: i };
          dest.set(key, e);
          geocode(o.address).then((ll) => { e.ll = ll; e.failed = !ll; e.failedAt = Date.now(); drawRoutes(); drawList(); });
        }
        e.idx = i;
        if (e.failed && !e.retrying && Date.now() - (e.failedAt || 0) > 60000) {
          e.retrying = true;
          geocode(o.address).then((ll) => { e.ll = ll; e.failed = !ll; e.failedAt = Date.now(); e.retrying = false; drawRoutes(); drawList(); });
        }
        if (e.ll) pts.push(e);
      });
      const sig = pts.map((e) => e.num).join(',');
      pts.forEach((e) => {
        const key = c.id + ':' + e.num;
        let dm = dmarks.get(key);
        if (!dm) {
          const el = document.createElement('div');
          el.className = 'cm-dest';
          dm = { el, mk: new ml.Marker({ element: el, anchor: 'bottom' }).setLngLat(e.ll).addTo(map) };
          dmarks.set(key, dm);
        }
        const rr = routes.get(c.id);
        let acc = 0, eta = '';
        if (rr && rr.route && rr.route.legs) { for (let q = 0; q <= pts.indexOf(e) && q < rr.route.legs.length; q++) acc += rr.route.legs[q].min; eta = ' · ' + Math.max(1, Math.round(acc)) + ' мин'; }
        dm.el.innerHTML = '<b>№' + esc(e.num) + eta + '</b><span class="dn">' + (e.idx + 1) + '</span>';
      });
      if (!pts.length) continue;
      const cur = [c.lon, c.lat];
      let r = routes.get(c.id);
      if (!r || r.sig !== sig) { r = { sig, route: null, from: null, at: 0, busy: false }; routes.set(c.id, r); }
      liveR.add(c.id);
      if (!r.busy && (!r.route || (Date.now() - r.at > 20000 && (!r.from || dist(r.from, cur) > 60)))) {
        r.busy = true; r.at = Date.now(); r.from = cur;
        const all = [cur, ...pts.map((e) => e.ll)];
        osrmMulti(all).then((x) => { r.route = x || straightMulti(all); }).catch(() => { r.route = straightMulti(all); }).finally(() => { r.busy = false; drawRoutes(); drawList(); });
      }
      if (r.route) feats.push({ type: 'Feature', properties: { color: kind(c)[0], dash: r.route.straight ? 1 : 0 }, geometry: { type: 'LineString', coordinates: [cur, ...r.route.line] } });
    }
    for (const [k, m] of dmarks) if (!live.has(k)) { m.mk.remove(); dmarks.delete(k); }
    for (const k of [...dest.keys()]) if (!live.has(k)) dest.delete(k);
    for (const k of [...routes.keys()]) if (!liveR.has(k)) routes.delete(k);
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
    smart($('#list', box)).innerHTML = data.length ? data.map((c, i) => {
      const [color, label] = kind(c), sp = speed(c.id), open = sel === c.id;
      return `<div class="row ${open ? 'on' : ''}" data-id="${esc(c.id)}" style="animation-delay:${i * 15}ms;flex-wrap:wrap">
        <div class="cl-ava" style="background:${color}">${ava(c)}</div>
        <div class="main"><div class="l1">${esc(c.name)} ${stars(c)}</div><div class="l2">${label}${(() => { const r = routes.get(c.id), os = stopsOf(c); const bad = os.some((o) => stopEntry(c, o)?.failed); return (r && r.route ? ` · ${os.length > 1 ? os.length + ' адреса · ' : ''}${r.route.km.toFixed(1)} км · ≈${Math.max(1, Math.round(r.route.min))} мин${r.route.straight ? ' (по прямой)' : ''}` : os.length && !bad ? ' · строю маршрут…' : '') + (bad ? ' · <span class="tm late">адрес не найден</span>' : ''); })()}${c.orders.length ? ' · №' + c.orders.map((o) => esc(o.number)).join(', №') : ''}${sp > 1.5 ? ` · ≈ ${Math.round(sp)} км/ч` : ''}${(() => { const w = way(c); return w != null ? ` · <span class="tm ${wayCls(w)}">⏱ в пути ${hm2(w)}</span>` : ''; })()}</div></div>
        <div class="end"><small>${c.at ? ago(c.at) : '—'}</small>${follow === c.id ? '<span class="pill" style="--c:var(--accent)">следим</span>' : ''}</div>
        ${open ? `<div style="flex-basis:100%;padding:8px 2px 2px;font-size:13px;color:var(--muted);display:grid;gap:4px">
          ${(() => { const r = routes.get(c.id); if (!r || !r.route) return ''; const m = Math.max(1, Math.round(r.route.min)); const at = new Date(Date.now() + m * 60000); return `<div class="rsum">${m} мин · ${r.route.km.toFixed(1)} км · приедет к ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}${r.route.straight ? ' (по прямой)' : ''}</div>`; })()}
          ${c.phone ? `<div>Телефон: <b style="color:var(--text)">${esc(c.phone)}</b></div>` : ''}
          ${c.shiftEnd ? `<div>До конца смены: <b style="color:var(--text)">${hm2(Math.max(0, (new Date(c.shiftEnd).getTime() - Date.now()) / 60000))}</b></div>` : ''}
          ${c.lunch ? `<div>Обед с ${hm(c.lunch.startedAt)}: ${(() => { const left = c.lunch.limitMin - mins(c.lunch.startedAt); return left > 0 ? 'осталось ' + hm2(left) : '<b style="color:var(--danger)">просрочен на ' + hm2(-left) + '</b>'; })()}</div>` : ''}
          ${(() => { const r = routes.get(c.id); let acc = 0; return (c.orders || []).map((o) => { const e = stopEntry(c, o); const leg = r && r.route && r.route.legs && e && e.ll ? r.route.legs[(e.idx || 0)] : null; if (leg) acc += leg.min; const eta = leg ? ` · ${leg.km.toFixed(1)} км · ${Math.max(1, Math.round(leg.min))} мин` : ''; const st = !o.address ? 'адрес не указан' : e ? (e.failed ? '<b style="color:var(--danger)">адрес не найден на карте' + (geoErr ? ' (ошибка связи: ' + esc(geoErr) + ')' : '') + '</b>' : e.ll ? '' : 'ищу адрес…') : ''; return `<div>${e ? (e.idx + 1) + '. ' : ''}№${esc(o.number)}: ${esc(o.address || '—')} ${o.started ? '· выехал' : '· ещё не выехал'}${eta} ${st}</div>`; }).join(''); })()}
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
