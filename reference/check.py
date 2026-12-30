"""Blueprint section 10, checks 2 to 9 (plus 11, the map rollups), against the reference engine at now = seed_as_of T12:00.
Run: python3 reference/check.py   (exit code 1 if any check fails)
Check 1 (TS engine matches acceptance.json) and check 10 (no keys, Outbox not_configured, demo label) belong to the web app.
"""
import copy, json, sys
from engine_reference import run, load

db, cfg = load()
now = db['meta']['now']
S = db['meta']['stories']
out = run(db, cfg, now)
T = out['today']; Q = T['queue']
results = []
def check(n, name, ok, detail):
    results.append(ok)
    print(f'{"PASS" if ok else "FAIL"}  check {n}: {name}\n      {detail}')

# 2. Story 1 sits in tier 1 with both LFDs, $1,200/day and the amber gate date.
r = next((r for r in Q if r['subject'] == 'bl:' + S['s1']['bl']), None)
ok = (r is not None and r['tier'] == 1 and r['kind'] == 'hold' and r['subject'] in T['top'] and r['clocks']['terminalLfd'] == '2027-01-01'
      and r['clocks']['carrierLfd'] == '2026-12-29' and r['clocks']['burnPerDay'] == 1200.0 and r['clocks']['gate']['status'] == 'amber'
      and r['clocks']['gate']['date'] == '2026-12-20' and r['clocks']['carrierFreeDay'] == 3 and r['clocks']['carrierFreeDays'] == 4)
check(2, 'Story 1 in tier 1 with both LFDs, $1,200/day, amber gate date', ok,
      f'tier {r and r["tier"]}, kind {r and r["kind"]}, clocks {r and r["clocks"]}')

# 3. No tier 2 to 4 row ranks above any tier 1 row, whatever its $.
last_t1 = max(i for i, r in enumerate(Q) if r['tier'] == 1)
first_other = min(i for i, r in enumerate(Q) if r['tier'] > 1)
top_tiers = [next(r for r in Q if r['subject'] == s)['tier'] for s in T['top']]
n1 = sum(1 for t in top_tiers if t == 1)
richer = [r for r in Q if r['tier'] > 1 and r['stake'] > min(x['stake'] for x in Q if x['tier'] == 1)]
ok = last_t1 < first_other and all(t == 1 for t in top_tiers[:n1]) and all(t > 1 for t in top_tiers[n1:]) and \
     n1 == sum(1 for r in Q if r['tier'] == 1) and all(a <= b for a, b in zip([r['tier'] for r in Q], [r['tier'] for r in Q][1:]))
check(3, 'No tier 2 to 4 row above any tier 1 row', ok,
      f'tier 1 rows at queue ranks 1 to {last_t1 + 1}, first other at {first_other + 1}; {len(richer)} lower-tier rows carry more $ than the smallest tier 1 row and still sit below it')

# 4. Story 2 raises one systemic flag naming Lonestar Tank Lines and the lane, 5 of 11, and flips exactly two orders red.
fl = [f for f in out['flags'] if f['who'] == 'V14' and f['lane'] == 'L04']
f = fl[0] if fl else None
s2_red = [o for o in S['s2']['orders'] if out['orders'][o]['status'] == 'open' and out['orders'][o]['slack'] < 0]
ok = (len(fl) == 1 and len([f for f in out['flags'] if f['who'] == 'V14']) == 1 and f['events'] == 5 and f['of'] == 11
      and 'Lonestar Tank Lines' in f['title'] and 'Houston to Midland' in f['title'] and len(f['redOrders']) == 2
      and sorted(f['redOrders']) == sorted(s2_red) and set(f['redOrders']) <= set(S['s2']['rejected'])
      and ('flag:' + f['key']) in T['top'])
fr = f and next((r for r in Q if r['subject'] == 'flag:' + f['key']), None)
# a pattern sits in the tier of its highest member row (the red orders: tier 2) and folds those order rows into itself
ok = ok and fr['tier'] == 2 and sorted(fr['members']) == sorted('order:' + o for o in f['redOrders']) and \
     not any(r['subject'] in fr['members'] for r in Q)
