'use client';
// Lane map: vector base map from public/map (world-atlas, us-atlas; no tile server) with ports, 3PLs and plants
// as labelled chips and lanes as curves. The drawing lives in public/map/lane-core.js so a static copy of the page
// can rebuild the same map from the data-map attribute (window.LaneMap.mountAll()).
import { useEffect, useRef, useState } from 'react';

export type MapTone = 'good' | 'warn' | 'bad' | 'muted';
export type LatLng = [lat: number, lng: number];
/** A port, 3PL or plant. label = chip text (short code); name = full name in the hover tip; caption shows the name under the chip. */
export type MapPoint = { id: string; lat: number; lng: number; label: string; tone: MapTone; href: string; name?: string; caption?: boolean; must?: boolean };
/** must: the chip always shows (placed first, further out if needed); other chips give way */
/** A lane. via = optional waypoints the curve passes through (e.g. a strait or canal); dashed for planned or idle lanes. */
export type MapLine = { from: LatLng; to: LatLng; tone: MapTone; weight?: number; label?: string; href?: string; via?: LatLng[]; dashed?: boolean };
export type MapView = 'world' | 'us';

type Api = { map: import('leaflet').Map; destroy: () => void };
declare global { interface Window { L: typeof import('leaflet'); LaneMap: { create: (o: Record<string, unknown>) => Api; mountAll: (root?: ParentNode) => void } } }

function loadScript(src: string) {
  return new Promise<void>((res, rej) => {
    if (window.LaneMap) return res();
    if (document.querySelector(`script[src="${src}"]`)) { const t = setInterval(() => { if (window.LaneMap) { clearInterval(t); res(); } }, 40); return; }
    const s = document.createElement('script'); s.src = src; s.onload = () => res(); s.onerror = rej; document.head.appendChild(s);
  });
}

export default function LaneMap({ view, points, lines = [], legend, height }: { view: MapView; points: MapPoint[]; lines?: MapLine[]; legend?: string; height?: number }) {
  const el = useRef<HTMLDivElement>(null); const [msg, setMsg] = useState('Loading map…');
  useEffect(() => {
    let dead = false, api: Api | null = null;
    (async () => {
      const L = (await import('leaflet')).default; window.L = L;
      await loadScript('/map/lane-core.js');
      if (dead || !el.current) return;
      api = window.LaneMap.create({ el: el.current, view, points, lines, base: '/map/',
        onReady: () => { if (!dead) setMsg(''); }, onError: () => { if (!dead) setMsg('Base map could not load'); } });
    })().catch(() => setMsg('Map could not load'));
    return () => { dead = true; api?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);   // built once per mount; props come from the server and do not change
  return <div className="lanemap" data-map={JSON.stringify({ view, points, lines })}>
    <div ref={el} className="mapbox" style={height ? { height } : undefined}>{msg ? <div className="load">{msg}</div> : null}</div>
    {legend ? <p className="read" style={{ fontSize: 13 }}>{legend}</p> : null}
  </div>;
}
