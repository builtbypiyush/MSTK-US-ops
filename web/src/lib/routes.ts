// Ocean routing for the world map: waypoints a lane is drawn through, so lines follow real sea lanes
// instead of cutting across land. Drawing only; transit days come from the engine, not from these points.
//
// India, Oman and the Gulf to the US Gulf or East Coast: Arabian Sea, Bab-el-Mandeb, Suez, Gibraltar, Atlantic.
//   In Dec 2026 carriers split between Suez and the Cape (about half each by crossings), so Suez is drawn
//   and the route note says "Suez or Cape, by carrier".
// China and Korea to the US West Coast: straight across the Pacific.
// China and Korea to the US Gulf or East Coast: Pacific, Panama Canal, Caribbean.
export type LL = [number, number];

const HORMUZ: LL[] = [[26.4, 56.6], [24.6, 58.8]];
const TO_SUEZ: LL[] = [[13.2, 52], [12.6, 43.5], [20, 38.5], [27.6, 34.0], [30.4, 32.5], [32.6, 30], [35.2, 18], [37.2, 6], [35.95, -5.6]];
const ATL_TO_GULF: LL[] = [[33, -30], [26, -62], [24.4, -80.5], [24.6, -84.5], [27.6, -92]];
const ATL_TO_EAST = (dest: LL): LL[] => [[36.5, -30], [dest[0] - 1, dest[1] + 12]];
const PAC_TO_PANAMA: LL[] = [[30, 150], [20, -160], [12, -110], [7.5, -80.2], [9.4, -79.9], [11.5, -77.5]];
const CARIB_TO_GULF: LL[] = [[16, -80], [21.6, -85.6], [26, -90]];
const CARIB_TO_EAST = (dest: LL): LL[] => [[19.8, -74.2], [25, -76.5], [dest[0] - 1.5, dest[1] + 3]];

const isGulfOrEastUS = (d: LL) => d[1] > -100;
const isGulfUS = (d: LL) => d[1] > -100 && d[0] < 31 && d[1] < -84;

export function seaRoute(from: LL, to: LL): { via: LL[]; note: string } {
  const [, lng] = from;
  if (lng > 40 && lng < 80) {               // India, Oman, UAE
    if (!isGulfOrEastUS(to)) return { via: [], note: 'West Coast routing' };
    const start = lng > 55 && from[0] > 24 ? HORMUZ : [];   // Jebel Ali leaves through Hormuz
    const atl = isGulfUS(to) ? ATL_TO_GULF : ATL_TO_EAST(to);
    return { via: [...start, ...TO_SUEZ, ...atl], note: 'Suez or Cape, by carrier' };
  }
  if (lng > 100) {                           // China, Korea
    if (!isGulfOrEastUS(to)) return { via: [], note: 'Transpacific' };
    return { via: [...PAC_TO_PANAMA, ...(isGulfUS(to) ? CARIB_TO_GULF : CARIB_TO_EAST(to))], note: 'Via Panama' };
  }
  return { via: [], note: '' };
}
