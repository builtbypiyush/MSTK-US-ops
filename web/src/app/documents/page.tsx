import Link from 'next/link';
import { Card, Chip, PageHeader } from '@/components/ui';
import { Group, Ix, Num, num, plural } from '@/components/PagesB';
import { getDb } from '@/lib/store';
import { getEngine, customerName, fmtDate, fmtDateTime, laneLabel, productName, tone, usd, vendorName } from '@/lib/selectors';
import { DOCS, DOC_NAME } from '@/lib/engine/core';
import type { Bill, Gate } from '@/lib/engine';

export const dynamic = 'force-dynamic';

const SHORT: Record<string, string> = { isf: 'ISF', ci_pl: 'CI/PL', coa: 'CoA', sds: 'SDS', dg_decl: 'DG', tsca_cert: 'TSCA', hts: 'HTS' };
const T = (s: string | null | undefined) => { const t = tone(s); return t === 'muted' ? 'none' : t; };
const docLine = (t: string, why: string | null) => (why && why.startsWith(DOC_NAME[t]) ? why : `${DOC_NAME[t]}: ${why}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function Documents() {
  const v = getEngine(await getDb()), C = v.C, L = C.lifecycle;
  const w0 = v.rca.window.start;
  const rows = v.db.bills.map(b => ({ b, g: v.bills[b.id].gate, s: v.bills[b.id].isf }));
  const arriving = rows.filter(r => !r.b.ata).sort((a, b) => (a.b.eta_current < b.b.eta_current ? -1 : 1));
  const arrived = rows.filter(r => r.b.ata && r.b.ata.slice(0, 10) >= w0).sort((a, b) => (a.b.ata! > b.b.ata! ? -1 : 1));
  const missed = rows.filter(r => r.g.atGate && r.g.atGate.status !== 'green').sort((a, b) => (a.g.gateDate > b.g.gateDate ? -1 : 1));
  const missedOpen = missed.filter(r => r.g.fixableGaps.length);
  const recentMissed = missed.filter(r => r.g.gateDate >= w0 || r.g.fixableGaps.length);
  const failNow = arriving.filter(r => r.g.now.status !== 'green');

  // headline: a BL that went through the gate short and is still short beats everything; then BLs arriving short
  let head: string;
  if (missedOpen.length) {
    const r = missedOpen[0], d = r.g.now.docs.find(x => !x.ok && r.g.fixableGaps.includes(x.type))!;
    const hold = v.holds.find(h => h.bl === r.b.id && h.open);
    head = `BL ${r.b.id} went through the gate ${r.g.atGate!.status} on ${fmtDate(r.g.gateDate)} with a bad ${DOC_NAME[d.type]}, and it is still not fixed${hold ? `; the cargo is now in a ${hold.type === 'tsca' ? 'TSCA' : hold.type} hold` : ''}.`;
  } else if (failNow.length) {
    const r = failNow[0];
    head = `BL ${r.b.id}, due ${fmtDate(r.b.eta_current)}, has ${r.g.now.passing} of 7 documents passing with the gate on ${fmtDate(r.g.gateDate)}.`;
  } else head = `All ${arriving.length} BLs still on the water pass 7 of 7 documents.`;

  const filed = rows.filter(r => r.s.filed && r.b.load_at.slice(0, 10) >= w0);
  const recent = (r: (typeof rows)[number]) => r.b.load_at.slice(0, 10) >= w0 || !r.b.ata;
  const viol = rows.filter(r => r.s.violation && recent(r)).sort((a, b) => (a.b.load_at > b.b.load_at ? -1 : 1));
  const buf = rows.filter(r => r.s.bufferMiss && !r.s.violation && recent(r)).sort((a, b) => (a.b.load_at > b.b.load_at ? -1 : 1));
  const notFiled = rows.filter(r => !r.s.filed);

  const Cells = ({ g, b }: { g: Gate; b: Bill }) => <>{DOCS.map(t => {
    const now = g.now.docs.find(d => d.type === t)!, at = g.atGate?.docs.find(d => d.type === t);
    const late = now.ok && at && !at.ok;
    return <td key={t} className={`doc-c ${now.ok ? (late ? 'late' : 'ok') : 'no'}`} title={`${DOC_NAME[t]}: ${now.ok ? (late ? 'passes now, failed at the gate: ' + at!.why : 'passes') : now.why}`}>
      <span aria-label={`${DOC_NAME[t]} ${now.ok ? 'passes' : 'fails'} for ${b.id}`}>{now.ok ? '✓' : '✗'}</span></td>;
  })}</>;
  const Fails = ({ g }: { g: Gate }) => {
    const lines = g.now.docs.filter(d => !d.ok).map(d => docLine(d.type, d.why))
      .concat((g.atGate?.docs || []).filter(d => !d.ok && g.now.docs.find(x => x.type === d.type)!.ok).map(d => `${DOC_NAME[d.type]} failed at the gate, fixed since: ${d.why}`));
    return lines.length ? <ul className="doc-why">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul> : null;
  };
  const matrix = (rs: typeof rows, showAta: boolean) => <table className="pb-t doc-m">
    <thead><tr><th>BL</th><th className="n pb-hm">{showAta ? 'Arrived' : 'ETA'}</th><th className="n pb-hm">Gate</th>{DOCS.map(t => <th key={t} className="doc-h" title={DOC_NAME[t]}>{SHORT[t]}</th>)}<th className="n">Now</th></tr></thead>
    {rs.map(({ b, g }) => <tbody key={b.id} id={b.id} className="doc-r">
      <tr><td><Link href={`/shipments/${b.id}`} prefetch={false} className="num">{b.id}</Link><small className="pb-sub pb-hm">{productName(v, b.product)} · {laneLabel(v, b.lane)}</small>
          <small className="pb-sub pb-mi">gate {fmtDate(g.gateDate)}{g.atGate ? `, was ${g.atGate.status}` : ''}</small></td>
        <td className="n pb-hm">{fmtDate(showAta ? b.ata : b.eta_current)}</td>
        <td className="n pb-hm">{fmtDate(g.gateDate)}{g.atGate ? <small className={`pb-sub tx-${T(g.atGate.status) === 'none' ? '' : T(g.atGate.status)}`}>was {g.atGate.status}</small> : <small className="pb-sub">ahead</small>}</td>
        <Cells g={g} b={b} />
        <td className="n"><Chip tone={T(g.now.status) as 'good'}>{g.now.passing}/7</Chip><Ix title="Document readiness" info={g.info} /></td></tr>
      {g.now.passing < 7 || (g.atGate && g.atGate.passing < 7) ? <tr className="doc-f"><td colSpan={11}><Fails g={g} /></td></tr> : null}
    </tbody>)}
  </table>;

  return <div className="pb">
    <PageHeader eyebrow={`Documents · data to ${fmtDate(v.asOf)}`} title={head}
      sub={<>Every BL needs {num(DOCS.length)} documents passing {L.gateOffsetDays} days before arrival: ISF, invoice and packing list, CoA, SDS, DG declaration, TSCA certification and HTS code.
        Any gap at ETA −{L.gateOffsetDays} blocks ready for clearance. The DG declaration, TSCA certificate type and HTS code must also match the product master.
        <span className="pb-src"> ISF must be filed {L.isfRuleHours} hours before loading, ${C.isfPenalty.toLocaleString('en-US')} per violation (CBP); the cockpit wants {L.isfBufferHours}.</span></>} />

    <Card title="Missed at the gate" sub={`status on the gate date, ETA −${L.gateOffsetDays}`}>
      {recentMissed.length ? recentMissed.map(({ b, g }) => {
        const still = g.fixableGaps.length > 0, hold = v.holds.find(h => h.bl === b.id && h.open);
        return <div key={b.id} className="doc-miss">
          <div className="doc-mh"><i className={`dot ${still ? 'bad' : 'warn'}`} /><b><Link href={`#${b.id}`} className="num">{b.id}</Link></b>
            <span className="muted">{productName(v, b.product)} for {b.order ? customerName(v, v.db.orders.find(o => o.id === b.order)?.customer) : 'stock'} · {vendorName(v, b.shipper)}</span></div>
          <div className="doc-two">
            <div><small className="muted">At the gate, {fmtDate(g.gateDate)}</small><div><Chip tone={T(g.atGate!.status) as 'warn'}>{cap(g.atGate!.status)}, {g.atGate!.passing} of 7</Chip></div>
              <ul className="doc-why">{g.atGate!.docs.filter(d => !d.ok).map(d => <li key={d.type}>{docLine(d.type, d.why)}</li>)}</ul></div>
            <div><small className="muted">Now</small><div><Chip tone={T(g.now.status) as 'warn'}>{cap(g.now.status)}, {g.now.passing} of 7</Chip><Ix title="Document readiness" info={g.info} /></div>
              <ul className="doc-why">{still ? g.now.docs.filter(d => !d.ok).map(d => <li key={d.type}>{docLine(d.type, d.why)}</li>)
                : <li>{g.now.docs.some(d => !d.ok) ? 'Only the ISF timing is left, and that cannot be fixed after filing.' : 'Fixed after the gate.'}</li>}
                {hold ? <li><Link href={`/customs#${hold.id}`} prefetch={false}>{hold.type === 'tsca' ? 'TSCA' : cap(hold.type)} hold open {Math.round(hold.ageHours!)} h, {hold.level}</Link></li> : null}</ul></div>
          </div></div>;
      }) : <p className="muted">No BL went through the gate short in {C.windowDays} days.</p>}
    </Card>

    <Card title="On the water" sub={`${arriving.length} BLs, soonest first`}>
      {matrix(arriving, false)}
      <p className="legend"><span><b className="tx-good">✓</b> passes</span><span><b className="tx-bad">✗</b> fails now</span><span><b className="tx-warn">✓</b> passes now, failed at the gate</span>
        <span className="pb-hm">Hover a cell for the reason</span></p>
    </Card>

    <Card title={`Arrived in the last ${C.windowDays} days`} sub={`${arrived.length} BLs, newest first`}>
      <Group title="Gate result for each arrival" count={arrived.length} sub={`${arrived.filter(r => r.g.atGate && r.g.atGate.status !== 'green').length} not green at the gate`}>{matrix(arrived, true)}</Group>
    </Card>

    <Card id="isf" title="ISF" sub={`${filed.length} filed for BLs loaded in ${C.windowDays} days, plus any still on the water`}>
      <p className="read" style={{ marginTop: 0 }}>{viol.length ? `${Num(viol.length)} ${plural(viol.length, 'violation')} under ${L.isfRuleHours} h, ${usd(viol.reduce((a, r) => a + (r.s.exposure || 0), 0))} exposure. ` : `No filing under ${L.isfRuleHours} h. `}
        {buf.length ? `${Num(buf.length)} more filed inside ${L.isfBufferHours} h, inside the rule, with no time left to fix a rejected filing.` : `No other filing inside ${L.isfBufferHours} h.`}{notFiled.length ? ` ${Num(notFiled.length)} not filed yet.` : ''}</p>
      <table className="pb-t">
        <thead><tr><th>BL</th><th className="pb-hm">Origin</th><th className="n pb-hm">Load</th><th className="n pb-hm">Filed</th><th className="n">Before load</th><th className="n">Result</th></tr></thead>
        <tbody>{[...viol, ...buf].map(({ b, s }) => <tr key={b.id}>
          <td><Link href={`/shipments/${b.id}`} prefetch={false} className="num">{b.id}</Link><small className="pb-sub">{vendorName(v, b.broker)}</small></td>
          <td className="pb-hm">{laneLabel(v, b.lane).split(' → ')[0]}</td><td className="n pb-hm">{fmtDateTime(b.load_at)}</td><td className="n pb-hm">{fmtDateTime(s.filed)}</td>
          <td className="n">{s.hoursBefore} h<Ix title="ISF hours before load" info={s.info} /></td>
          <td className="n">{s.violation ? <Chip tone="bad">{usd(s.exposure)} exposure</Chip> : <Chip tone="warn">under {L.isfBufferHours} h</Chip>}</td></tr>)}</tbody>
      </table>
      {!viol.length && !buf.length ? <p className="muted">Every ISF went in at least {L.isfBufferHours} h before load.</p> : null}
    </Card>
  </div>;
}
