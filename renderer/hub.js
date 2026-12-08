// HUB_V1: объединённые разделы со вкладками-переключателем (меньше пунктов в меню)
import { $, esc, on } from './core.js';

export function makeHub(title, keys, labels, ctx) {
  return {
    title,
    mount(box, nav, arg) {
      const views = ctx.views();
      const list = keys.filter((k) => ctx.ok(k));
      if (list.length === 0) { box.innerHTML = '<div class="empty">Нет доступа к этому разделу</div>'; return () => {}; }
      const wanted = arg && typeof arg === 'object' ? arg : null;
      let cur = wanted && list.includes(wanted.tab) ? wanted.tab : list[0];
      box.innerHTML = '<div class="hubwrap"><div class="seg" id="hubseg"></div><div class="hubbody" id="hubbody"></div></div>';
      const seg = $('#hubseg', box);
      let un = null;
      const badge = (k) => { const n = ctx.badge(k); return n ? `<span class="badge">${n}</span>` : ''; };
      const drawSeg = () => {
        if (list.length < 2) { seg.style.display = 'none'; return; }
        seg.innerHTML = list.map((k) => `<button data-k="${k}" class="${k === cur ? 'on' : ''}">${esc(labels[k] || views[k].name)}${badge(k)}</button>`).join('');
        seg.querySelectorAll('button').forEach((b) => (b.onclick = () => { if (b.dataset.k === cur) return; show(b.dataset.k); }));
      };
      const show = (k, a) => {
        if (un) { try { un(); } catch (e) { /* ignore */ } un = null; }
        cur = k;
        drawSeg();
        const old = $('#hubbody', box);
        const fresh = old.cloneNode(false);
        old.replaceWith(fresh);
        un = views[k].m.mount(fresh, nav, a);
        fresh.style.padding = '0';
      };
      show(cur, wanted ? wanted.arg : undefined);
      const off = on('counts', drawSeg);
      return () => { off(); if (un) { try { un(); } catch (e) { /* ignore */ } } };
    },
  };
}
