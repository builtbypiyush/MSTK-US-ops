import type { ReactNode } from 'react';
import Link from 'next/link';
import { Chip } from '@/components/ui';
import { Page, Section, HowItWorks, Line, Facts, Help, Term } from '@/components/Kit';
import { Ix, plural } from '@/components/PagesB';
import { withTerms } from '@/components/Terms';
import { HOLD_LABEL, ESC_WHO } from '@/components/Cockpit';
import { getDb } from '@/lib/store';
import { getEngine, customerName, docsShort, fmtDate, fmtDateTime, laneLabel, productName, tone, usd, vendorName } from '@/lib/selectors';
import { DOCS, DOC_NAME } from '@/lib/engine/core';
import type { Bill, Gate } from '@/lib/engine';

export const dynamic = 'force-dynamic';

const SHORT: Record<string, string> = { isf: 'ISF', ci_pl: 'CI/PL', coa: 'CoA', sds: 'SDS', dg_decl: 'DG', tsca_cert: 'TSCA', hts: 'HTS' };
const T = (s: string | null | undefined) => { const t = tone(s); return t === 'muted' ? 'none' : t; };
const docLine = (t: string, why: string | null) => (why && why.startsWith(DOC_NAME[t]) ? why : `${DOC_NAME[t]}: ${why}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const d = (s: string | null | undefined) => (s ? fmtDate(s) : 'not set');
const dt = (s: string | null | undefined) => (s ? fmtDateTime(s) : 'not set');
const bls = (n: number) => `${n} ${plural(n, 'BL', 'BLs')}`;

export default async function Documents() {
  const v = getEngine(await getDb()), C = v.C, L = C.lifecycle;
  const w0 = v.rca.window.start;
  const rows = v.db.bills.map(b => ({ b, g: v.bills[b.id].gate, s: v.bills[b.id].isf }));
  const arriving = rows.filter(r => !r.b.ata).sort((a, b) => (a.b.eta_current < b.b.eta_current ? -1 : 1));
  const arrived = rows.filter(r => r.b.ata && r.b.ata.slice(0, 10) >= w0).sort((a, b) => (a.b.ata! > b.b.ata! ? -1 : 1));
  const missed = rows.filter(r => r.g.atGate && r.g.atGate.status !== 'green').sort((a, b) => (a.g.gateDate > b.g.gateDate ? -1 : 1));
  const missedOpen = missed.filter(r => r.g.fixableGaps.length);
  const recentMissed = missed.filter(r => r.g.gateDate >= w0 || r.g.fixableGaps.length).sort((a, b) => b.g.fixableGaps.length - a.g.fixableGaps.length || (a.g.gateDate > b.g.gateDate ? -1 : 1));
  const failNow = arriving.filter(r => r.g.now.status !== 'green');
  const arrivedShort = arrived.filter(r => r.g.atGate && r.g.atGate.status !== 'green').length;

  // title: a BL that went through the gate short and is still short beats everything; then BLs arriving short
  // the same list and the same first BL as the Overview clock
  const short = docsShort(v), s0 = short[0];
  let title: ReactNode;
  if (s0 && s0.g.atGate && s0.g.fixableGaps.length) {
    const doc = s0.g.now.docs.find(x => !x.ok && s0.g.fixableGaps.includes(x.type))!;
    title = `${short.length} ${plural(short.length, 'BL', 'BLs')} short now. ${s0.b.id}: ${SHORT[doc.type]} still failing.`;
  } else if (s0) title = `${short.length} ${plural(short.length, 'BL', 'BLs')} short now. ${s0.b.id}: ${s0.g.now.passing} of 7 pass.`;
  else title = `All ${bls(arriving.length)} on the water pass 7 of 7.`;

  const filed = rows.filter(r => r.s.filed && r.b.load_at.slice(0, 10) >= w0);
  const recent = (r: (typeof rows)[number]) => r.b.load_at.slice(0, 10) >= w0 || !r.b.ata;
  const viol = rows.filter(r => r.s.violation && recent(r)).sort((a, b) => (a.b.load_at > b.b.load_at ? -1 : 1));
  const buf = rows.filter(r => r.s.bufferMiss && !r.s.violation && recent(r)).sort((a, b) => (a.b.load_at > b.b.load_at ? -1 : 1));
  const notFiled = rows.filter(r => !r.s.filed);
  const exposure = viol.reduce((a, r) => a + (r.s.exposure || 0), 0);

  const Cells = ({ g, b }: { g: Gate; b: Bill }) => <>{DOCS.map(t => {
    const now = g.now.docs.find(x => x.type === t)!, at = g.atGate?.docs.find(x => x.type === t);
    const late = now.ok && at && !at.ok;
    return <td key={t} className={`doc-c ${now.ok ? (late ? 'late' : 'ok') : 'no'}`} title={`${DOC_NAME[t]}: ${now.ok ? (late ? 'passes now, failed at the gate: ' + at!.why : 'passes') : now.why}`}>
      <span aria-label={`${DOC_NAME[t]} ${now.ok ? 'passes' : 'fails'} for ${b.id}`}>{now.ok ? '✓' : '✗'}</span></td>;
  })}</>;
  const Fails = ({ g }: { g: Gate }) => {
    const lines = g.now.docs.filter(x => !x.ok).map(x => docLine(x.type, x.why))
      .concat((g.atGate?.docs || []).filter(x => !x.ok && g.now.docs.find(y => y.type === x.type)!.ok).map(x => `${DOC_NAME[x.type]} failed at the gate, fixed since: ${x.why}`));
    return lines.length ? <ul className="doc-why">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul> : null;
  };
  const legend = <div className="kt-p muted dc-leg">One column per paper, soonest first.<Help title="Cells"><span className="kq-l">Green tick: passes. Red cross: fails now. Amber tick: failed at the gate, fixed since.</span>
    <span className="kq-l">Hover a cell for the reason. Failing papers are listed under the BL.</span></Help></div>;
  const matrix = (rs: typeof rows, showAta: boolean) => <table className="pb-t doc-m">
    <thead><tr><th>BL</th><th className="n pb-hm">{showAta ? 'Arrived' : 'ETA'}</th><th className="n pb-hm">Gate</th>{DOCS.map(t => <th key={t} className="doc-h"><Term k={SHORT[t]} plain /></th>)}<th className="n">Now</th></tr></thead>
    {rs.map(({ b, g }) => <tbody key={b.id} id={`g-${b.id}`} className="doc-r">
      <tr><td><Link href={`/shipments/${b.id}`} prefetch={false} className="num">{b.id}</Link><small className="pb-sub pb-hm">{productName(v, b.product)} · {laneLabel(v, b.lane)}</small>
          <small className="pb-sub pb-mi">gate {d(g.gateDate)}{g.atGate ? `, was ${g.atGate.status}` : ''}</small></td>
        <td className="n pb-hm">{d(showAta ? b.ata : b.eta_current)}</td>
        <td className="n pb-hm">{d(g.gateDate)}{g.atGate ? <small className={`pb-sub tx-${T(g.atGate.status) === 'none' ? '' : T(g.atGate.status)}`}>was {g.atGate.status}</small> : <small className="pb-sub">ahead</small>}</td>
        <Cells g={g} b={b} />
        <td className="n"><Chip tone={T(g.now.status) as 'good'}>{g.now.passing}/7</Chip><Ix title="Document readiness" info={g.info} /></td></tr>
      {g.now.passing < 7 || (g.atGate && g.atGate.passing < 7) ? <tr className="doc-f"><td colSpan={11}><Fails g={g} /></td></tr> : null}
    </tbody>)}
  </table>;

  return <Page icon="documents" eyebrow="Documents" meta={`data to ${fmtDate(v.asOf)}`} title={title}
    sub={<>Every <Term k="BL" /> needs 7 papers<Help title="The 7 papers">{DOCS.map(t => <span key={t} className="kq-l"><b>{SHORT[t]}</b>{DOC_NAME[t]}{t === 'isf' ? ', filed with CBP before loading' : ''}.</span>)}</Help> passing at <Term k="ETA-5" />, 5 days before arrival.</>}
    nums={[
      { label: 'Short now', value: short.length, tone: short.length ? 'bad' : 'good', sub: short.length ? `${missedOpen.length} missed the gate, ${short.length - missedOpen.length} on the water` : 'every BL passes' },
      { label: `Missed the gate, ${C.windowDays} days`, value: recentMissed.length, tone: missedOpen.length ? 'bad' : recentMissed.length ? 'warn' : 'good', sub: missedOpen.length ? `${missedOpen.length} still short` : 'all fixed since' },
      { label: <span><Term k="ISF" /> under {L.isfRuleHours} h</span>, value: viol.length, tone: viol.length ? 'bad' : 'good', sub: viol.length ? `${usd(exposure)} exposure` : 'no violation' },
      { label: `Arrived, ${C.windowDays} days`, value: arrived.length, sub: `${arrivedShort} not green at the gate` },
    ]}>

    <Section open title="Missed at the gate" count={recentMissed.length ? bls(recentMissed.length) : 'none'} hint={`status on the gate date, ETA-${L.gateOffsetDays}, and now`}>
      {recentMissed.length ? recentMissed.map(({ b, g }, i) => {
        const still = g.fixableGaps.length > 0, hold = v.holds.find(h => h.bl === b.id && h.open);
        const bad = g.atGate!.docs.filter(x => !x.ok).map(x => SHORT[x.type]);
        return <Line key={b.id} id={b.id} open={i === 0} tone={still ? 'bad' : 'warn'} code={still ? 'open' : 'fixed'}
          title={withTerms(`${productName(v, b.product)} for ${b.order ? customerName(v, v.db.orders.find(o => o.id === b.order)?.customer) : 'stock'}: ${bad.join(', ')} failed at the gate`)}
          k={<span className={`tx-${T(g.now.status)}`}>{g.now.passing}/7</span>} ksub="now">
          <p className="muted">BL <Link href={`/shipments/${b.id}`} prefetch={false} className="num">{b.id}</Link> · {vendorName(v, b.shipper)} · {laneLabel(v, b.lane)}</p>
          {hold ? <p className="act"><Link href={`/customs#${hold.bl}`} prefetch={false}>{HOLD_LABEL[hold.type]} hold open {Math.round(hold.ageHours ?? 0)} h</Link>{hold.level ? `, ${ESC_WHO[hold.level]}` : ''}: the cargo is stopped until this paper is fixed.</p> : null}
          <div className="doc-two">
            <div><small className="muted">At the gate, {d(g.gateDate)}</small><div><Chip tone={T(g.atGate!.status) as 'warn'}>{cap(g.atGate!.status)}, {g.atGate!.passing} of 7</Chip></div>
              <ul className="doc-why">{g.atGate!.docs.filter(x => !x.ok).map(x => <li key={x.type}>{docLine(x.type, x.why)}</li>)}</ul></div>
            <div><small className="muted">Now</small><div><Chip tone={T(g.now.status) as 'warn'}>{cap(g.now.status)}, {g.now.passing} of 7</Chip><Ix title="Document readiness" info={g.info} /></div>
              <ul className="doc-why">{still ? g.now.docs.filter(x => !x.ok).map(x => <li key={x.type}>{docLine(x.type, x.why)}</li>)
                : <li>{g.now.docs.some(x => !x.ok) ? 'Only the ISF timing is left, and that cannot be fixed after filing.' : 'Fixed after the gate.'}</li>}</ul></div>
          </div>
        </Line>;
      }) : <p className="muted">No BL went through the gate short in {C.windowDays} days.</p>}
    </Section>

    <Section title="On the water" count={bls(arriving.length)} hint={failNow.length ? `${failNow.length} short now` : 'all pass 7 of 7'}>
      {legend}{matrix(arriving, false)}
    </Section>

    <Section title={`Arrived, last ${C.windowDays} days`} count={bls(arrived.length)} hint={`${arrivedShort} not green at the gate`}>
      {matrix(arrived, true)}
    </Section>

    <Section id="isf" title="ISF timing" count={viol.length + buf.length ? `${viol.length + buf.length} late` : 'none late'} hint={`${filed.length} filed for BLs loaded in ${C.windowDays} days${notFiled.length ? `, ${notFiled.length} not filed yet` : ''}`}>
      {[...viol, ...buf].map(({ b, s }) => <Line key={b.id} id={`isf-${b.id}`} tone={s.violation ? 'bad' : 'warn'} code={laneLabel(v, b.lane).split(' → ')[0]}
        title={s.violation ? `Filed ${s.hoursBefore} h before load, under the ${L.isfRuleHours} h rule` : `Filed ${s.hoursBefore} h before load, inside the ${L.isfBufferHours} h buffer`}
        k={s.violation ? <span className="tx-bad">{usd(s.exposure)}</span> : `${s.hoursBefore} h`} ksub={s.violation ? 'exposure' : 'before load'}>
        <Facts rows={[
          ['BL', <Link key="b" href={`/shipments/${b.id}`} prefetch={false} className="num">{b.id}</Link>],
          ['Broker', vendorName(v, b.broker)],
          ['Loaded', dt(b.load_at)],
          ['Filed', dt(s.filed)],
          [<>Hours before load<Ix title="ISF hours before load" info={s.info} /></>, `${s.hoursBefore} h`],
          ['Result', s.violation ? `${usd(s.exposure)} exposure` : `inside the rule, no time to fix a rejected filing`],
        ]} />
      </Line>)}
      {!viol.length && !buf.length ? <p className="muted">Every ISF went in at least {L.isfBufferHours} h before load.</p> : null}
    </Section>

    <HowItWorks>
      <p><b>The gate.</b> {L.gateOffsetDays} days before arrival every BL should pass all 7 papers. Any gap then blocks ready for clearance. Green: 7 of 7. Amber: {C.gate.amberMinPassing} or more. Red: fewer.</p>
      <p><b>Matching.</b> The DG declaration, the TSCA certificate type and the HTS code must also match the product master. A paper on file with the wrong type still fails.</p>
      <p><b>ISF.</b> Filed with CBP {L.isfRuleHours} hours before loading, or {usd(C.isfPenalty)} per violation (CBP). The desk wants {L.isfBufferHours} hours, so a rejected filing can still be fixed.</p>
      <p>Demo data. Every company, carrier and number here is made up.</p>
    </HowItWorks>
  </Page>;
}
