/* Lane map engine: vector base map (no tiles) with ports, 3PLs and plants as labelled chips and lanes as curves.
   Shared by the React LaneMap component and any static copy of a page (LaneMap.mountAll() reads data-map).
   Needs window.L (Leaflet 1.9.4). Colours come from the page's CSS variables, read at draw time.
   LaneMap.create({ el, view: 'world'|'us', points, lines, base, onReady, onError }) -> { map, destroy, refit } */
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let probe = null;
  const cssv = k => { if (!probe) { probe = document.createElement('span'); probe.style.display = 'none'; document.body.appendChild(probe); } probe.style.color = ''; probe.style.color = `var(${k})`; return getComputedStyle(probe).color; };
  const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
  const SANS = '"Host Grotesk", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  const TONE = { good: '--good', warn: '--warn', bad: '--bad', muted: '--ink-quaternary' };
  function pal() {
    const d = isDark();
    return { d, water: d ? '#141b1d' : '#e4ecee', land: d ? '#1e1e1c' : '#f7f6f2', other: d ? '#181817' : '#ecebe6', border: d ? '#34342f' : '#d6d4cc', state: d ? '#2c2c29' : '#dedcd5',
      ink2: cssv('--ink-secondary'), ink3: cssv('--ink-tertiary'), waterInk: d ? '#6f8f95' : '#7d979c', halo: d ? 'rgba(20,27,29,.85)' : 'rgba(247,246,242,.9)', card: cssv('--surface-card') };
  }

  // one fetch per file per page, shared by every map on it
  const cache = {};
  const getJSON = url => cache[url] || (cache[url] = fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.json(); }));

  // the world view is a plain -180..180 map: India and the Gulf reach the US west through Suez and the Atlantic,
  // and the transpacific lanes leave at the right edge and come back at the left (split at 180°, never wrapped)
  const CUT = -999;
  const sh = lng => lng;
  const meanLng = r => r.reduce((a, p) => a + p[0], 0) / r.length;
  function shiftGeom(g) {
    const ring = r => r.map(p => [p[0] + 360, p[1]]);
    const poly = p => (meanLng(p[0]) < CUT + 5 ? p.map(ring) : p);
    if (g.type === 'Polygon') return { type: g.type, coordinates: poly(g.coordinates) };
    if (g.type === 'MultiPolygon') return { type: g.type, coordinates: g.coordinates.map(poly) };
    if (g.type === 'MultiLineString') return { type: g.type, coordinates: g.coordinates.map(l => (meanLng(l) < CUT + 5 ? ring(l) : l)) };
    return g;
  }
  // a ring that crosses 180° (Chukotka, Fiji) would draw a streak across the whole map: keep it on one side
  function unwrapRing(r) {
    let lo = Infinity, hi = -Infinity, sum = 0; for (const p of r) { lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]); sum += p[0]; }
    if (hi - lo < 270) return r; const east = sum / r.length > 0;
    return r.map(p => [east ? (p[0] < 0 ? p[0] + 360 : p[0]) : (p[0] > 0 ? p[0] - 360 : p[0]), p[1]]);
  }
  function unwrapGeom(g) {
    if (!g) return g;
    if (g.type === 'Polygon') return { type: g.type, coordinates: g.coordinates.map(unwrapRing) };
    if (g.type === 'MultiPolygon') return { type: g.type, coordinates: g.coordinates.map(p => p.map(unwrapRing)) };
    if (g.type === 'LineString') return { type: g.type, coordinates: unwrapRing(g.coordinates) };
    if (g.type === 'MultiLineString') return { type: g.type, coordinates: g.coordinates.map(unwrapRing) };
    return g;
  }
  const unwrapFC = fc => fc.type === 'FeatureCollection' ? { ...fc, features: fc.features.map(f => ({ ...f, geometry: unwrapGeom(f.geometry) })) } : { ...fc, geometry: unwrapGeom(fc.geometry) };
  const shiftFC = fc => fc.type === 'FeatureCollection' ? { ...fc, features: fc.features.map(f => ({ ...f, geometry: shiftGeom(f.geometry) })) } : { ...fc, geometry: shiftGeom(fc.geometry) };

  // curve through from, via..., to in Web Mercator space; a single hop bows towards the pole like a great circle
  function curve(pts, bow) {
    const P = L.Projection.SphericalMercator, xy = pts.map(p => P.project(L.latLng(p[0], p[1])));
    let out = [];
    if (xy.length === 2) {
      const [a, b] = xy, dx = b.x - a.x, dy = b.y - a.y; let nx = -dy, ny = dx; if (ny < 0) { nx = -nx; ny = -ny; }   // projected y grows north
      const c = L.point((a.x + b.x) / 2 + nx * bow, (a.y + b.y) / 2 + ny * bow);   // offset = bow × length
      for (let i = 0; i <= 48; i++) { const t = i / 48, u = 1 - t; out.push(L.point(u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y)); }
    } else {
      // Catmull-Rom through every point
      const q = [xy[0], ...xy, xy[xy.length - 1]];
      for (let i = 1; i < q.length - 2; i++) { const [p0, p1, p2, p3] = [q[i - 1], q[i], q[i + 1], q[i + 2]];
        for (let s = 0; s < 16; s++) { const t = s / 16, t2 = t * t, t3 = t2 * t;
          const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
          out.push(L.point(f(p0.x, p1.x, p2.x, p3.x), f(p0.y, p1.y, p2.y, p3.y))); } }
      out.push(xy[xy.length - 1]);
    }
    return out.map(p => P.unproject(p));
  }

  // open the matching row in the list beside the map (a <details> with that id); otherwise follow the link
  function openRow(href, ev) {
    if (!href) return false;
    const [p, id] = href.split('#'), here = !p || p === location.pathname;
    const row = id && here ? document.getElementById(id) : null;
    if (!row || row.tagName !== 'DETAILS') { if (ev) return false; location.href = href; return true; }
    if (ev) ev.preventDefault();
    row.open = true; row.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); history.replaceState(null, '', href);
    return true;
  }

  const CanvasLayer = L.Layer.extend({
    initialize(pane, draw) { this._pane = pane; this._draw = draw; },
    onAdd(m) { this._c = L.DomUtil.create('canvas', 'leaflet-zoom-hide'); m.getPane(this._pane).appendChild(this._c); m.on('moveend zoomend resize', this.redraw, this); this.redraw(); },
    onRemove(m) { this._c.remove(); m.off('moveend zoomend resize', this.redraw, this); },
    redraw() {
      const m = this._map; if (!m) return; const s = m.getSize(), r = window.devicePixelRatio || 1, c = this._c;
      c.width = s.x * r; c.height = s.y * r; c.style.width = s.x + 'px'; c.style.height = s.y + 'px';
      L.DomUtil.setPosition(c, m.containerPointToLayerPoint([0, 0]));
      const ctx = c.getContext('2d'); ctx.setTransform(r, 0, 0, r, 0, 0); this._draw(ctx, m, s);
    },
  });

  const VIEW = {
    world: { minZoom: 1, maxZoom: 7, maxBounds: [[-60, -200], [80, 200]], fallback: [[-5, -125], [50, 130]] },
    us: { minZoom: 2.5, maxZoom: 9, maxBounds: [[12, -140], [58, -52]], fallback: [[25, -125], [49, -67]] },
  };

  function create(opt) {
    const el = opt.el, view = opt.view === 'us' ? 'us' : 'world', W = view === 'world', V = VIEW[view], base = opt.base || '/map/';
    const X = lng => (W ? sh(lng) : lng), ll = p => [p[0], X(p[1])];
    const points = (opt.points || []).map(p => ({ ...p, at: [p.lat, X(p.lng)] }));
    // split a path where it crosses 180°: each piece ends at the map edge at the interpolated latitude
    function splitDateLine(path) {
      if (!W) return [path];
      const out = [[path[0]]];
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i], d = b[1] - a[1];
        if (Math.abs(d) > 180) {
          const east = d < 0, bl = b[1] + (east ? 360 : -360), t = ((east ? 180 : -180) - a[1]) / (bl - a[1]), lat = a[0] + t * (b[0] - a[0]);
          out[out.length - 1].push([lat, east ? 180 : -180]); out.push([[lat, east ? -180 : 180]]);
        }
        out[out.length - 1].push(b);
      }
      return out;
    }
    const lines = (opt.lines || []).map(l => { const path = [l.from, ...(l.via || []), l.to].map(ll); return { ...l, path, parts: splitDateLine(path) }; });
    const map = L.map(el, { preferCanvas: true, zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 120, minZoom: V.minZoom, maxZoom: V.maxZoom, maxBounds: V.maxBounds, maxBoundsViscosity: 0.9, worldCopyJump: false, fadeAnimation: false });
    map.attributionControl.setPrefix('').addAttribution(W ? 'Natural Earth' : 'US Census · Natural Earth');
    for (const [n, z] of [['land', 200], ['borders', 250], ['lanes', 400], ['labels', 450]]) map.createPane(n).style.zIndex = z;
    for (const n of ['land', 'borders', 'labels']) map.getPane(n).style.pointerEvents = 'none';
    const P0 = pal(); el.style.background = P0.water;
    const rLand = L.canvas({ pane: 'land', padding: 0.3 }), rBord = L.canvas({ pane: 'borders', padding: 0.3 }), rLane = L.canvas({ pane: 'lanes', padding: 0.3, tolerance: 7 });

    // ---- fit: all points and lanes, without animation; refit on resize until the user moves the map
    let userMoved = false, dead = false;
    const bounds = () => { const b = L.latLngBounds([]); for (const p of points) b.extend(p.at); for (const l of lines) for (const pt of l.parts) for (const q of pt) b.extend(q); return b.isValid() ? b : L.latLngBounds(V.fallback); };
    function refit() {
      if (dead) return; const s = map.getSize(); if (!s.x || !s.y) return;
      const pad = s.x < 500 ? [18, 22] : [56, 40];
      map.fitBounds(bounds(), { paddingTopLeft: pad, paddingBottomRight: pad, maxZoom: W ? 4.5 : 7, animate: false });
    }
    for (const e of ['mousedown', 'touchstart', 'wheel', 'keydown']) el.addEventListener(e, () => { userMoved = true; }, { passive: true });
    map.setView([20, W ? 0 : -96], W ? 2 : 4, { animate: false }); refit();
    let ro = null;
    if ('ResizeObserver' in window) { ro = new ResizeObserver(() => { if (dead) return; map.invalidateSize({ animate: false }); if (!userMoved) refit(); layout(); }); ro.observe(el); }

    // ---- lanes
    const laneLayer = L.layerGroup().addTo(map);
    // lanes that share a corridor fan out a little: each one bows a step more than the one before
    lines.forEach((l, i) => {
      const col = cssv(TONE[l.tone] || TONE.muted), wt = l.weight || 2, bow = (W ? 0.1 : 0.08) + 0.03 * (i % 4);
      const pieces = l.parts.map(pt => curve(pt, l.via && l.via.length ? 0 : bow));
      const ln = L.polyline(pieces.length > 1 ? pieces : pieces[0], { renderer: rLane, color: col, weight: wt, opacity: l.tone === 'muted' ? 0.55 : 0.85, lineCap: 'round', dashArray: l.dashed ? '4 6' : null });
      if (l.label) ln.bindTooltip(esc(l.label), { sticky: true, direction: 'top', offset: [0, -6], className: 'lm-tip' });
      ln.on('mouseover', () => ln.setStyle({ weight: wt + 2, opacity: 1 })).on('mouseout', () => ln.setStyle({ weight: wt, opacity: l.tone === 'muted' ? 0.55 : 0.85 }));
      if (l.href) ln.on('click', e => { L.DomEvent.stop(e); openRow(l.href); });
      ln.addTo(laneLayer);
    });

    // ---- points: a dot at the exact place and a chip placed beside it where there is room
    const marks = [];
    for (const p of points) {
      const tone = TONE[p.tone] ? p.tone : 'muted', name = p.name || p.label;
      const html = `<span class="lm-pt t-${tone}"><a class="lm-dot" href="${esc(p.href || '#')}" tabindex="-1" aria-hidden="true"></a><a class="lm-chip${p.caption ? ' cap' : ''}" href="${esc(p.href || '#')}" aria-label="${esc(name)}">${esc(p.label)}${p.caption ? `<small>${esc(p.name || '')}</small>` : ''}</a></span>`;
      const m = L.marker(p.at, { icon: L.divIcon({ className: 'lm-icon', html, iconSize: [0, 0], iconAnchor: [0, 0] }), keyboard: false, riseOnHover: true }).addTo(map);
      if (p.name && p.name !== p.label) m.bindTooltip(esc(p.name), { direction: 'top', offset: [0, -10], className: 'lm-tip' });
      marks.push({ p, m });
    }
    let boxes = [];
    // candidate spots, in order: right, left, above, below, then the corners
    const SPOTS = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]];
    function layout() {
      if (dead) return; const s = map.getSize(); boxes = [];
      const all = marks.map(o => ({ o, c: map.latLngToContainerPoint(o.p.at) }));
      const dots = all.map(({ c }) => [c.x - 6, c.y - 6, c.x + 6, c.y + 6]);
      const hit = (b, skip) => { for (let i = 0; i < dots.length; i++) if (i !== skip && b[0] < dots[i][2] && b[2] > dots[i][0] && b[1] < dots[i][3] && b[3] > dots[i][1]) return true;
        for (const q of boxes) if (b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) return true; return false; };
      // points marked `must` (an end point a row names) are placed first, further out if they must, so they never give way
      const order = all.map((_, i) => i).sort((a, b) => Number(!!all[b].o.p.must) - Number(!!all[a].o.p.must));
      order.forEach(i => { const { o, c } = all[i];
        const el2 = o.m.getElement(); if (!el2) return; const chip = el2.querySelector('.lm-chip'); if (!chip) return;
        const w = chip.offsetWidth || 40, h = chip.offsetHeight || 20;
        let put = null;
        for (const g of o.p.must ? [7, 20, 34] : [7]) { for (const [sx, sy] of SPOTS) {
          const x = sx > 0 ? g : sx < 0 ? -g - w : -w / 2, y = sy > 0 ? g : sy < 0 ? -g - h : -h / 2;
          const b = [c.x + x - 2, c.y + y - 2, c.x + x + w + 2, c.y + y + h + 2];
          if (b[0] < 2 || b[1] < 2 || b[2] > s.x - 2 || b[3] > s.y - 18) continue;
          if (hit(b, i)) continue; put = [x, y, b]; break;
        } if (put) break; }
        if (!put && o.p.must) { const x = 20, y = 14, b = [c.x + x - 2, c.y + y - 2, c.x + x + w + 2, c.y + y + h + 2]; put = [x, y, b]; }   // last resort: overlap rather than vanish
        if (put) { chip.style.transform = `translate(${put[0]}px,${put[1]}px)`; chip.classList.remove('off'); boxes.push(put[2]); }
        else chip.classList.add('off');
      });
      for (const d of dots) boxes.push(d);
      labels && labels.redraw();
    }
    map.on('zoomend moveend resize', layout);
    el.addEventListener('click', ev => { const a = ev.target.closest && ev.target.closest('a.lm-chip, a.lm-dot'); if (a) openRow(a.getAttribute('href'), ev); });

    // ---- base map, loaded after the lanes so the marks show first
    let labels = null, LBL = null;
    function drawLabels(ctx, m, s) {
      if (!LBL) return; const P = pal(), z = Math.floor(m.getZoom() * 4 + 0.01) / 4, taken = boxes.slice();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      // a label tries its place, then a nudge up or down, then any alternative places; it is skipped if all collide
      const put = (t, at, font, col, ls) => {
        ctx.font = font; ctx.letterSpacing = ls || '0px'; const w = ctx.measureText(t).width;
        const spots = Array.isArray(at[0]) ? at : [at];
        spot: for (const [lat, lng] of spots) for (const dy of [0, -15, 15]) {
          const c = m.latLngToContainerPoint([lat, X(lng)]), y = c.y + dy, b = [c.x - w / 2 - 4, y - 9, c.x + w / 2 + 4, y + 9];
          if (b[0] < 0 || b[2] > s.x || b[1] < 0 || b[3] > s.y - 16) continue;
          if (taken.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
          taken.push(b); ctx.lineWidth = 3; ctx.strokeStyle = P.halo; ctx.strokeText(t, c.x, y); ctx.fillStyle = col; ctx.fillText(t, c.x, y); break spot;
        }
        ctx.letterSpacing = '0px';
      };
      const tierOn = (t, a, b) => t === 1 || (t === 2 && z >= a) || (t === 3 && z >= b);
      for (const [n, at, t, v] of LBL.seas) if ((v === view || v === 'both') && tierOn(t, W ? 2.5 : 4.5, W ? 3.5 : 5.5)) put(n, at, `italic 400 ${W ? 12 : 12.5}px ${SANS}`, P.waterInk, '0.02em');
      if (W) { for (const [n, at, t] of LBL.countries) if (tierOn(t, 2.5, 3.5) && z >= 1.5) put(n.toUpperCase(), at, `500 ${t === 1 ? 11 : 10}px ${SANS}`, t === 1 ? P.ink2 : P.ink3, '0.08em'); }
      else {
        for (const [n, at, t] of LBL.usContext) if (tierOn(t, 4.5, 5.5)) put(n.toUpperCase(), at, `500 11px ${SANS}`, P.ink3, '0.08em');
        if (z >= 3.75) for (const [a, n, at, t] of LBL.states) if (tierOn(t, 4.25, 5)) put(z >= 6 ? n : a, at, `500 ${z >= 6 ? 11.5 : 10.5}px ${SANS}`, P.ink3, z >= 6 ? '0px' : '0.06em');
      }
    }
    const files = ['world.json', 'world-borders.json', 'labels.json'].concat(W ? [] : ['us-states.json', 'us-borders.json']);
    Promise.all(files.map(f => getJSON(base + f))).then(([world, wb, lbl, st, sb]) => {
      if (dead) return; const P = pal(); LBL = lbl;
      if (W) {
        L.geoJSON(unwrapFC(world), { renderer: rLand, interactive: false, style: { stroke: false, fillColor: P.land, fillOpacity: 1 } }).addTo(map);
        L.geoJSON(unwrapFC(wb), { renderer: rBord, interactive: false, style: { color: P.border, weight: 0.8, opacity: 1, fill: false } }).addTo(map);
      } else {
        L.geoJSON({ ...world, features: world.features.filter(f => f.id !== '840') }, { renderer: rLand, interactive: false, style: { stroke: false, fillColor: P.other, fillOpacity: 1 } }).addTo(map);
        L.geoJSON(st, { renderer: rLand, interactive: false, style: { stroke: false, fillColor: P.land, fillOpacity: 1 } }).addTo(map);
        L.geoJSON(wb, { renderer: rBord, interactive: false, style: { color: P.border, weight: 0.9, opacity: 1, fill: false } }).addTo(map);
        L.geoJSON(sb, { renderer: rBord, interactive: false, style: { color: P.state, weight: 0.8, opacity: 1, fill: false } }).addTo(map);
      }
      labels = new CanvasLayer('labels', drawLabels).addTo(map);
      layout();
      opt.onReady && opt.onReady(api);
    }).catch(err => { console.error(err); opt.onError && opt.onError(err); });
    layout();

    const api = { map, refit, layout, destroy() { dead = true; ro && ro.disconnect(); try { map.remove(); } catch (e) { /* already gone */ } delete el._lm; } };
    el._lm = api;   // lets mountAll skip a map React already built, and lets a test or a page reach it
    return api;
  }

  // static pages: every element with data-map='{"view":..,"points":[..],"lines":[..]}' gets a map in its .mapbox child (or itself)
  function mountAll(root) {
    for (const w of (root || document).querySelectorAll('[data-map]')) {
      const box0 = w.querySelector('.mapbox') || w; if (w._lm || box0._lm || box0.classList.contains('leaflet-container')) continue; let d; try { d = JSON.parse(w.getAttribute('data-map')); } catch (e) { continue; }
      const ld = box0.querySelector('.load'); if (ld) ld.remove();
      w._lm = create({ el: box0, ...d });
    }
  }
  window.LaneMap = { create, mountAll, openRow, curve };
})();