check(4, 'Story 2: one Lonestar flag on Houston to Midland, 5 of 11, exactly two orders red, folded into the flag in tier 2', ok,
      f'{f and f["title"]}; red orders {f and f["redOrders"]}; story orders red {s2_red}; flag tier {fr and fr["tier"]}, members {fr and fr["members"]}')

# 5. Story 3 shows slack -9d with ocean as the cause leg, and the Jebel Ali lane red in Readiness.
o3 = out['orders'][S['s3']['order']]
hz = next(w for w in out['readiness']['windows'] if w['id'] == 'hormuz')
l7 = next(l for l in hz['lanes'] if l['lane'] == 'L07')
ok = o3['slack'] == -9 and o3['causeLeg'] == 'ocean' and l7['status'] == 'red' and o3['escalation'] == 'L3'
check(5, 'Story 3: slack -9d, cause leg ocean, Jebel Ali lane red in Readiness', ok,
      f'slack {o3["slack"]}, cause {o3["causeLeg"]} ({o3["causeCode"]}), predicted {o3["predicted"]} vs promise {o3["promise"]}; Readiness L07 {l7["status"]}')

# 6. RCA bars add up exactly from 100% to the 28-day OTD.
R = out['rca']
lane_n = sum(v['health']['deliveries'] for v in out['lanes'].values()); lane_ot = sum(v['health']['onTime'] for v in out['lanes'].values())
ok = (sum(R['barsBp']) + R['otdBp'] == 10000 and sum(b['late'] for b in R['bars']) + R['onTime'] == R['delivered']
      and R['delivered'] == lane_n and R['onTime'] == lane_ot and T['tiles']['otd28'] == R['otd']
      and round(1 - sum(b['share'] for b in R['bars']), 4) == R['otd'])
check(6, 'RCA bars add up exactly from 100% to the 28-day OTD', ok,
      f'10000 bp - {" - ".join(str(b) for b in R["barsBp"] if b)} = {R["otdBp"]} bp; {R["onTime"]} of {R["delivered"]} on time = {R["otd"]}; '
      f'lanes sum to {lane_ot} of {lane_n}')

# 7. Story 5 lands in the dispute queue at +18%.
a5 = out['invoices'][S['s5']['invoice']]
ok = S['s5']['invoice'] in out['dispute'] and a5['variance'] == 0.18 and a5['dispute']
check(7, 'Story 5 in the dispute queue at +18%', ok, f'{S["s5"]["invoice"]} variance {a5["variance"]}, unapproved {[b["code"] for b in a5["unapproved"]]}')

# 8. Changing carrier free days from 4 to 7 changes M2 output and every (i) text.
cfg7 = copy.deepcopy(cfg); cfg7['carrierDem']['dry']['freeDays'] = 7
out7 = run(db, cfg7, now)
dry = [k for k, v in out['containers'].items() if v['clocks']['carrier'] and v['clocks']['carrier']['free'] == 4]
same_info = [k for k in dry if out['containers'][k]['clocks']['carrier']['info']['calc'] == out7['containers'][k]['clocks']['carrier']['info']['calc']]
changed_lfd = [k for k in dry if out['containers'][k]['clocks']['carrier']['lfd'] != out7['containers'][k]['clocks']['carrier']['lfd']]
changed_usd = [k for k in dry if out['containers'][k]['clocks']['total'] != out7['containers'][k]['clocks']['total']]
r7 = next((r for r in out7['today']['queue'] if r['subject'] == 'bl:' + S['s1']['bl']), None)
ok = dry and not same_info and len(changed_lfd) == len(dry) and changed_usd and r7['clocks']['carrierLfd'] == '2027-01-01' and \
     all(out7['containers'][k]['clocks']['carrier']['free'] == 7 for k in dry)
check(8, 'Carrier free days 4 to 7 changes M2 output and every (i) text', ok,
      f'{len(dry)} dry containers: {len(changed_lfd)} LFDs moved, {len(changed_usd)} D&D totals changed, {len(same_info)} (i) texts unchanged; '
      f'story 1 carrier LFD {r["clocks"]["carrierLfd"]} -> {r7["clocks"]["carrierLfd"]}')

