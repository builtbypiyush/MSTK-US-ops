import { getDb } from '@/lib/store';
import { digest } from '@/lib/outbox';
import { getEngine } from '@/lib/selectors';
import { Card, PageHeader, Chip } from '@/components/ui';
import { Item } from '@/components/Atlas';
import { PostButton } from '@/components/Actions';
import { shortDate } from '@/components/Closers';

export const dynamic = 'force-dynamic';

const KIND = (o: { ref?: string; subject: string }) => (!o.ref ? 'Handover digest' : o.ref.startsWith('IS') ? 'Issue update' : o.ref.includes(':') ? (o.subject.startsWith('New pattern') ? 'Pattern alert' : 'Pattern brief') : 'Message');

export default async function Outbox() {
  const db = await getDb(); const v = getEngine(db), d = digest(db);
  const rows = [...(v.db.outbox || [])].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  const n = (s: string) => rows.filter(r => r.status === s).length;
  const nc = n('not_configured'), sent = n('sent'), failed = n('failed');
  const title = !rows.length ? 'Nothing has gone out yet.'
    : sent === rows.length ? `${rows.length} ${rows.length === 1 ? 'message' : 'messages'} sent, all delivered.`
    : nc === rows.length ? `${rows.length} ${rows.length === 1 ? 'message' : 'messages'} written, all held here because no channel key is set.`
    : `${rows.length} ${rows.length === 1 ? 'message' : 'messages'} written; ${sent} delivered, ${nc} held here${failed ? `, ${failed} failed` : ''}.`;
  const act = (v.db.activity || []).slice(0, 60);
  return <>
    <PageHeader eyebrow="Outbox" title={title}
      sub="Pattern alerts, flag briefs, issue updates to owner teams and the US-shift handover digest, word for word, newest first." />
    <p className="muted" style={{ margin: '-8px 0 18px', fontSize: 13.5 }}>With no Slack, Telegram or email keys set, sends are recorded here instead, marked not configured.</p>
    <div className="row" style={{ marginBottom: 18 }}>
      <PostButton url="/api/digest" primary>Write the handover digest</PostButton>
      <a className="btn" href="/api/export/outbox">Export CSV</a>
    </div>
    <Card title="Messages" sub={`${rows.length}`}>
      {rows.length ? rows.map((o, i) => <Item key={o.id} id={o.id} open={i < 3} dot={o.status === 'sent' ? 'good' : o.status === 'failed' ? 'bad' : 'none'} code={o.id}
        title={o.subject} sub={<>{KIND(o)} · {o.channel} to {o.to} · {shortDate(o.at)}</>}
        k={<Chip tone={o.status === 'sent' ? 'good' : o.status === 'failed' ? 'bad' : 'none'}>{o.status === 'not_configured' ? 'not configured' : o.status}</Chip>}>
        <pre className="msg">{o.body}</pre>
        {o.error ? <p className="read tx-bad" style={{ fontSize: 13 }}>{o.error}</p> : null}
      </Item>) : <p className="muted">Send a brief from a pattern, resolve an issue, or write the handover digest above.</p>}
    </Card>
    <details className="pc-grp" open={!rows.length}>
      <summary><b>Handover digest, as it stands now</b><span className="muted">not sent; this is what the button above would post to #us-ops</span></summary>
      <div className="pc-grpb"><div className="muted" style={{ fontSize: 13 }}>{d.subject}</div><pre className="msg">{d.body}</pre></div>
    </details>
    <details className="pc-grp">
      <summary><b>Activity log</b><span className="muted">{(v.db.activity || []).length} {(v.db.activity || []).length === 1 ? 'entry' : 'entries'}: sends, issue changes, threshold changes, resets</span></summary>
      <div className="pc-grpb">{act.length ? <div className="tw"><table><tbody>{act.map((a, i) => <tr key={i}><td className="num muted" style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{shortDate(a.at)}</td><td className="desk">{a.kind}</td><td>{a.text}</td></tr>)}</tbody></table></div>
        : <p className="muted">Nothing logged yet.</p>}</div>
    </details>
  </>;
}
