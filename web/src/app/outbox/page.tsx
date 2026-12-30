import { getDb } from '@/lib/store';
import { digest } from '@/lib/outbox';
import { getEngine, fmtDate } from '@/lib/selectors';
import { Chip } from '@/components/ui';
import { Page, Section, HowItWorks, Line } from '@/components/Kit';
import { PostButton } from '@/components/Actions';
import { shortDate } from '@/components/Closers';

export const dynamic = 'force-dynamic';

const KIND = (o: { ref?: string; subject: string }) => (!o.ref ? 'Handover digest' : o.ref.startsWith('IS') ? 'Issue update' : o.ref.includes(':') ? (o.subject.startsWith('New pattern') ? 'Pattern alert' : 'Pattern brief') : 'Message');
const STATUS = (s: string) => (s === 'not_configured' ? 'held' : s);

export default async function Outbox() {
  const db = await getDb(); const v = getEngine(db), d = digest(db);
  const rows = [...(v.db.outbox || [])].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  const n = (s: string) => rows.filter(r => r.status === s).length;
  const nc = n('not_configured'), sent = n('sent'), failed = n('failed');
  const msgs = (k: number) => `${k} ${k === 1 ? 'message' : 'messages'}`;
  const title = !rows.length ? 'Nothing sent yet. The shift handover is ready.'
    : sent === rows.length ? `${msgs(rows.length)} sent, all delivered.`
    : nc === rows.length ? `${msgs(rows.length)} written, all held: no channel key set.`
    : `${msgs(rows.length)} written: ${sent} delivered, ${nc} held${failed ? `, ${failed} failed` : ''}.`;
  const act = (v.db.activity || []).slice(0, 60), nAct = (v.db.activity || []).length;
  const digestSec = (open: boolean) => <Section open={open} title="Handover digest, as it stands" icon="today" hint="not sent; the button posts this to #us-ops">
    <pre className="msg">{d.body}</pre>
  </Section>;

  return <Page className="rw2b" icon="outbox" eyebrow="Outbox" meta={`data to ${fmtDate(v.asOf)}`} title={title}
    sub="Alerts, briefs, issue updates and the shift handover, word for word."
    right={<><PostButton url="/api/digest" primary>Write the handover</PostButton><a className="btn" href="/api/export/outbox">Export CSV</a></>}
    nums={rows.length ? [
      { label: 'Written', value: rows.length },
      { label: 'Delivered', value: sent, tone: sent ? 'good' : undefined },
      { label: 'Held here', value: nc, sub: 'no channel key set' },
      { label: 'Failed', value: failed, tone: failed ? 'bad' : undefined },
    ] : [
      { label: 'Written', value: 0, sub: 'nothing sent yet' },
      { label: 'Activity log', value: nAct, sub: nAct === 1 ? 'entry' : 'entries' },
    ]}>
    {rows.length ? <Section open title="Messages" icon="outbox" count={rows.length} hint="newest first">
      {rows.map((o, i) => <Line key={o.id} id={o.id} open={i === 0} tone={o.status === 'sent' ? 'good' : o.status === 'failed' ? 'bad' : 'muted'} code={o.id}
        title={o.subject} k={<Chip tone={o.status === 'sent' ? 'good' : o.status === 'failed' ? 'bad' : 'none'}>{STATUS(o.status)}</Chip>} ksub={KIND(o)}>
        <p className="muted">{o.channel} to {o.to} · {shortDate(o.at)}</p>
        <pre className="msg">{o.body}</pre>
        {o.error ? <p className="tx-bad">{o.error}</p> : null}
      </Line>)}
    </Section> : null}
    {digestSec(!rows.length)}
    {!rows.length ? <p className="muted kt-empty">Send a brief from a pattern, resolve an issue, or write the handover above, and it lands here.</p> : null}
    <Section title="Activity log" count={nAct} hint="sends, issue changes, threshold changes, resets">
      {act.length ? <div className="tw"><table className="pb-t"><tbody>{act.map((a, i) => <tr key={i}><td className="num muted" style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{shortDate(a.at)}</td><td className="pb-hm">{a.kind}</td><td>{a.text}</td></tr>)}</tbody></table></div>
        : <p className="muted">Nothing logged yet.</p>}
    </Section>
    <HowItWorks>
      <p><b>Held.</b> With no Slack, Telegram or email key set, every send is kept here instead, marked held. The text is exactly what would have gone.</p>
      <p><b>What lands here.</b> Pattern alerts and briefs, issue updates to the owner team, and the US-shift handover digest.</p>
    </HowItWorks>
  </Page>;
}