# 9. A lane under 8 deliveries shows "Not enough data", not 0.
small = {k: v['health'] for k, v in out['lanes'].items() if v['health']['deliveries'] < cfg['minDeliveries']}
big = {k: v['health'] for k, v in out['lanes'].items() if v['health']['deliveries'] >= cfg['minDeliveries']}
ok = bool(small) and all(h['score'] is None and h['band'] is None and h['label'] == 'Not enough data' for h in small.values()) and \
     bool(big) and all(isinstance(h['score'], float) and h['label'] is None for h in big.values()) and \
     out['lanes']['L18']['health']['parts']['otd']['value'] is None
check(9, 'Lanes under 8 deliveries show Not enough data, not 0', ok,
      f'{len(small)} lanes under 8 ({", ".join(f"{k}:{h["deliveries"]}" for k, h in sorted(small.items()))}); scored: '
      f'{", ".join(f"{k} {h["score"]} {h["band"]}" for k, h in sorted(big.items()))}')

# 11. Map rollups reconcile with the lanes: members partition the 18 lanes, deliveries and on-time add up, the same
#     under-8 rule applies, containers on the water add up, and every endpoint carries coordinates.
L = out['lanes']; lane_ids = sorted(L)
water_all = sorted(k for k, v in out['containers'].items() if v['board'].get('step') == 'sailed')
probs = []
for name in ('oceanLanes', 'inlandLegs'):
    R = out[name]
    members = [l for v in R.values() for l in v['lanes']]
    if sorted(members) != lane_ids: probs.append(f'{name}: members do not partition the lanes')
    for k, v in R.items():
        h = v['health']
        if h['deliveries'] != sum(L[l]['health']['deliveries'] for l in v['lanes']): probs.append(f'{name} {k}: deliveries')
        if h['onTime'] != sum(L[l]['health']['onTime'] for l in v['lanes']): probs.append(f'{name} {k}: on time')
        if (h['score'] is None) != (h['deliveries'] < cfg['minDeliveries']) or (h['score'] is None and h['label'] != 'Not enough data'): probs.append(f'{name} {k}: under-8 rule')
        if len(v['lanes']) == 1 and (h['score'], h['parts']) != (L[v['lanes'][0]]['health']['score'], L[v['lanes'][0]]['health']['parts']): probs.append(f'{name} {k}: single-lane rollup differs from its lane')
        if any(p[c] is None for p in [v['from'], v['to']] + v['via'] for c in ('lat', 'lng', 'short')): probs.append(f'{name} {k}: endpoint without coordinates')
    if sorted(c for v in R.values() for c in v['containersOnWater']) != water_all: probs.append(f'{name}: containers on the water do not add up')
    if sum(v['usdAtRisk'] for v in R.values()) > T['tiles']['usdAtRisk'] + 0.005: probs.append(f'{name}: $ at risk above the Today tile')
ok = not probs
scored = {n: sum(1 for v in out[n].values() if v['health']['score'] is not None) for n in ('oceanLanes', 'inlandLegs')}
check(11, 'Map rollups reconcile with lanes (deliveries sum, members partition)', ok,
      '; '.join(probs) if probs else f'{len(out["oceanLanes"])} ocean lanes ({scored["oceanLanes"]} scored), {len(out["inlandLegs"])} inland legs '
      f'({scored["inlandLegs"]} scored); {len(water_all)} containers on the water; {len(lane_ids)} lanes each in exactly one of each')

# 12. $ at risk counts each order value once: the tile = distinct order values in tiers 1 and 2 + exposures there; lane rollups
#     add up from the same parts, so no lane shows a pattern's orders twice; held containers never get a dray instruction.
t12 = [r for r in Q if r['tier'] <= 2]
orders12 = set()
for r in t12:
    if r['stakeKind'] == 'at_risk':
        orders12 |= {r['order']} if r.get('order') else set(next(f for f in out['flags'] if 'flag:' + f['key'] == r['subject'])['redOrders'])
