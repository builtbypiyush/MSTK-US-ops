"""Print 10 random seed rows across tables with the engine's numbers for them -> reference/SAMPLE.md
Run: python3 reference/sample.py
"""
import json, os, random
from engine_reference import run, load

HERE = os.path.dirname(os.path.abspath(__file__))
db, cfg = load()
out = run(db, cfg, db['meta']['now'])
R = random.Random(20261229)
J = lambda x: json.dumps(x, separators=(', ', ': '))
ms = {}
for m in db['milestones']: ms.setdefault(m['container'], {})[m['step']] = m
def pick(rows, ok=lambda r: True): return R.choice([r for r in rows if ok(r)])

parts = []
def add(table, row, lines):
    parts.append(f'### {len(parts) + 1}. `{table}` row\n\n```json\n{J(row)}\n```\n\n' + '\n'.join(f'- {l}' for l in lines) + '\n')

b = pick(db['bills'], lambda b: b['ata'])
g, s = out['bills'][b['id']]['gate'], out['bills'][b['id']]['isf']
add('bills', b, [f'Gate date {g["gateDate"]} (ETA current {b["eta_current"]} - 5). At the gate: {g["atGate"]["passing"]} of 7, {g["atGate"]["status"]}. Now: {g["now"]["passing"]} of 7.',
                 f'ISF {s["hoursBefore"]} h before load ({b["load_at"]} - {b["isf_filed_at"]}); violation {s["violation"]}, buffer miss {s["bufferMiss"]}.',
                 f'Ocean: booked {b["booked_transit"]} d; sailed {b["atd"]}, arrived {b["ata"]}; carrier ETA moved {b["eta_planned"]} -> {b["eta_current"]}.'])

c = pick(db['containers'], lambda c: ms[c['id']]['gate_out']['actual'])
k = out['containers'][c['id']]['clocks']; bd = out['containers'][c['id']]['board']
add('containers', c, [f'Terminal: {k["terminal"]["info"]["calc"]}', f'Carrier: {k["carrier"]["info"]["calc"]}',
                      f'Detention: {k["detention"]["info"]["calc"] if k["detention"] else "n/a"}', f'D&D total {k["total"]}; burn per day {k["burnPerDay"]}.',
                      f'Board: step {bd["step"]} ({bd.get("seq")}), {bd.get("daysInStep")} d in step, limit {bd.get("limit")}, stuck {bd["stuck"]}.'])

o = pick(db['orders'], lambda o: o['source'] == 'direct' and out['orders'][o['id']]['status'] == 'delivered')
v = out['orders'][o['id']]
add('orders', o, [f'{v["info"]["calc"]}; buffer {v["buffer"]} d; cause leg {v["causeLeg"]} ({v["causeCode"]}, {v["fault"]}).',
                  'Chain (days actual vs plan): ' + ', '.join(f'{x["leg"]} {x["days"]}/{x["plan"]}' for x in v['legs'])])

o2 = pick(db['orders'], lambda o: out['orders'][o['id']]['status'] == 'open')
l = pick(db['truck_legs'], lambda l: l['order'] == o2['id'])
v2 = out['orders'][o2['id']]
add('truck_legs', l, [f'Order {o2["id"]} open: {v2["info"]["calc"]}; band {v2["band"]}, escalation {v2["escalation"]}.',
                      'Chain: ' + ', '.join(f'{x["leg"]} {x["start"]} to {x["end"]}{" (pred)" if x["predicted"] else ""}' for x in v2['legs']),
                      f'Alerts on this leg: {out["legAlerts"].get(l["id"], [])}'])

t = pick(db['tenders'], lambda t: t['response'] == 'rejected')
lg = next(x for x in db['truck_legs'] if x['id'] == t['leg']); ln = next(o for o in db['orders'] if o['id'] == lg['order'])['lane']
tl = out['lanes'][ln]['tenders']
add('tenders', t, [f'Lane {ln} first-tender acceptance: {tl["info"]["calc"]} (28 days; good 90%, bad 80%).',
                   f'Flags naming this carrier on this lane: {[f["title"] for f in out["flags"] if f["who"] == t["carrier"] and f["lane"] == ln] or "none (needs 3 in 7 days)"}'])

i = pick(db['invoices'], lambda i: len(i['lines']) > 2)
a = out['invoices'][i['id']]
add('invoices', i, [f'{a["info"]["calc"]}; accessorial share {a["accessorialShare"]}.', f'Unapproved lines: {a["unapproved"] or "none"}; flagged {a["flagged"]}, review {a["review"]}, dispute {a["dispute"]}.'])

h = pick(db['holds'])
hv = next(x for x in out['holds'] if x['id'] == h['id'])
add('holds', h, [f'Open {hv["open"]}; ' + (f'age {hv["ageHours"]} h, {hv["level"]}; {hv["info"]["calc"]}' if hv['open'] else f'took {hv["actualDays"]} d (expected {hv["expectedDelayDays"]}).')])

d = pick(db['documents'], lambda d: d['type'] in ('tsca_cert', 'dg_decl', 'hts'))
gd = out['bills'][d['bl']]['gate']
row = next(x for x in gd['now']['docs'] if x['type'] == d['type'])
p = next(x for x in db['products'] if x['id'] == next(b for b in db['bills'] if b['id'] == d['bl'])['product'])
add('documents', d, [f'Product master {p["id"]}: UN {p["un"]}, class {p["hazmat_class"]}, PG {p["pg"]}, TSCA {p["tsca_cert"]}, HTS {p["hts"]}.',
                     f'Passes now: {row["ok"]}{" (" + row["why"] + ")" if row["why"] else ""}. BL gate now {gd["now"]["passing"]} of 7.'])

m = pick(db['milestones'], lambda m: m['step'] == 'discharged' and m['actual'])
cb = next(x for x in db['containers'] if x['id'] == m['container']); bb = next(x for x in db['bills'] if x['id'] == cb['bl'])
k2 = out['containers'][m['container']]['clocks']
add('milestones', m, [f'Planned {m["planned"]} (booked transit {bb["booked_transit"]} d), actual {m["actual"][:10]}: {(__import__("datetime").date.fromisoformat(m["actual"][:10]) - __import__("datetime").date.fromisoformat(m["planned"])).days} d late.',
                      f'Starts both clocks: terminal LFD {k2["terminal"]["lfd"]}, carrier LFD {k2["carrier"]["lfd"]}; D&D {k2["total"]}.'])

msg = pick(db['messages'], lambda x: 'order' in x['refs'])
vm = out['orders'][msg['refs']['order']]
add('messages', msg, [f'Referenced order {msg["refs"]["order"]}: status {vm["status"]}, {vm["info"]["calc"]}.'])

head = f"""# Ten seed rows with the engine's numbers

Picked at random (seed 20261229) from ten tables of `web/data/seed/db.seed.json`, with what `reference/engine_reference.py` computes for each at now = {db['meta']['now']}.
Regenerate: `python3 reference/sample.py`. All data is fictional.

"""
open(os.path.join(HERE, 'SAMPLE.md'), 'w').write(head + '\n'.join(parts))
print(head + '\n'.join(parts))
