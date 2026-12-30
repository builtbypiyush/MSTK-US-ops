import Link from 'next/link';
import { getDb } from '@/lib/store';
import { getEngine, fmtDate, type IssueView } from '@/lib/selectors';
import { hShort } from '@/components/Cockpit';
import { Explain } from '@/components/ui';
import { Page, Section, HowItWorks, Line, Term } from '@/components/Kit';
import { NoteAction, PostButton } from '@/components/Actions';
import { RefLinks, shortDate, termify } from '@/components/Closers';
import { TAXONOMY, TEAMS, ISSUE_OF_LABEL, type IssueType } from '@/lib/taxonomy';

export const dynamic = 'force-dynamic';

const TEAM_WORD: Record<string, string> = { 'Broker / customs': 'the broker', Carrier: 'carriers', Dray: 'dray', '3PL': '3PLs', Customer: 'customers', Finance: 'finance' };
const ROLE: Record<string, string> = { ocean_carrier: 'Ocean carrier', forwarder: 'Forwarder', broker: 'Broker', dray: 'Dray', '3pl': '3PL', truck_carrier: 'Truck carrier', customer: 'Customer' };
const PER_GROUP = 30, INBOX = 50;

// hours left on the SLA (negative = over), from the issue's own hoursOpen
const left = (i: IssueView) => Math.round((i.slaH - i.hoursOpen) * 10) / 10;
const slaText = (i: IssueView) => { const l = left(i); return l < 0 ? `${hShort(-l)} over` : l < 1 ? 'under 1h left' : `${hShort(l)} left`; };
// the one SLA wording: 'open 51h, SLA 24h, 27h over'
const slaLine = (i: IssueView) => `open ${hShort(i.hoursOpen)}, SLA ${hShort(i.slaH)}`;
const slaTone = (i: IssueView) => (i.status !== 'open' ? 'muted' : i.breached ? 'bad' : i.hoursOpen > i.slaH * 0.7 ? 'warn' : 'good');