other = sum(r['stake'] for r in t12 if r['stakeKind'] != 'at_risk')
want = round(sum(next(o for o in db['orders'] if o['id'] == i)['value_usd'] for i in orders12) + other, 2)
lane_risk = {k: v['usdAtRisk'] for k, v in out['oceanLanes'].items() if v['usdAtRisk']}
held = {c for h in out['holds'] if h['open'] for c in h['containers']}
dray_on_held = [r['subject'] for r in Q if r['kind'] in ('lfd_soon', 'past_lfd') and set(c['id'] for c in db['containers'] if 'bl:' + c['bl'] == r['subject']) <= held]
ok = T['tiles']['usdAtRisk'] == want and len(T['atRisk']) == len({p['key'] for p in T['atRisk']}) and not dray_on_held and \
     all(v['usdAtRisk'] <= T['tiles']['usdAtRisk'] for v in out['inlandLegs'].values())
check(12, '$ at risk counts each order once (tile, lanes); held containers get no dray row', ok,
      f'tile {T["tiles"]["usdAtRisk"]} = {len(orders12)} distinct orders + {other} exposure = {want}; ocean lanes {lane_risk}; dray rows on held containers {dray_on_held}')

# 13. Ops review 2: free-time wording, escalation by SLA multiple, kept slots visible, closed means the empty is back, map red.
E = cfg['today']['escalateAt']
def lvl(r):
    a = r['ageHours']
    return None if a is None else next((l for l in ('L3', 'L2', 'L1') if a > E[l] * r['slaHours']), None)
soon = [r for r in Q if r['kind'] == 'lfd_soon']
late_appt = [r for r in soon if r['title'].startswith('Dray booked')]
no_dray_false = [r['subject'] for r in soon if 'no dray booked' in r['title']]
esc_ok = all(r['escalation'] == lvl(r) for r in Q if r['tier'] >= 3)
kept = [r['subject'] for r in Q if r.get('keptSlot')]
appt = [r for r in Q if r['kind'] == 'appt']
closed_running = [cid for cid, c in out['containers'].items() if c['board']['step'] == 'empty_returned' and c['clocks']['detention'] and c['clocks']['detention']['open']]
isf_txt = [d['why'] for b in out['bills'].values() for d in b['gate']['now']['docs'] if d['type'] == 'isf' and d['why'] and 'before load' in d['why']]
isf_wrong = [t for t in isf_txt if ('buffer' in t) == any(v['isf']['violation'] and t.startswith(f"ISF filed {v['isf']['hoursBefore']:.1f}") for v in out['bills'].values())]
chi = out['inlandLegs']['USHOU-CHI']
ok = (bool(late_appt) and not no_dray_false and esc_ok and set(kept) <= set(T['top']) and len(kept) == min(3, sum(1 for r in Q if r['tier'] == 4 and r['pastSla']))
      and all(r['tier'] == 3 for r in appt if r['title'].startswith('Appointment not confirmed,')) and not closed_running
      and out['containers'][S['s4']['container']]['board']['step'] == 'empty_returned'
      and out['containers']['NSOU6383243']['board']['step'] != 'empty_returned' and not isf_wrong
      and chi['critical'] > 0 and out['inlandLegs']['USSAV-ATL']['to']['short'] == 'DLT')
check(13, 'Ops review 2: dray after LFD named, tier 3/4 escalation by SLA multiple, kept slots in the top list, closed = empty back, map red rule', ok,
      f'{late_appt[0]["title"] if late_appt else "no late-appointment row"}; kept {kept} in top {len(T["top"])}; appt rows {[(r["tier"], r["title"][:40]) for r in appt]}; '
      f'closed with detention running {closed_running}; ISF texts {isf_txt}; HOU to CHI critical {chi["critical"]}; Dalton chip {out["inlandLegs"]["USSAV-ATL"]["to"]["short"]}')

print(f'\n{sum(results)} of {len(results)} checks pass')
sys.exit(0 if all(results) else 1)
