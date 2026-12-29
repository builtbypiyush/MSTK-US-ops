// Builds the lane map's base layers from npm packages, so the map needs no tile server.
//   world-atlas countries-50m (Natural Earth)  -> public/map/world.json, world-borders.json
//   us-atlas states-10m (US Census)            -> public/map/us-states.json, us-borders.json
//   curated label points                        -> public/map/labels.json
// Run: npm run basemap   (output is committed; rerun only when this script changes)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { feature, mesh } from 'topojson-client';
import { presimplify, simplify } from 'topojson-simplify';

const require = createRequire(import.meta.url);
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'map');
fs.mkdirSync(OUT, { recursive: true });
// simplify on the topology, so neighbours keep sharing one edge (no slivers of water between countries)
// weights are planar triangle areas in square degrees: drop detail smaller than the map can show
const world = simplify(presimplify(structuredClone(require('world-atlas/countries-50m.json'))), 0.0025);
const us = simplify(presimplify(structuredClone(require('us-atlas/states-10m.json'))), 0.0004);

// round to a fixed grid and drop points that collapse onto the previous one
const rnd = (v, d) => Math.round(v * 10 ** d) / 10 ** d;
const line = (pts, d) => { const o = []; for (const [x, y] of pts) { const p = [rnd(x, d), rnd(y, d)]; const q = o[o.length - 1]; if (!q || q[0] !== p[0] || q[1] !== p[1]) o.push(p); } return o; };
const span = r => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); } return Math.max(c - a, d - b); };
// polygons: keep rings big enough to see at the zooms the map allows
function polys(g, d, minSpan) {
  const ps = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  const out = [];
  for (const p of ps) { if (span(p[0]) < minSpan) continue; const rings = p.map(r => line(r, d)).filter(r => r.length >= 4); if (rings.length) out.push(rings); }
  if (!out.length) return null;
  return out.length === 1 ? { type: 'Polygon', coordinates: out[0] } : { type: 'MultiPolygon', coordinates: out };
}
function lines(g, d) {
  const ls = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
  return { type: 'MultiLineString', coordinates: ls.map(l => line(l, d)).filter(l => l.length >= 2) };
}
const write = (name, obj) => { const s = JSON.stringify(obj); fs.writeFileSync(path.join(OUT, name), s); return [name, s.length]; };
const sizes = [];

// ---- world: countries without Antarctica (id 010); internal borders as one mesh (no coast strokes, so no antimeridian seams)
const countries = feature(world, world.objects.countries);
const wf = [];
for (const f of countries.features) {
  if (f.id === '010') continue;
  const g = polys(f.geometry, 2, 0.12); if (!g) continue;
  wf.push({ type: 'Feature', id: f.id, properties: { n: f.properties.name }, geometry: g });
}
sizes.push(write('world.json', { type: 'FeatureCollection', features: wf }));
const wb = mesh(world, world.objects.countries, (a, b) => a !== b);
sizes.push(write('world-borders.json', { type: 'Feature', properties: {}, geometry: lines(wb, 2) }));

// ---- US states
const ABBR = { Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', 'District of Columbia': 'DC', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY', 'Puerto Rico': 'PR' };
const states = feature(us, us.objects.states);
const sf = [], stLabels = [];
// planar area-weighted centroid of the largest ring: good enough for a state name
function centroid(g) {
  const ps = g.type === 'Polygon' ? [g.coordinates] : g.coordinates; let best = null, ba = 0;
  for (const p of ps) { const r = p[0]; let a = 0, cx = 0, cy = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const k = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += k; cx += (r[j][0] + r[i][0]) * k; cy += (r[j][1] + r[i][1]) * k; }
    if (Math.abs(a) > ba) { ba = Math.abs(a); best = [cy / (3 * a), cx / (3 * a)]; } }
  return { c: best, area: ba / 2 };
}
// a few concave or oddly shaped states read better with a hand-placed point
const FIX = { FL: [28.4, -81.7], LA: [31.0, -92.3], MI: [43.7, -84.8], MD: [39.4, -77.3], VA: [37.6, -78.6], NY: [42.9, -75.4], MA: [42.3, -72.0], ID: [44.0, -114.6], KY: [37.6, -85.0], WV: [38.7, -80.7], CA: [37.0, -119.8] };
for (const f of states.features) {
  const a = ABBR[f.properties.name]; if (!a) continue;
  const g = polys(f.geometry, 3, 0.03); if (!g) continue;
  sf.push({ type: 'Feature', id: f.id, properties: { n: f.properties.name, a }, geometry: g });
  const { c, area } = centroid(g);
  const p = FIX[a] || c;
  stLabels.push([a, f.properties.name, rnd(p[0], 2), rnd(p[1], 2), area]);
}
stLabels.sort((x, y) => y[4] - x[4]);
sizes.push(write('us-states.json', { type: 'FeatureCollection', features: sf }));
const sb = mesh(us, us.objects.states, (a, b) => a !== b);
sizes.push(write('us-borders.json', { type: 'Feature', properties: {}, geometry: lines(sb, 3) }));