export default async function Issues({ searchParams }: { searchParams: Promise<{ status?: string; view?: string; role?: string }> }) {
  const sp = await searchParams; const v = getEngine(await getDb());
  const inbox = sp.view === 'inbox';
  const status = sp.status === 'resolved' ? 'resolved' : sp.status === 'all' ? 'all' : 'open';
  const open = v.issues.filter(i => i.status === 'open'), breached = open.filter(i => i.breached);
  const msgs = new Map(v.db.messages.map(m => [m.id, m])), issueOfMsg = new Map(v.issues.filter(i => i.msg).map(i => [i.msg!, i]));
  const byTeam = (xs: IssueView[]) => TEAMS.map(t => ({ t, xs: xs.filter(i => i.owner === t) })).filter(g => g.xs.length);
  const worstTeam = byTeam(breached).sort((a, b) => b.xs.length - a.xs.length)[0];
  const title = !open.length ? 'No issue is open.' : breached.length
    ? `${breached.length} of ${open.length} open issues past SLA, ${worstTeam.xs.length} with ${TEAM_WORD[worstTeam.t]}.`
    : `${open.length} issues open, none past SLA.`;
  const list = v.issues.filter(i => status === 'all' || i.status === status)
    .sort((a, b) => a.status !== b.status ? (a.status === 'open' ? -1 : 1) : a.status === 'open' ? left(a) - left(b) : b.createdAt.localeCompare(a.createdAt));
  const q = (o: Record<string, string | undefined>) => '/issues' + (() => { const s = new URLSearchParams(Object.entries(o).filter(([, x]) => x) as [string, string][]).toString(); return s ? '?' + s : ''; })();
  const ai = v.issues.some(i => i.source === 'ai');
  const worst = [...breached].sort((a, b) => left(a) - left(b))[0];
  const groups = byTeam(list);

  const issueRow = (i: IssueView, openIt: boolean) => {
    const m = i.msg ? msgs.get(i.msg) : undefined, t = TAXONOMY[i.type as IssueType];
    return <Line key={i.id} id={i.id} open={openIt} tone={slaTone(i)} code={i.id} title={termify(i.summary)}
      k={i.status === 'open' ? <span className={i.breached ? 'tx-bad' : ''}>{slaText(i)}</span> : 'closed'} ksub={t?.label ?? i.type}>
      <div className="kt-p muted">{slaLine(i)} <Explain title="SLA clock" formula={i.rank ? `The same clock as Today row ${i.rank}: hours open count from when the exception opened, not from the email. Past SLA when hours open is more than the SLA.` : "Hours open = now (or the close time) − the email's time. Past SLA when hours open is more than the issue type's SLA."}
        inputs={[['Email', shortDate(i.createdAt)], ['Now', shortDate(v.now)], ['Hours open', `${i.hoursOpen}h`], ['SLA', `${i.slaH}h (${t?.label ?? i.type})`]]} math={`${i.hoursOpen}h ${i.hoursOpen > i.slaH ? '>' : '<='} ${i.slaH}h`} />
        {' '}· email {shortDate(i.createdAt)}{i.status === 'resolved' && i.resolvedAt ? ` · closed ${shortDate(i.resolvedAt)}` : ''} · {i.source === 'ai' ? `read by AI${i.confidence != null ? `, ${Math.round(i.confidence * 100)}%` : ''}` : 'read by keyword rule'}</div>
      <p><RefLinks v={v} refs={i.refs} /></p>
      {i.note || i.notes?.length ? <ul className="pc-ev">{(i.notes || []).map((n, j) => <li key={j}><span className="num muted">{shortDate(n.at)}</span> {n.text}</li>)}
        {i.status === 'resolved' && i.note ? <li><b>Closed:</b> {i.note}</li> : null}</ul> : null}
      {m ? <details className="pc-mail"><summary>Source email from {m.from_name}, {m.from_org}</summary>
        <div className="pc-mailb"><div className="muted" style={{ fontSize: 12.5 }}>{shortDate(m.at)} · {ROLE[m.role] ?? m.role} · {m.id}</div><b>{termify(m.subject)}</b><p>{termify(m.body)}</p></div></details> : null}
      <div className="row" style={{ marginTop: 10 }}>
        {i.status === 'open' ? <>
          <NoteAction url={`/api/issues/${i.id}`} label="Resolve" confirmLabel="Resolve" placeholder="What was done" body={{ action: 'resolve' }} />
          <NoteAction url={`/api/issues/${i.id}`} label="Add note" confirmLabel="Save note" placeholder="Note" body={{ action: 'note' }} />
        </> : <PostButton url={`/api/issues/${i.id}`} body={{ action: 'reopen' }}>Reopen</PostButton>}
      </div>
    </Line>;
  };

  return <Page className="rw2b" icon="issues" eyebrow="Issues" meta={`emails to ${fmtDate(v.asOf)}`} title={title}
    sub={<>Partner emails become typed issues, each with an owner team and an <Term k="SLA" /> clock.</>}
    right={<a className="btn" href="/api/export/issues">Export CSV</a>}
    nums={[
      { label: 'Open', value: open.length, sub: `of ${v.issues.length} in all` },
      { label: 'Past SLA', value: breached.length, tone: breached.length ? 'bad' : 'good', sub: worst ? `worst ${slaText(worst)}, ${worst.id}` : 'none' },
      { label: 'Resolved', value: v.issues.length - open.length, sub: 'owner told through the Outbox' },
      { label: 'Emails read', value: v.db.messages.length, sub: ai ? 'new ones by AI' : 'by keyword rules' },
    ]}>
    <nav className="seg kt-seg" aria-label="Filter issues">
      <Link href={q({})} prefetch={false} aria-current={!inbox && status === 'open' ? 'true' : undefined}>Open {open.length}</Link>
      <Link href={q({ status: 'resolved' })} prefetch={false} aria-current={!inbox && status === 'resolved' ? 'true' : undefined}>Resolved {v.issues.length - open.length}</Link>
      <Link href={q({ status: 'all' })} prefetch={false} aria-current={!inbox && status === 'all' ? 'true' : undefined}>All</Link>
      <Link href={q({ view: 'inbox' })} prefetch={false} aria-current={inbox ? 'true' : undefined}>Inbox {v.db.messages.length}</Link>
    </nav>

    {!inbox ? (groups.length ? groups.map(({ t, xs }, gi) => {
      const o = xs.filter(i => i.status === 'open'), b = o.filter(i => i.breached);
      return <Section key={t} open={gi === 0} title={termify(t)} count={o.length ? <>{o.length} open{b.length ? <span className="tx-bad">, {b.length} past SLA</span> : ', inside SLA'}</> : `${xs.length} closed`}>
        {xs.slice(0, PER_GROUP).map((i, j) => issueRow(i, status === 'open' && j === 0 && gi === 0))}
        {xs.length > PER_GROUP ? <p className="muted" style={{ fontSize: 13 }}>Showing {PER_GROUP} of {xs.length}, newest first. The CSV has all of them.</p> : null}
      </Section>;
    }) : <p className="muted">Nothing here.</p>) : <Inbox />}

    <HowItWorks>
      <p><b>Reading.</b> {ai ? 'An AI reads new emails; the seed was read by keyword rules.' : `Keyword rules read all ${v.db.messages.length} emails; no AI key needed.`} Status updates with nothing to do become no issue.</p>
      <p><b>Closing.</b> Resolving an issue tells the owner team through the Outbox.</p>
      <div className="tw"><table className="pb-t"><thead><tr><th>Type</th><th>Owner</th><th className="n">SLA</th><th className="n">Open</th></tr></thead>
        <tbody>{Object.entries(TAXONOMY).map(([k, t]) => <tr key={k}><td>{termify(t.label)}</td><td>{termify(t.owner)}</td><td className="n">{v.issues.find(i => i.type === k)?.slaH ?? t.slaH}h</td><td className="n">{open.filter(i => i.type === k).length}</td></tr>)}</tbody></table></div>
    </HowItWorks>
  </Page>;

  function Inbox() {
    const roles = [...new Set(v.db.messages.map(m => m.role))];
    const ms = v.db.messages.filter(m => !sp.role || m.role === sp.role).sort((a, b) => b.at.localeCompare(a.at));
    const noIssue = ms.filter(m => !issueOfMsg.has(m.id)).length;
    return <Section open title="Inbox" count={`${ms.length} emails`} hint={`${ms.length - noIssue} became issues, ${noIssue} needed nothing`}>
      <nav className="seg kt-seg" aria-label="Filter by sender">
        <Link href={q({ view: 'inbox' })} prefetch={false} aria-current={!sp.role ? 'true' : undefined}>All</Link>
        {roles.map(r => <Link key={r} href={q({ view: 'inbox', role: r })} prefetch={false} aria-current={sp.role === r ? 'true' : undefined}>{r === '3pl' ? <Term k="3PL" plain /> : ROLE[r] ?? r}</Link>)}
      </nav>
      {ms.slice(0, INBOX).map(m => { const i = issueOfMsg.get(m.id), it = ISSUE_OF_LABEL[m.label];
        return <Line key={m.id} id={m.id} tone={i ? slaTone(i) : 'muted'} code={termify(ROLE[m.role] ?? m.role)} title={termify(m.subject)}
          k={i ? <span className="num">{i.id}</span> : <span className="muted">no issue</span>} ksub={i ? (i.status === 'open' ? slaText(i) : 'closed') : termify(m.label.replace(/_/g, ' '))}>
          <p className="muted">{m.from_name}, {m.from_org} · {shortDate(m.at)}</p>
          <p className="pc-mailp">{termify(m.body)}</p>
          <p><RefLinks v={v} refs={m.refs} /></p>
          <p className="muted">{i ? <>Became <Link href={`${q({ status: i.status === 'open' ? undefined : 'all' })}#${i.id}`} prefetch={false}>{i.id}</Link>, {termify(TAXONOMY[i.type as IssueType]?.label ?? '')}, owner {termify(i.owner)}.</> : it ? m.label === 'invoice' ? 'Invoice checked: no line to claim back.' : 'Added as a note to the open issue on the same shipment.' : 'Status update: nothing to do.'}</p>
        </Line>; })}
      {ms.length > INBOX ? <p className="muted" style={{ fontSize: 13 }}>Showing {INBOX} of {ms.length}. Filter by sender, or <a className="more" href="/api/export/messages">export all emails</a>.</p> : null}
      <p className="muted" style={{ fontSize: 13 }}>Fictional emails made with the demo data, {fmtDate(v.db.messages.map(m => m.at).sort()[0])} to {fmtDate(v.db.messages.map(m => m.at).sort().at(-1))}.</p>
    </Section>;
  }
}
