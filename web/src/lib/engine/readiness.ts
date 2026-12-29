// Readiness windows (Q4 trucks, Hormuz, CNY, hurricanes) and the new-lane launch gate.
import { type Ctx, od, pct, std, strSort } from './core';
import { flags } from './flags';
import { orderView, tenderLane } from './orders';

export type WindowLane = { lane: string; status: 'green' | 'amber' | 'red'; red: string[]; why: string[] };
export type ReadinessWin = { id: string; name: string; start: string; end: string | null; state: 'active' | 'past' | 'upcoming' | 'later'; note: string; lanes: WindowLane[] };
export type LaunchCheck = { check: string; ok: boolean; note: string | null };
/** pass_ (with the underscore, as the reference writes it) = every check true */
export type LaunchGate = { lane: string; name: string; pass_: boolean; passing: number; of: number; checks: LaunchCheck[] };
export type Readiness = { windows: ReadinessWin[]; launch: LaunchGate[] };

export function readiness(x: Ctx): Readiness {
  const windows: ReadinessWin[] = [];
  for (const w of x.C.readiness.windows) {
    const s = od(w.start), e = w.end ? od(w.end) : null;
    const state: ReadinessWin['state'] = s <= x.today && (e == null || x.today <= e) ? 'active' : e != null && x.today > e ? 'past'
      : s - x.today <= x.C.readiness.lookaheadDays ? 'upcoming' : 'later';
    const lanes: WindowLane[] = [];
    for (const l of x.db.lanes) {
      if (l.status !== 'live') continue;
      if (w.scope === 'origin' && !(w.origins || []).includes(l.origin)) continue;
      if (w.scope === 'port' && !(w.ports || []).includes(l.port)) continue;
      const ov = (x.ordersByLane.get(l.id) || []).map(o => orderView(x, o.id));
      const red = strSort(ov.filter(v => v.status === 'open' && v.slack < 0).map(v => v.id));
      const why: string[] = []; let st: WindowLane['status'];
      if (w.id === 'q4') {
        const fl = flags(x).filter(f => f.rule === 'carrier_lane' && f.lane === l.id);
        const ta = tenderLane(x, l.id).firstAcceptance;
        st = fl.length ? 'red' : ta != null && ta < x.C.tender.bad ? 'amber' : 'green';
        if (fl.length) why.push(fl[0].title);
        if (ta != null) why.push(`First-tender acceptance ${pct(ta)}`);
      } else if (w.id === 'hormuz') {
        st = red.length ? 'red' : 'amber';
        why.push(`Cockpit standard ${std(x, l.id).ocean} plus or minus ${std(x, l.id).oceanSd} days`);
        if (red.length) why.push(`${red.length} open ${red.length === 1 ? 'order' : 'orders'} red: ${red.join(', ')}`);
      } else {
        const bk = x.db.bills.filter(b => b.lane === l.id && s <= od(b.etd_planned) && e != null && od(b.etd_planned) <= e);
        st = bk.length || state === 'active' ? 'amber' : state === 'later' ? 'green' : 'amber';
        why.push(w.id === 'cny' ? `${bk.length} ${bk.length === 1 ? 'booking sails' : 'bookings sail'} inside the window` : 'Plan alternate port and pre-pull before the window');
      }
      lanes.push({ lane: l.id, status: st, red, why });
    }
    windows.push({ id: w.id, name: w.name, start: w.start, end: w.end, state, note: w.note, lanes });
  }
  const launch: LaunchGate[] = [];
  for (const l of x.db.lanes) {
    if (l.status !== 'proposed') continue;
    const { notes = {}, ...g } = (l.launch || {}) as Record<string, unknown> & { notes?: Record<string, string> };
    const prods = l.products.map(p => x.prod.get(p)!);
    g.product_master = prods.every(p => p.hts && p.tsca_cert && (p.un == null || (p.hazmat_class && p.pg)));
    const checks = x.C.launchGate.map(k => ({ check: k, ok: !!g[k], note: notes[k] ?? null }));
    launch.push({ lane: l.id, name: l.name, pass_: checks.every(c => c.ok), passing: checks.filter(c => c.ok).length, of: checks.length, checks });
  }
  return { windows, launch };
}
