// M8 freight audit: invoice vs quote, line checks against the rate card, lane variance.
import { type Ctx, inWin, memo, money, num, od, pct, r2, r4, sum } from './core';
import { dockHours } from './orders';
import type { Info, Invoice } from './types';

export type Unapproved = { code: string; amount: number; why: string };
/** flagged = variance over 5% or any unapproved line; review = flagged and open/disputed; dispute = an unapproved line and open/disputed. */
export type Audit = { id: string; vendor: string; lane: string; kind: Invoice['kind']; issued: string; quote: number; invoiced: number; variance: number; varianceUsd: number;
  accessorialShare: number; unapproved: Unapproved[]; unapprovedUsd: number; flagged: boolean; review: boolean; dispute: boolean; status: Invoice['status']; info: Info };
export function audit(x: Ctx, inv: Invoice): Audit {
  return memo(x, 'inv:' + inv.id, () => {
    const card = x.C.audit.rateCard, bad: Unapproved[] = [];
    for (const ln of inv.lines) {
      if (ln.code === 'base') continue;
      if (!(ln.code in card)) { bad.push({ code: ln.code, amount: ln.amount, why: 'Not on the rate card' }); continue; }
      if (Math.abs(ln.rate - card[ln.code]) > 0.005) { bad.push({ code: ln.code, amount: ln.amount, why: `Rate ${money(ln.rate)} vs card ${money(card[ln.code])}` }); continue; }
      if (ln.code === 'detention_hr' && inv.ref_kind === 'leg') {
        const w = dockHours(x.leg.get(inv.ref)!);
        const okH = w == null ? null : Math.ceil((w - x.C.dock.freeHours) * 2) / 2;
        if (okH == null || ln.qty > okH + 1e-9) bad.push({ code: ln.code, amount: ln.amount, why: `Billed ${num(ln.qty)} h, dock record shows ${num(okH)} h` });
      }
    }
    const v = (inv.invoiced_usd - inv.quote_usd) / inv.quote_usd;
    const acc = sum(inv.lines.filter(l => l.code !== 'base').map(l => l.amount));
    const flagged = v > x.C.audit.varianceFlag || bad.length > 0, live = inv.status === 'open' || inv.status === 'disputed';
    return { id: inv.id, vendor: inv.vendor, lane: inv.lane, kind: inv.kind, issued: inv.issued_at, quote: inv.quote_usd, invoiced: inv.invoiced_usd, variance: r4(v),
      varianceUsd: r2(inv.invoiced_usd - inv.quote_usd), accessorialShare: r4(acc / inv.invoiced_usd), unapproved: bad, unapprovedUsd: r2(sum(bad.map(b => b.amount))),
      flagged, review: flagged && live, dispute: bad.length > 0 && live, status: inv.status,
      info: { f: 'Variance = (invoice - quote) / quote; flag over ' + pct(x.C.audit.varianceFlag) + ' or any unapproved line',
        inputs: { quote: inv.quote_usd, invoiced: inv.invoiced_usd },
        calc: `(${money(inv.invoiced_usd)} - ${money(inv.quote_usd)}) / ${money(inv.quote_usd)} = ${pct(r4(v))}` } };
  });
}

export type Variance = { n: number; value: number | null; info: Info };
export function varianceGroup(x: Ctx, lids: string[]): Variance {
  const set = new Set(lids);
  const vs = x.db.invoices.filter(v => set.has(v.lane) && inWin(x, od(v.issued_at)));
  const q = sum(vs.map(v => v.quote_usd)), i = sum(vs.map(v => v.invoiced_usd));
  const val = q ? r4((i - q) / q) : null;
  return { n: vs.length, value: val, info: { f: 'Lane variance = sum(invoice - quote) / sum(quote), invoices issued in the window', inputs: { quote: r2(q), invoiced: r2(i) },
    calc: q ? `(${money(r2(i))} - ${money(r2(q))}) / ${money(r2(q))} = ${pct(val)}` : 'no invoices' } };
}