// ---- labels. tier 1 shows from the widest zoom, 2 and 3 join as you zoom in. Real lng; the map shifts them for the world view.
const COUNTRY = [
  ['India', 22.8, 78.8, 1], ['China', 34.5, 102.5, 1], ['United States', 39.5, -99.5, 1], ['Canada', 57, -103, 1], ['Russia', 61, 97, 1], ['Australia', -24.5, 134, 1],
  ['Mexico', 24, -102.5, 1], ['Brazil', -9, -53, 1], ['Saudi Arabia', 24, 44.5, 1], ['Indonesia', -1.5, 114, 2], ['Iran', 32.5, 54, 2], ['Pakistan', 29.6, 69.3, 2],
  ['Japan', 36.6, 138.6, 2], ['S. Korea', 36.4, 127.9, 2], ['Oman', 20.6, 56.6, 2], ['UAE', 23.6, 54.3, 3], ['Vietnam', 14.8, 108, 3], ['Thailand', 15.6, 101, 2],
  ['Myanmar', 21.2, 96, 3], ['Philippines', 12.6, 122.6, 3], ['Malaysia', 4.2, 102.2, 3], ['Kazakhstan', 48.2, 67.5, 2], ['Mongolia', 46.8, 103.3, 2], ['Afghanistan', 33.8, 66, 3],
  ['Turkey', 39, 35, 2], ['Egypt', 26.5, 30, 2], ['Sudan', 15.5, 30, 3], ['Ethiopia', 8.6, 39.6, 3], ['Bangladesh', 23.9, 90.3, 3], ['Sri Lanka', 7.8, 80.7, 3], ['Taiwan', 23.7, 121, 3],
  ['Yemen', 15.8, 47.6, 3], ['Iraq', 33, 43.7, 3], ['Nepal', 28.3, 83.9, 3], ['Papua New Guinea', -6.3, 144.5, 3], ['Cuba', 21.7, -79, 3], ['Colombia', 3.8, -73.5, 2], ['Peru', -9.5, -75, 2],
  ['Venezuela', 7.2, -66, 3], ['Guatemala', 15.6, -90.3, 3], ['Greenland', 72, -41, 2], ['Kenya', 0.4, 37.9, 3], ['Somalia', 5.5, 46.5, 3], ['Algeria', 28, 2.6, 2], ['Libya', 27, 17.5, 3],
];
// [name, [lat, lng] or a list of alternative places, tier, view]
const SEA = [
  ['Pacific Ocean', [[22, -150], [5, 175]], 1, 'world'], ['Indian Ocean', [[-12, 79], [-5, 70]], 1, 'world'], ['Atlantic Ocean', [28, -48], 1, 'world'], ['Arabian Sea', [14.5, 64], 2, 'world'], ['Bay of Bengal', [14.5, 88.5], 2, 'world'],
  ['South China Sea', [14.5, 114.5], 3, 'world'], ['Gulf of Mexico', [[25.6, -90.2], [26.6, -88]], 2, 'both'], ['Philippine Sea', [20, 132], 3, 'world'], ['Sea of Japan', [40, 135], 3, 'world'],
  ['Pacific Ocean', [[31, -122.5], [36, -125.5], [28, -118.5]], 1, 'us'], ['Atlantic Ocean', [[31, -74.5], [36.5, -71.5], [28, -76.5]], 1, 'us'],
];
const CTX_US = [['Canada', [[49.9, -98], [47.2, -80.5], [45.9, -77.6], [44.9, -78.6], [50, -112]], 1], ['Mexico', [[28.3, -105.6], [25, -102.5]], 1], ['Cuba', [21.9, -79.4], 2], ['Bahamas', [24.4, -76.6], 3]];
const COUNTRIES = COUNTRY.map(([n, la, lo, t]) => [n, [la, lo], t]);
sizes.push(write('labels.json', { countries: COUNTRIES, seas: SEA, usContext: CTX_US, states: stLabels.map(([a, n, la, lo], i) => [a, n, [la, lo], i < 20 ? 1 : i < 38 ? 2 : 3]) }));

let total = 0; for (const [n, b] of sizes) { total += b; console.log(`${n.padEnd(18)} ${(b / 1024).toFixed(0).padStart(5)} KB`); }
console.log(`${'total'.padEnd(18)} ${(total / 1024).toFixed(0).padStart(5)} KB`);
