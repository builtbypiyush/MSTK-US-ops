"""Python reference for every formula in SPEC.md. The TypeScript engine must match this output
(reference/acceptance.json) at now = seed_as_of T12:00. Change a formula here first, then in TS.

Pure: run(db, cfg, now) reads nothing else. Missing data gives None (null), never 0.
Rounding: Python round() (banker's rounding on the exact binary value); TS uses pyRound. Dollars 2 dp,
ratios 4 dp, hours 2 dp, slack and day counts are whole days.
Run: python3 reference/engine_reference.py  -> reference/acceptance.json
"""
import json, math, os, datetime as dt

HERE = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------- helpers
def ncont(n): return f'{n} container' + ('' if n == 1 else 's')
def r2(x): return None if x is None else round(x, 2)
def r4(x): return None if x is None else round(x, 4)
def dtp(s): return None if s is None else dt.datetime.fromisoformat(s)
def od(s): return None if s is None else dt.date.fromisoformat(s[:10]).toordinal()
def ds(o): return None if o is None else dt.date.fromordinal(int(o)).isoformat()
def hrs(a, b): return (dtp(a) - dtp(b)).total_seconds() / 3600 if isinstance(a, str) else (a - b).total_seconds() / 3600
def money(x): return '$' + format(round(x, 2), ',.2f')      # TS: pyRound(x, 2) then en-US grouping with 2 decimals
def pct(x): return 'n/a' if x is None else format(round(x * 100, 1), '.1f') + '%'   # TS: pyRound(x * 100, 1).toFixed(1)
def f1(x): return format(round(x, 1), '.1f')
def usd0(x): return '$' + format(round(x), ',')     # TS: pyRound(x) with en-US grouping
def num(x):
    """A number from the data in text: whole values without '.0' (JSON cannot tell 2 from 2.0 once it reaches JS). TS: String(x)."""
    if x is None: return 'None'
    return str(int(x)) if float(x).is_integer() else repr(float(x))
def sum(xs, start=0):
    """Plain left-to-right addition. Python 3.12+ builtin sum() compensates float rounding (Neumaier) and JS reduce
    does not, so the reference folds by hand and the TS port can match it to the last bit."""
    t = start
    for v in xs: t = t + v
    return t
def comp(v, good, bad):
    if v is None: return None
    return max(0.0, min(1.0, (v - bad) / (good - bad)))
def fdt(s):
    d = dtp(s); return f'{d.day} {d.strftime("%b")} {d.strftime("%H:%M")}'
def fdate(o):
    d = dt.date.fromordinal(int(o)); return f'{d.day} {d.strftime("%b")}'
STEPS = ['booked', 'cargo_ready', 'gate_in', 'sailed', 'discharged', 'released', 'gate_out', 'at_3pl', 'devanned', 'delivered', 'pod', 'empty_returned']
LEGS = ['origin', 'export', 'ocean', 'customs', 'dray', 'devan', 'pickup', 'linehaul', 'dock']
DOCS = ['isf', 'ci_pl', 'coa', 'sds', 'dg_decl', 'tsca_cert', 'hts']
DOC_NAME = {'isf': 'ISF', 'ci_pl': 'Invoice and packing list', 'coa': 'CoA', 'sds': 'SDS', 'dg_decl': 'DG declaration',
            'tsca_cert': 'TSCA certification', 'hts': 'HTS code'}
HOLD_CAUSE = {'xray': 'exam', 'intensive': 'exam', 'tsca': 'tsca', 'docs': 'docs'}


class Ctx:
    def __init__(self, db, cfg, now):
        self.db, self.C, self.now_s = db, cfg, now
        self.now = dtp(now); self.today = od(now)
        W = cfg['windowDays']; self.w0 = self.today - W + 1
        ix = lambda name: {x['id']: x for x in db[name]}
        self.site, self.cust, self.lane, self.vend, self.prod = ix('sites'), ix('customers'), ix('lanes'), ix('vendors'), ix('products')
        self.order, self.bl, self.cont, self.leg, self.inv = ix('orders'), ix('bills'), ix('containers'), ix('truck_legs'), ix('invoices')
        self.tender = ix('tenders'); self.node = {n['id']: n['name'] for n in db['nodes']}
        self.ms = {}
        for m in db['milestones']: self.ms.setdefault(m['container'], {})[m['step']] = m
        self.legs_by_order, self.legs_by_cont = {}, {}
        for l in db['truck_legs']:
            self.legs_by_order.setdefault(l['order'], []).append(l)
            if l['container']: self.legs_by_cont.setdefault(l['container'], []).append(l)
        self.tenders = {}
        for t in db['tenders']: self.tenders.setdefault(t['leg'], []).append(t)
        for v in self.tenders.values(): v.sort(key=lambda t: (t['seq'], t['sent_at']))
        self.conts_by_bl, self.docs_by_bl, self.holds_by_bl = {}, {}, {}
        for c in db['containers']: self.conts_by_bl.setdefault(c['bl'], []).append(c)
        for d in db['documents']: self.docs_by_bl.setdefault(d['bl'], []).append(d)
        for h in db['holds']:
            if h['opened_at'] is not None and h['opened_at'] <= now: self.holds_by_bl.setdefault(h['bl'], []).append(h)
        self.holds = [h for v in self.holds_by_bl.values() for h in v]
        self.holds.sort(key=lambda h: h['id'])
        self.inv_by_ref = {}
        for x in db['invoices']: self.inv_by_ref.setdefault(x['ref'], []).append(x)
        self.orders_by_lane = {}
        for o in db['orders']: self.orders_by_lane.setdefault(o['lane'], []).append(o)
        self.lateness = cfg['ocean']['atSeaLateShare'] * cfg['ocean']['lateMeanDays']
        self._memo = {}

    def in_win(self, o): return o is not None and self.w0 <= o <= self.today
    def act(self, cid, step):
        m = self.ms.get(cid, {}).get(step); return m['actual'] if m else None
    def std(self, lane): return self.C['laneStd'][lane]
    def holds_for(self, c):
        return [h for h in self.holds_by_bl.get(c['bl'], []) if c['id'] in h['containers']]
    def open_hold(self, c):
        hs = [h for h in self.holds_for(c) if h['released_at'] is None and h['opened_at'] is not None]
        return sorted(hs, key=lambda h: h['opened_at'])[0] if hs else None
    def memo(self, key, fn):
        if key not in self._memo: self._memo[key] = fn()
        return self._memo[key]


# ---------------------------------------------------------------- M2 free-time clocks
def tariff(x, carrier, kind, ctype):
    grp = 'tank' if ctype == 'ISO' else 'dry'
    base = x.C['carrierDem' if kind == 'dem' else 'detention'][grp]
    free = x.C.get('carrierOverrides', {}).get(carrier, {}).get(kind, {}).get(grp, base['freeDays'])
    return dict(free=free, bands=base['bands'], rates=base['rates'])

def tier_charge(n, bands, rates):
    """Charged days are priced in tiers counted from the end of free time: bands[0] days at rates[0], bands[1] at rates[1], rest at rates[2]."""
    parts, left = [], n
    for i, r in enumerate(rates):
        k = left if i == len(rates) - 1 else min(left, bands[i])
        if k > 0: parts.append((k, r))
        left -= k
    return sum(k * r for k, r in parts), parts

def rate_on_charged_day(j, bands, rates):
    """$ for the j-th charged day (1-based)."""
    if j <= 0: return 0.0
    if j <= bands[0]: return rates[0]
    if j <= bands[0] + bands[1]: return rates[1]
    return rates[2]

def terminal_charge(x, n):
    T = x.C['terminal']
    dwell = max(0, n - (T['dwellFeeFromDay'] - 1))
    return n * T['ratePerDay'] + dwell * T['dwellFeePerDay'], dwell

def parts_text(parts): return ' + '.join(f'{k} x {money(r)}' for k, r in parts) if parts else '0 days'

def clocks(x, c, end_override=None):
    """end_override: projected gate-out ordinal for D&D projection (holds)."""
    bl = x.bl[c['bl']]
    dis = od(x.act(c['id'], 'discharged'))
    if dis is None:
        return dict(container=c['id'], atPort=False, terminal=None, carrier=None, detention=None, total=None, burnPerDay=None,
                    info=dict(f='Clocks start at discharge', inputs={}, calc='Not discharged yet'))
    go = od(x.act(c['id'], 'gate_out')); er = od(x.act(c['id'], 'empty_returned'))
    out_end = go if go is not None else (end_override if end_override is not None else x.today)
    T = x.C['terminal']
    exam = any(h['type'] in ('xray', 'intensive') for h in x.holds_for(c))
    tfree = T['examFreeDays'] if exam else T['freeDays']
    tlfd = dis + tfree; tdays = out_end - dis; tch = max(0, tdays - tfree)
    tamt, dwell = terminal_charge(x, tch)
    term = dict(free=tfree, lfd=ds(tlfd), days=tdays, charged=tch, amount=r2(tamt), open=go is None, exam=exam,
                info=dict(f='Terminal LFD = discharge + free days; then $/day, plus dwell fee from charged day ' + str(T['dwellFeeFromDay']),
                          inputs=dict(discharge=ds(dis), freeDays=tfree, end=ds(out_end), rate=T['ratePerDay'], dwellFee=T['dwellFeePerDay']),
                          calc=f'LFD {ds(dis)} + {tfree} = {ds(tlfd)}; {tdays} days at port - {tfree} free = {tch} charged; '
                               f'{tch} x {money(T["ratePerDay"])} + {dwell} x {money(T["dwellFeePerDay"])} = {money(r2(tamt))}'))
    tf = tariff(x, bl['carrier'], 'dem', c['type'])
    clfd = dis + tf['free']; cdays = out_end - dis; cch = max(0, cdays - tf['free'])
    camt, cparts = tier_charge(cch, tf['bands'], tf['rates'])
    carr = dict(free=tf['free'], lfd=ds(clfd), days=cdays, charged=cch, amount=r2(camt), open=go is None,
                daysToLfd=(clfd - x.today) if go is None else None, freeDay=(x.today - dis) if go is None else None,
                info=dict(f='Carrier LFD = discharge + carrier free days; charged days priced in tiers ' + ' / '.join(money(r) for r in tf['rates']),
                          inputs=dict(discharge=ds(dis), freeDays=tf['free'], end=ds(out_end), bands=tf['bands'], rates=tf['rates']),
                          calc=f'LFD {ds(dis)} + {tf["free"]} = {ds(clfd)}; {cdays} days - {tf["free"]} free = {cch} charged; '
                               f'{parts_text(cparts)} = {money(r2(camt))}'))
    det = None
    if go is not None:
        df = tariff(x, bl['carrier'], 'det', c['type'])
        dend = er if er is not None else x.today
        dlfd = go + df['free']; ddays = dend - go; dch = max(0, ddays - df['free'])
        damt, dparts = tier_charge(dch, df['bands'], df['rates'])
        det = dict(free=df['free'], lfd=ds(dlfd), days=ddays, charged=dch, amount=r2(damt), open=er is None,
                   daysToLfd=(dlfd - x.today) if er is None else None,
                   info=dict(f='Detention LFD = gate-out + free days; charged days priced in tiers ' + ' / '.join(money(r) for r in df['rates']),
                             inputs=dict(gateOut=ds(go), freeDays=df['free'], end=ds(dend), bands=df['bands'], rates=df['rates']),
                             calc=f'LFD {ds(go)} + {df["free"]} = {ds(dlfd)}; {ddays} days out - {df["free"]} free = {dch} charged; '
                                  f'{parts_text(dparts)} = {money(r2(damt))}'))
    # burn: $ for the next charged day. Not out: day after max(today, carrier LFD). Out, not back: day after max(today, detention LFD).
    burn = None; burn_info = ''
    if go is None:
        nd = max(x.today, clfd) + 1
        cr = rate_on_charged_day(nd - dis - tf['free'], tf['bands'], tf['rates'])
        tj = nd - dis - tfree
        trt = (T['ratePerDay'] + (T['dwellFeePerDay'] if tj >= T['dwellFeeFromDay'] else 0)) if tj > 0 else 0.0
        burn = cr + trt; burn_info = f'{ds(nd)}: carrier {money(cr)} + terminal {money(trt)} = {money(burn)}'
    elif er is None:
        nd = max(x.today, dlfd) + 1
        burn = rate_on_charged_day(nd - go - df['free'], df['bands'], df['rates']); burn_info = f'{ds(nd)}: detention {money(burn)}'
    total = tamt + camt + (det['amount'] if det else 0)
    return dict(container=c['id'], atPort=go is None, terminal=term, carrier=carr, detention=det, total=r2(total),
                burnPerDay=r2(burn), burnInfo=burn_info,
                info=dict(f='D&D = terminal + carrier demurrage + detention', inputs={},
                          calc=f'{money(r2(tamt))} + {money(r2(camt))} + {money(det["amount"] if det else 0)} = {money(r2(total))}'))


# ---------------------------------------------------------------- M3 document gate and ISF
def doc_pass(x, bl, d, t):
    """Does document d pass at datetime string t? Returns (ok, reason)."""
    if d['type'] == 'isf':
        f = bl['isf_filed_at']
        if f is None or f > t: return False, 'ISF not filed'
        h = hrs(bl['load_at'], f); LC = x.C['lifecycle']
        if h < LC['isfRuleHours']:
            return False, f"ISF filed {f1(h)} h before load: broke CBP's {LC['isfRuleHours']}-hour rule ({usd0(x.C['isfPenalty'])} exposure)"
        if h < LC['isfBufferHours']: return False, f'ISF filed {f1(h)} h before load, under the {LC["isfBufferHours"]} h buffer'
        return True, None
    if d['received_at'] is None or d['received_at'] > t: return False, f'{DOC_NAME[d["type"]]} not received'
    p = x.prod[bl['product']]
    if d['type'] == 'dg_decl' and p['un'] and (d['fields'].get('un') != p['un'] or d['fields'].get('cls') != p['hazmat_class'] or d['fields'].get('pg') != p['pg']):
        return False, f'DG declaration says {d["fields"].get("un")} class {d["fields"].get("cls")} PG {d["fields"].get("pg")}; product master {p["un"]} class {p["hazmat_class"]} PG {p["pg"]}'
    if d['type'] == 'tsca_cert' and d['fields'].get('cert_type') != p['tsca_cert']:
        return False, f'TSCA certification type is {d["fields"].get("cert_type")}; product master needs {p["tsca_cert"]}'
    if d['type'] == 'hts' and d['fields'].get('code') != p['hts']:
        return False, f'HTS {d["fields"].get("code")} does not match product master {p["hts"]}'
    if d['defect_at'] is not None and d['defect_at'] <= t and (d['fixed_at'] is None or d['fixed_at'] > t):
        return False, d['defect']
    return True, None

def gate_status(x, n):
    return 'green' if n == 7 else ('amber' if n >= x.C['gate']['amberMinPassing'] else 'red')

def gate(x, bid):
    def calc():
        bl = x.bl[bid]; docs = {d['type']: d for d in x.docs_by_bl.get(bid, [])}
        eta = od(bl['eta_current']); gd = eta - x.C['lifecycle']['gateOffsetDays']
        def ev(t):
            rows = []
            for typ in DOCS:
                d = docs.get(typ)
                ok, why = doc_pass(x, bl, d, t) if d else (False, 'missing')
                rows.append(dict(type=typ, ok=ok, why=why))
            n = sum(1 for r in rows if r['ok'])
            return dict(passing=n, readiness=r4(n / 7), status=gate_status(x, n), docs=rows)
        now = ev(x.now_s)
        at = ev(ds(gd) + 'T23:59') if x.today >= gd else None
        fixable = [d for d in now['docs'] if not d['ok'] and not (d['type'] == 'isf' and bl['isf_filed_at'] is not None)]
        return dict(bl=bid, gateDate=ds(gd), now=now, atGate=at, fixableGaps=[d['type'] for d in fixable], readyForClearance=not fixable,
                    info=dict(f='Readiness = documents passing / 7, checked at ETA - ' + str(x.C['lifecycle']['gateOffsetDays']) + ' days',
                              inputs=dict(eta=bl['eta_current'], gateDate=ds(gd)),
                              calc=f'{now["passing"]} / 7 = {pct(now["readiness"])} now' + (f'; {at["passing"]} / 7 at the gate, {at["status"]}' if at else '')))
    return x.memo(('gate', bid), calc)

def isf(x, bid):
    bl = x.bl[bid]
    if bl['isf_filed_at'] is None: return dict(bl=bid, filed=None, hoursBefore=None, violation=None, bufferMiss=None, exposure=None)
    h = hrs(bl['load_at'], bl['isf_filed_at'])
    v = h < x.C['lifecycle']['isfRuleHours']
    return dict(bl=bid, filed=bl['isf_filed_at'], hoursBefore=r2(h), violation=v, bufferMiss=h < x.C['lifecycle']['isfBufferHours'],
                exposure=r2(x.C['isfPenalty']) if v else 0.0,
                info=dict(f='Hours before load = load time - ISF filed; violation under 24 h', inputs=dict(load=bl['load_at'], filed=bl['isf_filed_at']),
                          calc=f'{r2(h)} h before load' + (f', under {x.C["lifecycle"]["isfRuleHours"]} h: {money(x.C["isfPenalty"])} exposure' if v else '')))


# ---------------------------------------------------------------- M4 customs holds
def hold_view(x, h):
    def calc():
        opened = h['opened_at']; open_ = h['released_at'] is None
        delay = x.C['holds']['delayDays'][h['type']]
        age = r2(hrs(x.now, dtp(opened))) if open_ else None
        lvl = None
        if open_: lvl = 'L3' if age > x.C['holds']['l3Hours'] else ('L2' if age > x.C['holds']['l2Hours'] else 'L1')
        proj_rel = max(math.ceil(od(opened) + delay), x.today) if open_ else od(h['released_at'])
        proj_go = proj_rel + x.C['lifecycle']['drayDays']
        dd = 0.0; dd_now = 0.0
        for cid in h['containers']:
            c = x.cont[cid]
            if open_:
                dd += clocks(x, c, end_override=proj_go)['total'] or 0
                dd_now += clocks(x, c)['total'] or 0
        return dict(id=h['id'], bl=h['bl'], type=h['type'], containers=h['containers'], open=open_, openedAt=opened, ageHours=age,
                    level=lvl, expectedDelayDays=delay, projectedRelease=ds(proj_rel), projectedGateOut=ds(proj_go) if open_ else None,
                    ddProjected=r2(dd) if open_ else None, ddToDate=r2(dd_now) if open_ else None,
                    actualDays=(od(h['released_at']) - od(opened)) if not open_ else None,
                    info=dict(f='Projected release = max(opened + expected delay, today); D&D projected to release + dray days',
                              inputs=dict(opened=opened, delayDays=delay, drayDays=x.C['lifecycle']['drayDays']),
                              calc=(f'{opened[:10]} + {delay} d -> {ds(proj_rel)}; gate-out {ds(proj_go)}; D&D {money(r2(dd))}' if open_
                                    else f'released {h["released_at"]}')))
    return x.memo(('hold', h['id']), calc)


# ---------------------------------------------------------------- M5 slack engine and the chain behind RCA
def covered(x, l):
    return any(t['response'] == 'accepted' for t in x.tenders.get(l['id'], []))

def leg_chain(x, o, l):
    """Ordered chain legs with plan std, actual or predicted start/end (float day ordinals)."""
    C = x.C; LC = C['lifecycle']; st = x.std(o['lane'])
    lh = st['ltl'] if l['mode'] == 'LTL' else st['linehaul']
    lead_unc = C['tender']['bulkLeadDays'] if l['mode'] == 'bulk' else (C['tender']['ltlLeadDays'] if l['mode'] == 'LTL' else C['tender']['ftlLeadDays'])
    chain = []
    P0 = od(o['created_at'])
    def push(name, start, end_act, plan, exp, floors, note=''):
        if end_act is not None: end, pred = float(end_act), False
        else:
            end = max([start + exp] + floors + [float(x.today)]); pred = True
        chain.append(dict(leg=name, start=start, end=end, plan=plan, exp=exp, predicted=pred, note=note))
        return end
    cur = float(P0)
    if l['container']:
        c = x.cont[l['container']]; bl = x.bl[c['bl']]; cid = c['id']
        a = {s: od(x.act(cid, s)) for s in STEPS}
        cur = push('origin', cur, a['cargo_ready'], LC['originDays'], LC['originDays'], [])
        cur = push('export', cur, a['sailed'], LC['exportDays'], LC['exportDays'], [])
        at_sea = a['sailed'] is not None and a['discharged'] is None
        exp = st['ocean'] + (x.lateness if at_sea else 0.0)
        fl = [float(od(bl['eta_current']))] if (C['ocean']['carrierEtaFloor'] and a['discharged'] is None) else []
        cur = push('ocean', cur, a['discharged'], bl['booked_transit'], exp, fl,
                   note='at sea: cockpit standard ' + str(st['ocean']) + ' d + expected lateness' if at_sea else '')
        h = x.open_hold(c)
        fl = [od(h['opened_at']) + C['holds']['delayDays'][h['type']]] if h else []
        cur = push('customs', cur, a['released'], LC['customsDays'], LC['customsDays'], fl, note=('open ' + h['type'] + ' hold') if h else '')
        cur = push('dray', cur, a['at_3pl'], LC['drayDays'] + st['drayTransit'], LC['drayDays'] + st['drayTransit'], [])
        cur = push('devan', cur, a['devanned'], LC['devanDays'], LC['devanDays'], [])
        pplan = LC['pickupDays']
    else:
        pplan = C['stockLeadDays'][l['mode']]
    fl = []
    if l['pickup_at'] is None:
        if covered(x, l):
            if l['pickup_planned_at']: fl.append(float(od(l['pickup_planned_at'])))
        else:
            fl.append(float(x.today + lead_unc))
    cur = push('pickup', cur, od(l['pickup_at']), pplan, pplan, fl, note='' if (l['pickup_at'] or covered(x, l)) else f'no truck booked: today + {lead_unc} d lead')
    cur = push('linehaul', cur, od(l['arrived_at']), lh, lh, [])
    cur = push('dock', cur, od(l['delivered_at']), LC['dockDays'], LC['dockDays'], [])
    for g in chain: g['overrun'] = (g['end'] - g['start']) - g['plan']
    return chain

def cause_code(x, o, l, leg):
    if leg == 'origin': return 'cargo_late'
    if leg == 'export': return 'cutoff_missed'
    if leg == 'ocean':
        bl = x.bl[x.cont[l['container']]['bl']]
        return 'wrong_standard' if bl['booked_transit'] < x.std(o['lane'])['ocean'] - x.C['ocean']['wrongStandardDays'] else 'vessel_late'
    if leg == 'customs':
        hs = x.holds_for(x.cont[l['container']])
        return HOLD_CAUSE[sorted(hs, key=lambda h: h['opened_at'] or '')[0]['type']] if hs else 'broker_slow'
    if leg == 'dray': return 'dray_late'
    if leg == 'devan': return 'devan_slow'
    if leg == 'pickup': return 'tender_rejected' if any(t['response'] == 'rejected' for t in x.tenders.get(l['id'], [])) else 'pickup_late'
    if leg == 'linehaul': return 'transit_late'
    return 'dock_refused'

def order_view(x, oid):
    def calc():
        o = x.order[oid]; ls = sorted(x.legs_by_order.get(oid, []), key=lambda l: l['id'])
        prom = od(o['promise'])
        rows = []
        for l in ls:
            ch = leg_chain(x, o, l)
            plan_deliv = ch[0]['start'] + sum(g['plan'] for g in ch)
            end = ch[-1]['end']
            rows.append(dict(leg=l, chain=ch, end=end, planDeliv=plan_deliv, delivered=l['delivered_at'] is not None))
        crit = sorted(rows, key=lambda r: (-r['end'], r['leg']['id']))[0]
        delivered = all(r['delivered'] for r in rows)
        pred = int(math.ceil(crit['end']))
        slack = prom - pred
        ch = crit['chain']
        buffer = prom - crit['planDeliv']
        cause = None; rca = None
        if delivered:
            on_time = pred <= prom
            if not on_time:
                cum = 0.0
                for g in ch:
                    cum += g['overrun']
                    if cum > buffer:
                        cause = g['leg']; break
            status = 'delivered'
        else:
            on_time = None
            best = sorted(ch, key=lambda g: (-g['overrun'], LEGS.index(g['leg'])))[0]
            cause = best['leg'] if best['overrun'] > 0 else None
            status = 'open'
        code = cause_code(x, o, crit['leg'], cause) if cause else None
        band = None if delivered else ('red' if slack < 0 else ('amber' if slack <= x.C['slack']['amberDays'] else 'green'))
        esc = None
        if not delivered and slack < 0: esc = 'L3' if slack <= x.C['escalation']['l3SlackDays'] else 'L2'
        elif not delivered and band == 'amber': esc = 'L1'
        legs_out = [dict(leg=g['leg'], start=ds(math.ceil(g['start'])), end=ds(math.ceil(g['end'])), predicted=g['predicted'],
                         days=round(g['end'] - g['start'], 2), plan=g['plan'], overrun=round(g['overrun'], 2), note=g['note']) for g in ch]
        calc_s = (f'promise {o["promise"]} - predicted {ds(pred)} = {slack} d' if not delivered else
                  f'delivered {ds(pred)} vs promise {o["promise"]}: {"on time" if on_time else str(pred - prom) + " d late"}')
        return dict(id=oid, lane=o['lane'], customer=o['customer'], source=o['source'], value=o['value_usd'], promise=o['promise'],
                    status=status, delivered=ds(pred) if delivered else None, predicted=None if delivered else ds(pred),
                    slack=slack, daysLate=(pred - prom) if delivered and pred > prom else (0 if delivered else None),
                    onTime=on_time, band=band, escalation=esc, criticalLeg=crit['leg']['id'], buffer=round(buffer, 2),
                    causeLeg=cause, causeCode=code, fault=x.C['fault'][code] if code else None, legs=legs_out,
                    info=dict(f='Predicted delivery = last actual milestone + standard days of remaining legs + expected hold delay; '
                                'at sea add ' + str(x.C['ocean']['atSeaLateShare']) + ' x ' + str(x.C['ocean']['lateMeanDays']) + ' d; slack = promise - predicted',
                              inputs=dict(promise=o['promise'], criticalLeg=crit['leg']['id']),
                              calc=calc_s + ('; cause leg ' + cause if cause else '')))
    return x.memo(('order', oid), calc)


# ---------------------------------------------------------------- M6 tenders, M7 appointments and POD
def leg_alerts(x, l):
    if l['pickup_at'] is not None: return []
    o = x.order[l['order']]
    if order_view(x, o['id'])['status'] == 'delivered': return []
    ts = x.tenders.get(l['id'], []); C = x.C['tender']; out = []
    acc = covered(x, l)
    if ts and not acc:
        last = ts[-1]
        if last['response'] is None and hrs(x.now, dtp(last['sent_at'])) > C['noResponseHours']:
            out.append(dict(kind='no_response', since=(dtp(last['sent_at']) + dt.timedelta(hours=C['noResponseHours'])).isoformat()[:16]))
        rej = [t for t in ts if t['response'] == 'rejected']
        if len(rej) >= C['maxRejections']: out.append(dict(kind='rejections', count=len(rej), since=rej[-1]['responded_at']))
    if l['mode'] == 'bulk' and not acc and l['need_pickup'] and x.today >= od(l['need_pickup']) - C['bulkLeadDays']:
        out.append(dict(kind='bulk_not_booked', since=ds(od(l['need_pickup']) - C['bulkLeadDays']) + 'T00:00'))
    if acc and l['pickup_planned_at'] and hrs(x.now, dtp(l['pickup_planned_at'])) > C['pickupLateHours']:
        out.append(dict(kind='pickup_late', since=(dtp(l['pickup_planned_at']) + dt.timedelta(hours=C['pickupLateHours'])).isoformat()[:16]))
    if out:
        tried = {t['carrier'] for t in ts}
        pool = {'bulk': ['V14', 'V15'], 'LTL': ['V18', 'V17'], 'FTL': ['V16', 'V17']}[l['mode']]
        node = x.lane[o['lane']]['node']
        for a in out:
            a['backups'] = [v for v in pool if v not in tried]
            a['spot'] = x.C['spot'].get(node)
    return out

def tender_lane(x, lid): return dict(lane=lid, **tender_group(x, [lid]))

def tender_group(x, lids):
    legs = [l for lid in lids for o in x.orders_by_lane.get(lid, []) for l in x.legs_by_order.get(o['id'], [])]
    first = [x.tenders[l['id']][0] for l in legs if x.tenders.get(l['id']) and x.in_win(od(x.tenders[l['id']][0]['sent_at']))]
    acc = sum(1 for t in first if t['response'] == 'accepted')
    allt = [t for l in legs for t in x.tenders.get(l['id'], []) if x.in_win(od(t['sent_at']))]
    v = r4(acc / len(first)) if first else None
    return dict(tenders=len(allt), firstTenders=len(first), firstAccepted=acc, firstAcceptance=v,
                rejections=sum(1 for t in allt if t['response'] == 'rejected'),
                info=dict(f='First-tender acceptance = loads accepted by the first carrier / loads tendered, ' + str(x.C['windowDays']) + ' days',
                          inputs=dict(first=len(first), accepted=acc), calc=f'{acc} / {len(first)} = {pct(v)}' if first else 'no tenders in window'))

def dock_hours(x, l):
    if l['arrived_at'] is None or l['delivered_at'] is None or l['refused']: return None
    return hrs(l['delivered_at'], l['arrived_at'])

def lastmile_lane(x, lid):
    legs = [l for o in x.orders_by_lane.get(lid, []) for l in x.legs_by_order.get(o['id'], [])]
    dl = [l for l in legs if x.in_win(od(l['delivered_at']))]
    ap = [l for l in dl if l['appt_at']]
    conf = sum(1 for l in ap if l['appt_confirmed_at'] and hrs(l['appt_at'], l['appt_confirmed_at']) >= x.C['lifecycle']['apptConfirmHours'])
    waits = [dock_hours(x, l) for l in dl]
    over = [w for w in waits if w is not None and w > x.C['dock']['freeHours']]
    podd = [l for l in dl if hrs(x.now, dtp(l['delivered_at'])) > x.C['lifecycle']['podHours']]
    pod_ok = sum(1 for l in podd if l['pod_at'] and hrs(l['pod_at'], l['delivered_at']) <= x.C['lifecycle']['podHours'])
    osd = sum(1 for l in dl if l['osd'])
    return dict(lane=lid, delivered=len(dl), apptConfirmed=r4(conf / len(ap)) if ap else None,
                dockOver2h=len(over), dockOver2hShare=r4(len(over) / len(dl)) if dl else None,
                dockUsd=r2(sum(math.ceil((w - x.C['dock']['freeHours']) * 2) / 2 * x.C['dock']['ratePerHour'] for w in over)),
                pod24=r4(pod_ok / len(podd)) if podd else None, claims=r4(osd / len(dl)) if dl else None)


# ---------------------------------------------------------------- M8 freight audit
def audit(x, inv):
    def calc():
        card = x.C['audit']['rateCard']
        bad = []
        for ln in inv['lines']:
            if ln['code'] == 'base': continue
            if ln['code'] not in card: bad.append(dict(code=ln['code'], amount=ln['amount'], why='Not on the rate card')); continue
            if abs(ln['rate'] - card[ln['code']]) > 0.005:
                bad.append(dict(code=ln['code'], amount=ln['amount'], why=f'Rate {money(ln["rate"])} vs card {money(card[ln["code"]])}')); continue
            if ln['code'] == 'detention_hr' and inv['ref_kind'] == 'leg':
                w = dock_hours(x, x.leg[inv['ref']])
                ok_h = None if w is None else math.ceil((w - x.C['dock']['freeHours']) * 2) / 2
                if ok_h is None or ln['qty'] > ok_h + 1e-9:
                    bad.append(dict(code=ln['code'], amount=ln['amount'], why=f'Billed {num(ln["qty"])} h, dock record shows {num(ok_h)} h'))
        var = (inv['invoiced_usd'] - inv['quote_usd']) / inv['quote_usd']
        acc = sum(ln['amount'] for ln in inv['lines'] if ln['code'] != 'base')
        flagged = var > x.C['audit']['varianceFlag'] or bool(bad)
        return dict(id=inv['id'], vendor=inv['vendor'], lane=inv['lane'], kind=inv['kind'], issued=inv['issued_at'], quote=inv['quote_usd'],
                    invoiced=inv['invoiced_usd'], variance=r4(var), varianceUsd=r2(inv['invoiced_usd'] - inv['quote_usd']),
                    accessorialShare=r4(acc / inv['invoiced_usd']), unapproved=bad, unapprovedUsd=r2(sum(b['amount'] for b in bad)),
                    flagged=flagged, review=flagged and inv['status'] in ('open', 'disputed'),
                    dispute=bool(bad) and inv['status'] in ('open', 'disputed'), status=inv['status'],
                    info=dict(f='Variance = (invoice - quote) / quote; flag over ' + pct(x.C['audit']['varianceFlag']) + ' or any unapproved line',
                              inputs=dict(quote=inv['quote_usd'], invoiced=inv['invoiced_usd']),
                              calc=f'({money(inv["invoiced_usd"])} - {money(inv["quote_usd"])}) / {money(inv["quote_usd"])} = {pct(r4(var))}'))
    return x.memo(('inv', inv['id']), calc)

def variance_lane(x, lid): return variance_group(x, [lid])

def variance_group(x, lids):
    vs = [v for v in x.db['invoices'] if v['lane'] in lids and x.in_win(od(v['issued_at']))]
    q = sum(v['quote_usd'] for v in vs); i = sum(v['invoiced_usd'] for v in vs)
    val = r4((i - q) / q) if q else None
    return dict(n=len(vs), value=val, info=dict(f='Lane variance = sum(invoice - quote) / sum(quote), invoices issued in the window',
                                               inputs=dict(quote=r2(q), invoiced=r2(i)), calc=f'({money(r2(i))} - {money(r2(q))}) / {money(r2(q))} = {pct(val)}' if q else 'no invoices'))


# ---------------------------------------------------------------- section 9 lane health
def lane_health(x, lid): return dict(lane=lid, **health_group(x, [lid]))

def health_group(x, lids):
    """Section 9 health over one lane or a group of lanes (map rollups): the populations are the union of the members'."""
    def calc():
        H = x.C['health']
        orders = [order_view(x, o['id']) for lid in lids for o in x.orders_by_lane.get(lid, [])]
        dl = [v for v in orders if v['status'] == 'delivered' and x.in_win(od(v['delivered']))]
        ot = sum(1 for v in dl if v['onTime'])
        otd = r4(ot / len(dl)) if dl else None
        bls = [b for b in x.db['bills'] if b['lane'] in lids]
        cs = [c for b in bls for c in x.conts_by_bl.get(b['id'], []) if x.in_win(od(x.act(c['id'], 'discharged')))]
        ddv = [clocks(x, c)['total'] for c in cs]
        dd = r2(sum(ddv) / len(ddv)) if ddv else None
        gates = [gate(x, b['id']) for b in bls]
        gated = [g for g in gates if g['atGate'] and x.in_win(od(g['gateDate']))]
        docs = r4(sum(1 for g in gated if g['atGate']['status'] == 'green') / len(gated)) if gated else None
        tl = tender_group(x, lids); vl = variance_group(x, lids)
        vals = dict(otd=otd, dd=dd, docs=docs, tender=tl['firstAcceptance'], variance=vl['value'])
        ns = dict(otd=len(dl), dd=len(ddv), docs=len(gated), tender=tl['firstTenders'], variance=vl['n'])
        parts = {}
        for k in ('otd', 'dd', 'docs', 'tender', 'variance'):
            cpt = comp(vals[k], H[k]['good'], H[k]['bad'])
            parts[k] = dict(value=vals[k], n=ns[k], score=r2(cpt * 100) if cpt is not None else None, w=H[k]['w'],
                            good=H[k]['good'], bad=H[k]['bad'])
        enough = len(dl) >= x.C['minDeliveries']
        score = None; band = None
        if enough:
            ws = [(parts[k]['w'], comp(vals[k], H[k]['good'], H[k]['bad'])) for k in parts if vals[k] is not None]
            score = r2(sum(w * cpt for w, cpt in ws) / sum(w for w, _ in ws) * 100)
            band = 'green' if score >= x.C['bands']['green'] else ('amber' if score >= x.C['bands']['amber'] else 'red')
        calc_s = ' + '.join(f'{k} {parts[k]["score"]} x {parts[k]["w"]}' for k in parts if parts[k]['score'] is not None)
        return dict(deliveries=len(dl), onTime=ot, score=score, band=band, label=None if enough else 'Not enough data',
                    parts=parts, info=dict(f='Each part = clamp((value - bad) / (good - bad), 0, 1) x 100; score = weighted mean of parts with data; '
                                             f'below {x.C["minDeliveries"]} deliveries: Not enough data',
                                           inputs=vals, calc=(f'({calc_s}) / weights = {score}' if enough else f'{len(dl)} deliveries in {x.C["windowDays"]} days')))
    return x.memo(('lanes',) + tuple(lids), calc)


# ---------------------------------------------------------------- M9 RCA waterfall and $ by fault
def largest_remainder(counts, n, total_bp):
    if n == 0: return [0] * len(counts)
    raw = [c * 10000 / n for c in counts]
    fl = [math.floor(v) for v in raw]
    left = total_bp - sum(fl)
    order = sorted(range(len(raw)), key=lambda i: (-(raw[i] - fl[i]), i))
    for i in order[:max(0, left)]: fl[i] += 1
    return fl

def port_fault_code(x, c):
    hs = x.holds_for(c)
    if hs: return HOLD_CAUSE[sorted(hs, key=lambda h: h['opened_at'] or '')[0]['type']]
    dis, rel, go = od(x.act(c['id'], 'discharged')), od(x.act(c['id'], 'released')), od(x.act(c['id'], 'gate_out'))
    if dis is not None and rel is not None and rel - dis > x.C['lifecycle']['customsDays']: return 'broker_slow'
    if rel is not None and go is not None and go - rel > x.C['lifecycle']['drayDays']: return 'dray_late'
    return 'demurrage_unplanned'

def rca(x):
    vs = [order_view(x, o['id']) for o in x.db['orders']]
    dl = sorted([v for v in vs if v['status'] == 'delivered' and x.in_win(od(v['delivered']))], key=lambda v: v['id'])
    n = len(dl); ot = sum(1 for v in dl if v['onTime'])
    late = [v for v in dl if not v['onTime']]
    otd_bp = round(ot * 10000 / n) if n else None
    cnt = [sum(1 for v in late if v['causeLeg'] == g) for g in LEGS]
    bars_bp = largest_remainder(cnt, n, 10000 - otd_bp) if n else [0] * len(LEGS)
    bars = [dict(leg=g, late=cnt[i], share=r4(bars_bp[i] / 10000)) for i, g in enumerate(LEGS)]
    causes = {}
    for v in late: causes.setdefault(v['causeCode'], []).append(v)
    top = sorted(causes.items(), key=lambda kv: (-len(kv[1]), -sum(v['value'] for v in kv[1]), kv[0]))[:3]
    # $ by fault: each cost line carries its own fault
    lines = []
    for c in x.db['containers']:
        if not x.in_win(od(x.act(c['id'], 'discharged'))): continue
        k = clocks(x, c)
        dem = (k['terminal']['amount'] or 0) + (k['carrier']['amount'] or 0)
        if dem > 0: lines.append(dict(kind='demurrage', ref=c['id'], usd=dem, code=port_fault_code(x, c)))
        if k['detention'] and k['detention']['amount'] > 0: lines.append(dict(kind='detention', ref=c['id'], usd=k['detention']['amount'], code='detention'))
    for l in x.db['truck_legs']:
        if not x.in_win(od(l['delivered_at'])): continue
        w = dock_hours(x, l)
        if w is not None and w > x.C['dock']['freeHours']:
            lines.append(dict(kind='dock', ref=l['id'], usd=math.ceil((w - x.C['dock']['freeHours']) * 2) / 2 * x.C['dock']['ratePerHour'], code='dock_wait'))
    exposure = []     # could be charged, not charged yet: kept out of money lost
    for b in x.db['bills']:
        s = isf(x, b['id'])
        if s['violation'] and x.in_win(od(b['load_at'])): exposure.append(dict(kind='isf', ref=b['id'], usd=s['exposure'], fault=x.C['fault']['isf_late']))
    for v in x.db['invoices']:
        if not x.in_win(od(v['issued_at'])): continue
        a = audit(x, v)
        if a['unapprovedUsd']: lines.append(dict(kind='invoice', ref=v['id'], usd=a['unapprovedUsd'], code='invoice_unapproved'))
    by = {'mstack': 0.0, 'vendor': 0.0, 'external': 0.0}; by_kind = {}
    for ln in lines:
        f = x.C['fault'][ln['code']]; by[f] += ln['usd']
        by_kind.setdefault(f, {}).setdefault(ln['kind'], 0.0); by_kind[f][ln['kind']] += ln['usd']
    weeks = []
    for k in range(4):
        e = x.today - 7 * (3 - k); s = e - 6
        wk = [v for v in dl if s <= od(v['delivered']) <= e]
        wl = [v for v in wk if not v['onTime']]
        weeks.append(dict(start=ds(s), end=ds(e), delivered=len(wk), onTime=len(wk) - len(wl),
                          otd=r4((len(wk) - len(wl)) / len(wk)) if wk else None, byLeg={g: sum(1 for v in wl if v['causeLeg'] == g) for g in LEGS if any(v['causeLeg'] == g for v in wl)}))
    return dict(window=dict(start=ds(x.w0), end=ds(x.today)), delivered=n, onTime=ot, otd=r4(otd_bp / 10000) if n else None, otdBp=otd_bp,
                bars=bars, barsBp=bars_bp,
                late=[dict(order=v['id'], lane=v['lane'], daysLate=v['daysLate'], causeLeg=v['causeLeg'], causeCode=v['causeCode'], fault=v['fault']) for v in late],
                topCauses=[dict(code=k, n=len(v), fault=x.C['fault'][k], value=r2(sum(o['value'] for o in v))) for k, v in top],
                usdByFault={k: r2(v) for k, v in by.items()}, usdByFaultKind={f: {k: r2(v) for k, v in sorted(d.items())} for f, d in sorted(by_kind.items())},
                weeks=weeks, exposure=exposure, usdExposure=r2(sum(e['usd'] for e in exposure)),
                info=dict(f='Each late order gets one cause: the first leg whose overrun used up the slack. Bars in basis points, largest remainder, sum to 10000 - OTD',
                          inputs=dict(delivered=n, onTime=ot), calc=f'{ot} / {n} = {pct(r4(otd_bp / 10000)) if n else "n/a"}; bars ' +
                          ' + '.join(f'{b["leg"]} {b["late"]}' for b in bars if b['late'])))


# ---------------------------------------------------------------- patterns and systemic flags
def events(x):
    ev = []
    lane_of_leg = {l['id']: x.order[l['order']]['lane'] for l in x.db['truck_legs']}
    for lid_, ts in x.tenders.items():
        for i, t in enumerate(ts):
            if t['response'] == 'rejected':
                ev.append(dict(rule='carrier_lane', cause='tender_rejected', who=t['carrier'], lane=lane_of_leg[lid_], at=t['sent_at'],
                               ship=x.leg[lid_]['order'], ref=t['id'], usd=0.0))
            elif t['response'] is None and (i < len(ts) - 1 or hrs(x.now, dtp(t['sent_at'])) > x.C['tender']['noResponseHours']):
                ev.append(dict(rule='carrier_lane', cause='tender_no_response', who=t['carrier'], lane=lane_of_leg[lid_], at=t['sent_at'],
                               ship=x.leg[lid_]['order'], ref=t['id'], usd=0.0))
    for l in x.db['truck_legs']:
        if l['pickup_at'] and l['pickup_planned_at'] and hrs(l['pickup_at'], l['pickup_planned_at']) > x.C['tender']['pickupLateHours']:
            ev.append(dict(rule='carrier_lane', cause='pickup_late', who=l['carrier'], lane=lane_of_leg[l['id']], at=l['pickup_at'], ship=l['order'], ref=l['id'], usd=0.0))
        if l['osd']: ev.append(dict(rule='carrier_lane', cause='osd', who=l['carrier'], lane=lane_of_leg[l['id']], at=l['delivered_at'], ship=l['order'], ref=l['id'], usd=l['claim_usd'] or 0.0))
        w = dock_hours(x, l)
        if w is not None and w > x.C['dock']['freeHours']:
            ev.append(dict(rule='cause', cause='dock_wait', who=x.order[l['order']]['customer'], lane=lane_of_leg[l['id']], at=l['arrived_at'], ship=l['order'], ref=l['id'],
                           usd=math.ceil((w - x.C['dock']['freeHours']) * 2) / 2 * x.C['dock']['ratePerHour']))
    for v in x.db['invoices']:
        if v['ref_kind'] == 'leg' and any(ln['code'] == 'reclass' for ln in v['lines']):
            ev.append(dict(rule='carrier_lane', cause='reclass', who=v['vendor'], lane=v['lane'], at=v['issued_at'], ship=x.leg[v['ref']]['order'], ref=v['id'],
                           usd=sum(ln['amount'] for ln in v['lines'] if ln['code'] == 'reclass')))
    for h in x.holds:
        if h['opened_at']:
            b = x.bl[h['bl']]
            ev.append(dict(rule='cause', cause=HOLD_CAUSE[h['type']], who=b['shipper'] if h['type'] == 'tsca' else b['broker'], lane=b['lane'],
                           at=h['opened_at'], ship=h['bl'], ref=h['id'], usd=float(h['fee_usd'] or 0)))
    for c in x.db['containers']:
        k = clocks(x, c)
        if k['detention'] and k['detention']['charged'] > 0 and not k['detention']['open']:
            ev.append(dict(rule='cause', cause='empty_late', who=x.site[c['devan_site']]['vendor'], lane=x.bl[c['bl']]['lane'],
                           at=x.act(c['id'], 'empty_returned'), ship=c['id'], ref=c['id'], usd=k['detention']['amount']))
        if k['carrier'] and k['carrier']['charged'] > 0 and x.act(c['id'], 'gate_out'):
            ev.append(dict(rule='cause', cause='dray_late', who=c['dray_vendor'], lane=x.bl[c['bl']]['lane'], at=x.act(c['id'], 'gate_out'), ship=c['id'], ref=c['id'],
                           usd=k['carrier']['amount']))
    for d in x.db['documents']:
        if d['defect_at']:
            b = x.bl[d['bl']]
            ev.append(dict(rule='cause', cause='doc_defect', who=b['shipper'], lane=b['lane'], at=d['defect_at'], ship=b['id'], ref=d['id'], usd=0.0))
    return [e for e in ev if e['at'] and x.in_win(od(e['at'])) and e['at'] <= x.now_s]

def who_name(x, w):
    if w in x.vend: return x.vend[w]['name']
    if w in x.cust: return x.cust[w]['name']
    return w

CAUSE_TEXT = {'tender_rejected': 'tender rejections', 'tender_no_response': 'tenders with no response', 'pickup_late': 'late pickups',
              'osd': 'damage claims', 'reclass': 'reclass charges', 'dock_wait': 'dock waits over 2 hours', 'exam': 'CBP exams',
              'tsca': 'TSCA holds', 'docs': 'document holds', 'empty_late': 'empties returned late', 'dray_late': 'containers pulled after the carrier LFD',
              'doc_defect': 'document defects'}

def flags(x):
    def calc():
        P = x.C['patterns']; ev = events(x)
        groups = {}
        for e in ev:
            key = (e['rule'], e['who'], e['lane']) if e['rule'] == 'carrier_lane' else (e['rule'], e['cause'], e['who'])
            groups.setdefault(key, []).append(e)
        out = []
        for key in sorted(groups, key=lambda k: tuple(str(z) for z in k)):
            es = sorted(groups[key], key=lambda e: (e['at'], e['ref']))
            best = None
            for i in range(len(es)):
                t0 = dtp(es[i]['at']); span = [e for e in es[i:] if (dtp(e['at']) - t0).total_seconds() < P['days'] * 86400]
                n = len(span) if key[0] == 'carrier_lane' else len({e['ship'] for e in span})
                if best is None or n > best[0]: best = (n, i, span)
            n, i, span = best
            if n < P['min']: continue
            last = max(e['at'] for e in span)
            if od(last) < x.today - P['openDays']: continue
            s = od(span[0]['at']); e7 = min(s + P['days'] - 1, x.today)
            ships = sorted({e['ship'] for e in span})
            if key[0] == 'carrier_lane':
                rule, who, lane = key
                causes = sorted({e['cause'] for e in span})
                tl = [t for l in x.db['truck_legs'] if x.order[l['order']]['lane'] == lane for t in x.tenders.get(l['id'], [])
                      if t['carrier'] == who and s <= od(t['sent_at']) <= e7]
                of = len(tl) if causes == ['tender_rejected'] else None
                port = x.lane[lane]['port']; node = x.lane[lane]['node']
                seg = f'{x.site[port]["city"]} to {x.node[node]}'
                main = CAUSE_TEXT[causes[0]] if len(causes) == 1 else 'misses'
                bulk = all(x.leg[x.tender[e['ref']]['leg']]['mode'] == 'bulk' for e in span) if of is not None else False
                title = (f'{who_name(x, who)} rejected {n} of {of} {"bulk " if bulk else ""}tenders, {seg}, {fdate(s)} to {fdate(e7)}' if of is not None else
                         f'{who_name(x, who)}: {n} {main} on {seg}, {fdate(s)} to {fdate(e7)}')
                cause = causes[0] if len(causes) == 1 else 'mixed'
            else:
                rule, cause, who = key; lane = None; of = None
                lanes = sorted({e['lane'] for e in span})
                title = f'{n} {CAUSE_TEXT[cause]} at {who_name(x, who)}, {fdate(s)} to {fdate(e7)}' if cause == 'dock_wait' else \
                        f'{n} shipments with {CAUSE_TEXT[cause]} {"on cargo from" if cause == "tsca" else "from"} {who_name(x, who)}, {fdate(s)} to {fdate(e7)}'
            members = [o for o in ships if o in x.order]
            red = sorted(o for o in members if order_view(x, o)['status'] == 'open' and order_view(x, o)['slack'] < 0)
            at_risk = sum(x.order[o]['value_usd'] for o in red)
            lost = sum(e['usd'] for e in span)
            why = [f'{n} {CAUSE_TEXT.get(cause, "events")} in 7 days' + (f' out of {of} tenders sent' if of else ''),
                   f'Shipments: {", ".join(ships[:8])}' + (' and more' if len(ships) > 8 else '')]
            if red: why.append(f'{len(red)} orders now red: {", ".join(red)}')
            if cause == 'tsca': why.append("TSCA certification is the importer of record's duty, so these are Mstack fault")
            if rule == 'carrier_lane' and cause == 'tender_rejected':
                why.append(f'Bulk lead time is {x.C["tender"]["bulkLeadDays"]} days, so a rejection inside a week of pickup misses the promise')
            out.append(dict(key=f'{rule}:{who}:{lane or cause}', rule=rule, cause=cause, who=who, whoName=who_name(x, who), lane=lane,
                            events=n, of=of, start=ds(s), end=ds(e7), last=last, shipments=ships, redOrders=red,
                            stake=r2(at_risk if red else lost), stakeKind='at_risk' if red else ('lost' if lost else 'none'), title=title, why=why,
                            info=dict(f='Flag when one carrier on one lane has ' + str(P['min']) + '+ misses in ' + str(P['days']) +
                                        ' days, or one cause hits ' + str(P['min']) + '+ shipments in ' + str(P['days']) + ' days',
                                      inputs=dict(events=n, window=[ds(s), ds(e7)]), calc=f'{n} >= {P["min"]}')))
        return out
    return x.memo('flags', calc)


# ---------------------------------------------------------------- M1 Today queue
def bl_released(x, bid): return any(x.act(c['id'], 'released') for c in x.conts_by_bl.get(bid, []))

def bl_clock_summary(x, bid):
    ks = [clocks(x, c) for c in x.conts_by_bl.get(bid, [])]
    at = [k for k in ks if k['atPort'] and k['carrier']]
    if not at: return None
    nd = [k['burnPerDay'] for k in at]
    g = gate(x, bid)
    return dict(containers=len(at), terminalLfd=min(k['terminal']['lfd'] for k in at), carrierLfd=min(k['carrier']['lfd'] for k in at),
                carrierFreeDay=max(k['carrier']['freeDay'] for k in at), carrierFreeDays=at[0]['carrier']['free'],
                carrierCharged=max(k['carrier']['charged'] for k in at),
                burnPerDay=r2(sum(nd)), ddToDate=r2(sum(k['total'] for k in at)),
                gate=dict(status=g['atGate']['status'] if g['atGate'] else None, date=g['gateDate'], now=g['now']['status']))

ORIGIN_KINDS = ('isf_late', 'doc_gap')     # origin-side: they attach to the ocean lane, never to the inland leg
HOLD_WORD = {'tsca': 'TSCA', 'xray': 'X-ray exam', 'intensive': 'intensive exam', 'docs': 'document'}
def left_text(h): return f'passed {round(-h)}h ago' if h < 0 else f'{round(h)}h left'

def carrier_lfd_limit(x, bid):
    """The carrier's last free day for a BL (projected as ETA + free days before discharge) and the hours from now to its end."""
    cs = bl_clock_summary(x, bid)
    if cs: lfd = od(cs['carrierLfd'])
    else:
        b = x.bl[bid]; tf = tariff(x, b['carrier'], 'dem', x.conts_by_bl[bid][0]['type'])
        lfd = od(b['eta_current']) + tf['free']
    return lfd, r2(hrs(dtp(ds(lfd + 1) + 'T00:00'), x.now))

def today(x, with_rows=True):
    C = x.C; sla = C['today']['slaHours']; rows = []
    def row(tier, kind, subject, title, stake, stakeKind, opened, why, sort, **kw):
        age = r2(hrs(x.now, dtp(opened))) if opened else None
        r = dict(tier=tier, kind=kind, subject=subject, title=title, stake=r2(stake), stakeKind=stakeKind, openedAt=opened,
                 ageHours=age, slaHours=sla[kind], pastSla=age is not None and age > sla[kind],
                 overSlaHours=r2(age - sla[kind]) if age is not None else None, why=why, _sort=sort, also=[], folded=[], members=[])
        r.update(kw); rows.append(r)
    # tier 1: cargo stopped by compliance, by hours left to the hard limit, then $
    TL = C['holds']['tscaLimitHours']
    for h in x.holds:
        hv = hold_view(x, h)
        if not hv['open']: continue
        b = x.bl[h['bl']]; cs = bl_clock_summary(x, h['bl']); g = gate(x, h['bl']); p = x.prod[b['product']]
        if h['type'] == 'tsca':
            left = r2(TL - hv['ageHours'])
            lim = f'Hard limit: CBP turns TSCA cargo over to EPA {TL}h after the hold opens (19 CFR 12.122); {left_text(left)}'
        else:
            lfd, left = carrier_lfd_limit(x, h['bl'])
            lim = f'Hard limit: carrier LFD {fdate(lfd)}; {left_text(left)}'
        todo = {'tsca': f'Broker files the corrected {p["tsca_cert"]} TSCA certification in ACE today; ask about release under bond (19 CFR 12.123(b))',
                'docs': 'Send the broker the corrected documents'}.get(h['type'], 'Ask the broker for the exam date')
        ext = 'A free-time extension is a long shot when the paperwork is ours' if h['type'] == 'tsca' else 'Ask the carrier for a free-time extension'
        rel = od(hv['projectedRelease'])
        if cs and od(cs['carrierLfd']) < rel:
            note = (f'On {HOLD_WORD[h["type"]]} hold: carrier LFD {fdate(od(cs["carrierLfd"]))} will pass before release (projected {fdate(rel)}). '
                    f'{usd0(hv["ddProjected"])} projected. {todo}. {ext}')
        else:
            note = f'On {HOLD_WORD[h["type"]]} hold: release projected {fdate(rel)}' + (f', inside carrier LFD {fdate(od(cs["carrierLfd"]))}' if cs else '') + f'. {todo}'
        why = [f'{h["reason"]}. Open {round(hv["ageHours"])}h, {hv["level"]}', lim, note]
        if g['atGate'] and g['atGate']['status'] != 'green':
            why.append(f'Document gate was {g["atGate"]["status"]} on {fdate(od(g["gateDate"]))} and nobody cleared it')
        row(1, 'hold', 'bl:' + h['bl'], f'{h["type"].upper() if h["type"] == "tsca" else h["type"].capitalize()} hold at {x.site[x.lane[b["lane"]]["port"]]["city"]}: '
            f'{len(h["containers"])} x {x.cont[h["containers"][0]]["type"]} {p["name"].split(" (")[0]} for '
            f'{x.cust[x.order[b["order"]]["customer"]]["name"] if b["order"] else "stock"}',
            hv['ddProjected'], 'exposure', h['opened_at'], why, (left, -hv['ddProjected']), bl=h['bl'], clocks=cs, escalation=hv['level'], hold=h['id'],
            hoursLeft=left, heldNote=note)
    for b in x.db['bills']:
        g = gate(x, b['id'])
        if g['atGate'] is None or not g['fixableGaps'] or bl_released(x, b['id']): continue
        if any(h['released_at'] is None for h in x.holds_by_bl.get(b['id'], [])): continue
        cs0 = x.conts_by_bl.get(b['id'], [])
        if not any(x.act(c['id'], 'sailed') for c in cs0): continue
        if any(x.act(c['id'], 'discharged') for c in cs0) or x.today > od(b['eta_current']): continue   # still fixable before ETA
        tf = tariff(x, b['carrier'], 'dem', cs0[0]['type'])
        exp = C['holds']['delayDays']['docs'] * tf['rates'][0] * len(cs0)
        lfd, left = carrier_lfd_limit(x, b['id'])
        gaps = [d['why'] for d in g['now']['docs'] if d['type'] in g['fixableGaps']]
        row(1, 'doc_gap', 'bl:' + b['id'], f'Document gate {g["now"]["status"]}: BL {b["id"]}, {g["now"]["passing"]} of 7 passing',
            exp, 'exposure', g['gateDate'] + 'T00:00',
            gaps + [f'Gate date {fdate(od(g["gateDate"]))} has passed; clearance is blocked until these are fixed, before ETA {fdate(od(b["eta_current"]))}',
                    f'Hard limit: carrier LFD {fdate(lfd)} (projected from ETA); {left_text(left)}'],
            (left, -exp), bl=b['id'], clocks=None, escalation='L2', hoursLeft=left)
    # patterns: placed below, in the tier of their highest member row
    for f in flags(x):
        row(0, 'flag', 'flag:' + f['key'], f['title'], f['stake'], f['stakeKind'], f['last'], f['why'], (), flag=f['key'], escalation='L2')
    # tier 2: promise at risk, by days short then $
    for o in x.db['orders']:
        v = order_view(x, o['id'])
        if v['status'] != 'open' or v['slack'] >= 0: continue
        cu = x.cust[o['customer']]
        opt = []
        if v['causeLeg'] in ('ocean', 'customs') and x.lane[o['lane']]['port'] == 'USHOU':
            st = [s for s in x.site['W-HOU']['stock'] if s['product'] == o['product'] and s['kg'] > 0]
            if st: opt.append(f'Houston 3PL holds {st[0]["note"]}: ship part of the order from stock now')
        if v['causeLeg'] == 'pickup':
            al = [a for l in x.legs_by_order.get(o['id'], []) for a in leg_alerts(x, l)]
            if al and al[0]['backups']: opt.append('Backup carriers: ' + ', '.join(who_name(x, b) for b in al[0]['backups']) +
                                                   (f'; spot estimate {money(al[0]["spot"])}' if al[0]['spot'] else ''))
        row(2, 'promise_risk', 'order:' + o['id'], f'{cu["name"]}: {x.prod[o["product"]]["name"].split(" (")[0]} {-v["slack"]} days short',
            o['value_usd'], 'at_risk', None,
            [f'Predicted {fdate(od(v["predicted"]))} vs promise {fdate(od(v["promise"]))}: slack {v["slack"]}d', f'Cause leg: {v["causeLeg"]}'] + opt,
            (v['slack'], -o['value_usd']), order=o['id'], slack=v['slack'], causeLeg=v['causeLeg'], escalation=v['escalation'])
    # tier 3: money clocks. Running charges first, then free time ending within a day, then other $
    for b in x.db['bills']:
        ks = [clocks(x, c) for c in x.conts_by_bl.get(b['id'], []) if x.open_hold(c) is None]   # held containers sit on the hold row
        past = [k for k in ks if k['atPort'] and k['carrier'] and k['carrier']['daysToLfd'] < 0]
        soon = [k for k in ks if k['atPort'] and k['carrier'] and 0 <= k['carrier']['daysToLfd'] <= 1 and
                not (x.cont[k['container']]['dray_appt_at'] and od(x.cont[k['container']]['dray_appt_at']) <= od(k['carrier']['lfd']))]
        det = [k for k in ks if k['detention'] and k['detention']['open'] and k['detention']['daysToLfd'] <= 1]
        cs = bl_clock_summary(x, b['id'])
        if past:
            pd = sum(k['burnPerDay'] for k in past)
            row(3, 'past_lfd', 'bl:' + b['id'], f'Past carrier LFD: {ncont(len(past))} on BL {b["id"]}', pd, 'lost',
                min(k['carrier']['lfd'] for k in past) + 'T23:59',
                [f'{ncont(len(past))} still at the terminal after LFD {fdate(od(min(k["carrier"]["lfd"] for k in past)))}',
                 f'Burning {money(r2(pd))}/day; {money(r2(sum(k["total"] for k in past)))} accrued'], (0, -pd), bl=b['id'], perDay=r2(pd), clocks=cs, escalation='L2')
        if soon:
            # the rule: no dray on or before the carrier LFD. A dray booked after the LFD is named, with what it costs to keep it
            pd = sum(k['burnPerDay'] for k in soon)
            d = min(k['carrier']['daysToLfd'] for k in soon); lfd = od(min(k['carrier']['lfd'] for k in soon))
            appts = [x.cont[k['container']]['dray_appt_at'] for k in soon]
            when = 'today' if d == 0 else 'tomorrow'
            if all(appts):
                a = min(appts); gap = od(a) - lfd
                cost = sum(clocks(x, x.cont[k['container']], end_override=od(x.cont[k['container']]['dray_appt_at']))['total'] - k['total'] for k in soon)
                title = (f'Dray booked {fdt(a)}, {"a day" if gap == 1 else str(gap) + " days"} after the {fdate(lfd)} LFD: '
                         f'pull {"it" if len(soon) == 1 else "them"} to {when} or pay {usd0(cost)}')
                why = [f'{ncont(len(soon))} on BL {b["id"]}, carrier LFD {fdate(lfd)}; dray appointment {fdt(a)}',
                       f'{money(r2(pd))}/day once LFD passes; {usd0(cost)} by the appointment',
                       'Move the hazmat dray appointment to on or before the LFD']
            else:
                title = f'Carrier free time ends {when}, no dray on or before the LFD: BL {b["id"]}'
                why = [f'{ncont(len(soon))}, carrier LFD {fdate(lfd)}', f'{money(r2(pd))}/day once LFD passes',
                       'Book a hazmat dray appointment on or before the LFD']
            row(3, 'lfd_soon', 'bl:' + b['id'], title, pd, 'exposure', ds(lfd - 1) + 'T00:00', why, (1, -pd),
                bl=b['id'], perDay=r2(pd), clocks=cs, escalation='L1')
        if det:
            pd = sum(k['burnPerDay'] for k in det)
            late_ = min(k['detention']['daysToLfd'] for k in det) < 0
            row(3, 'detention', 'bl:' + b['id'], f'{"Empty past free time" if late_ else "Empty due back"}: {ncont(len(det))} on BL {b["id"]}', pd,
                'lost' if late_ else 'exposure',
                ds(od(min(k['detention']['lfd'] for k in det)) - 1) + 'T00:00',
                [f'Detention LFD {fdate(od(min(k["detention"]["lfd"] for k in det)))}', f'{money(r2(pd))}/day after'], (0 if late_ else 1, -pd),
                bl=b['id'], perDay=r2(pd), clocks=cs, escalation='L1')
    # tier 4: hygiene, oldest first (OS&D claims are money: tier 3, other $)
    for l in x.db['truck_legs']:
        o = x.order[l['order']]
        for a in leg_alerts(x, l):
            txt = {'no_response': 'Tender with no response for over 2h', 'rejections': f'{a.get("count")} tender rejections, no truck',
                   'bulk_not_booked': f'Bulk tank not booked {C["tender"]["bulkLeadDays"]} days before need date', 'pickup_late': 'Pickup over 2h late'}[a['kind']]
            row(4, 'tender', 'order:' + o['id'], f'{txt}: {l["id"]} for {x.cust[o["customer"]]["name"]}', 0.0, 'none', a['since'],
                [txt, 'Backups: ' + (', '.join(who_name(x, b) for b in a['backups']) or 'none left') + (f'; spot estimate {money(a["spot"])}' if a['spot'] else '')],
                (a['since'],), order=o['id'], leg=l['id'], escalation='L1')
        if l['appt_at'] and l['delivered_at'] is None and l['appt_confirmed_at'] is None and l['carrier'] and \
                hrs(dtp(l['appt_at']), x.now) <= C['lifecycle']['apptConfirmHours']:
            op = (dtp(l['appt_at']) - dt.timedelta(hours=C['lifecycle']['apptConfirmHours'])).isoformat()[:16]
            due = r2(hrs(dtp(l['appt_at']), x.now)); U = C['lifecycle']['apptUrgentHours']
            why = [f'Appointment {fdt(l["appt_at"])}, not confirmed {C["lifecycle"]["apptConfirmHours"]}h ahead']
            if due <= U:      # due inside a day and still not confirmed: the truck may be turned away, so it is a money clock
                row(3, 'appt', 'order:' + o['id'], f'Appointment not confirmed, {left_text(due)}: {l["id"]} to {x.cust[o["customer"]]["name"]}', 0.0, 'none', op,
                    why + [f'Due inside {U}h and not confirmed: tier 3 until the customer confirms'], (1, 0), order=o['id'], leg=l['id'], escalation='L1')
            else:
                row(4, 'appt', 'order:' + o['id'], f'Appointment not confirmed: {l["id"]} to {x.cust[o["customer"]]["name"]}', 0.0, 'none', op,
                    why, (op,), order=o['id'], leg=l['id'], escalation='L1')
        if l['delivered_at'] and l['pod_at'] is None and hrs(x.now, dtp(l['delivered_at'])) > C['lifecycle']['podHours']:
            op = (dtp(l['delivered_at']) + dt.timedelta(hours=C['lifecycle']['podHours'])).isoformat()[:16]
            row(4, 'pod', 'order:' + o['id'], f'POD missing: {l["id"]}, {x.cust[o["customer"]]["name"]}', 0.0, 'none', op,
                [f'Delivered {fdt(l["delivered_at"])}, no POD after {C["lifecycle"]["podHours"]}h'], (op,), order=o['id'], leg=l['id'], escalation='L1')
        if l['osd'] and x.in_win(od(l['delivered_at'])):
            row(3, 'osd', 'order:' + o['id'], f'OS&D on POD: {l["id"]}, {x.cust[o["customer"]]["name"]}', l['claim_usd'] or 0.0, 'lost', l['delivered_at'],
                [l['osd_note'], 'Open a claim with the carrier and photos'], (2, -(l['claim_usd'] or 0.0)), order=o['id'], leg=l['id'], escalation='L1')
    for b in x.db['bills']:
        s = isf(x, b['id'])
        if s['violation'] and not bl_released(x, b['id']):
            row(4, 'isf_late', 'bl:' + b['id'], f'ISF filed late: BL {b["id"]}, {x.site[x.lane[b["lane"]]["origin"]]["city"]}',
                s['exposure'], 'exposure', b['isf_filed_at'],
                [f'Filed {f1(s["hoursBefore"])}h before load; the rule is {C["lifecycle"]["isfRuleHours"]}h', f'{usd0(C["isfPenalty"])} exposure per violation, not charged yet',
                 'Already filed, so it cannot be fixed now: log the exposure with the broker and fix the shipper data cut-off at origin'],
                (b['isf_filed_at'],), bl=b['id'], escalation='L1')
    for v in x.db['invoices']:
        a = audit(x, v)
        if not a['dispute']: continue
        why = [f'Variance {pct(a["variance"])} ({money(a["varianceUsd"])}) vs quote {money(a["quote"])}'] + [f'{b["code"]}: {b["why"]}, {money(b["amount"])}' for b in a['unapproved']]
        row(4, 'invoice', 'inv:' + v['id'], f'Invoice {v["id"]} from {who_name(x, v["vendor"])}: {pct(a["variance"])} over quote', a['varianceUsd'], 'lost',
            v['issued_at'], why, (v['issued_at'],), invoice=v['id'], escalation='L1')
    # one row per subject: the highest-ranked kind stays, the others fold into it
    key = lambda r: (r['tier'], r['_sort'], r['subject'], r['kind'])
    kept = {}; out = []
    for r in sorted([r for r in rows if r['kind'] != 'flag'], key=key):
        k = kept.get(r['subject'])
        if k:
            k['also'].append(r['kind']); k['folded'].append(dict(kind=r['kind'], subject=r['subject'], title=r['title'])); continue
        kept[r['subject']] = r; out.append(r)
    # a pattern sits in the tier of its highest member row and folds its member order rows into itself
    ESC = {'L1': 1, 'L2': 2, 'L3': 3}; gone = set(); fl = {f['key']: f for f in flags(x)}
    for fr in [r for r in rows if r['kind'] == 'flag']:
        f = fl[fr['flag']]
        mem = [kept['order:' + s] for s in f['shipments'] if 'order:' + s in kept and 'order:' + s not in gone]
        if mem:
            t = min(m['tier'] for m in mem)
            fr['tier'] = t; fr['_sort'] = min(m['_sort'] for m in mem if m['tier'] == t)
            for m in mem:
                gone.add(m['subject'])
                fr['also'] += [m['kind']] + m['also']
                fr['folded'] += [dict(kind=m['kind'], subject=m['subject'], title=m['title'])] + m['folded']
            fr['members'] = [m['subject'] for m in mem]
            fr['escalation'] = max([fr['escalation']] + [m['escalation'] for m in mem if m.get('escalation')], key=lambda e: ESC[e])
        elif fr['stake'] > 0: fr['tier'] = 3; fr['_sort'] = (2, -fr['stake'])
        else: fr['tier'] = 4; fr['_sort'] = (fr['openedAt'] or '',)
        out.append(fr)
    out = sorted([r for r in out if r['subject'] not in gone], key=key)
    for r in out: del r['_sort']
    # tier 3 and 4 escalate by how far past SLA they are: L1 past SLA, L2 past 2x, L3 past 5x (holds and orders keep their own rules)
    E = C['today']['escalateAt']
    for r in out:
        if r['tier'] < 3: continue
        a = r['ageHours']
        r['escalation'] = None if a is None else next((lv for lv in ('L3', 'L2', 'L1') if a > E[lv] * r['slaHours']), None)
    # kept slots: up to K of the oldest past-SLA rows, after tier 3 and before the rest of tier 4; tiers 1 to 3 are never displaced
    N, K = C['today']['top'], C['today']['keptSlots']
    t4 = [r for r in out if r['tier'] == 4]
    keep = sorted([r for r in t4 if r['pastSla']], key=lambda r: (-r['ageHours'], r['subject']))[:K]
    out = [r for r in out if r['tier'] <= 3] + keep + [r for r in t4 if r not in keep]
    n123 = sum(1 for r in out if r['tier'] <= 3)
    top = out[:max(N, n123 + len(keep))]     # the kept slots always show: when tiers 1 to 3 fill the top 12, the list grows to hold them
    WHY = {1: f'Tier 1, cargo stopped by compliance: an open customs or TSCA hold, or a failed document gate still fixable before ETA. '
              f'Sorted by hours left to the hard limit (TSCA: {TL}h after the hold opens, when CBP turns the cargo over to EPA; others: the carrier LFD), then by $',
           2: 'Tier 2, promise at risk: an open order predicted after its promise date. Sorted by days short, then by order value',
           3: f'Tier 3, money clock: charges already running (past the carrier LFD, empties past free time) first, then free time ending within a day '
              f'and delivery appointments due inside {C["lifecycle"]["apptUrgentHours"]}h and not confirmed, then other $. Sorted by $ a day, then by $',
           4: f'Tier 4, hygiene: POD missing, appointment not confirmed {C["lifecycle"]["apptConfirmHours"]}h ahead, invoice to dispute, truck tender alert, '
              'ISF already filed late. Sorted oldest first'}
    ESC_RULE = (f' Escalation: L1 once past SLA, L2 past {num(C["today"]["escalateAt"]["L2"])}x SLA, L3 past {num(C["today"]["escalateAt"]["L3"])}x SLA')
    for r in out:
        pre = ''
        if r['kind'] == 'flag':
            pre = (f'A pattern sits in the tier of its highest member row; its {len(r["members"])} member orders fold into it. ' if r['members'] else
                   'A pattern with no open order on it counts as other $. ' if r['tier'] == 3 else 'A pattern with no open order and no $. ')
        r['rankWhy'] = pre + WHY[r['tier']] + (ESC_RULE if r['tier'] >= 3 else '')
    for r in keep:
        r['keptSlot'] = True
        r['rankWhy'] = f'Kept slot: one of up to {K} oldest rows past SLA, placed after tier 3 and always in the top list. ' + WHY[4] + ESC_RULE
    for i, r in enumerate(out): r['rank'] = i + 1
    # $ at risk: every order value once (a pattern's orders count once), plus each exposure once
    parts = {}
    for r in out:
        if r['tier'] > 2 or not r['stake']: continue
        if r['stakeKind'] == 'at_risk':
            for o in ([r['order']] if r.get('order') else fl[r['flag']]['redOrders']):
                parts.setdefault('order:' + o, dict(key='order:' + o, kind='at_risk', rowKind=r['kind'], subject=r['subject'], lane=x.order[o]['lane'], usd=x.order[o]['value_usd']))
        else:
            parts.setdefault(r['subject'], dict(key=r['subject'], kind=r['stakeKind'], rowKind=r['kind'], subject=r['subject'], lane=row_lane(x, r), usd=r['stake']))
    at_risk = sorted(parts.values(), key=lambda p: (-p['usd'], p['key']))
    vs = rca(x)
    past_lfd = sum(1 for c in x.db['containers'] if (lambda k: k['atPort'] and k['carrier'] and k['carrier']['daysToLfd'] < 0)(clocks(x, c)))
    tiles = dict(exceptions=len(out), usdAtRisk=r2(sum(p['usd'] for p in at_risk)), otd28=vs['otd'], pastLfd=past_lfd)
    return dict(tiles=tiles, top=[r['subject'] for r in top], queue=out, atRisk=at_risk)


# ---------------------------------------------------------------- readiness windows and the lane launch gate
def readiness(x):
    out = []
    for w in x.C['readiness']['windows']:
        s, e = od(w['start']), od(w['end']) if w['end'] else None
        state = 'active' if s <= x.today and (e is None or x.today <= e) else ('past' if e is not None and x.today > e else
                ('upcoming' if s - x.today <= x.C['readiness']['lookaheadDays'] else 'later'))
        lanes = []
        for l in x.db['lanes']:
            if l['status'] != 'live': continue
            if w['scope'] == 'origin' and l['origin'] not in w['origins']: continue
            if w['scope'] == 'port' and l['port'] not in w['ports']: continue
            ov = [order_view(x, o['id']) for o in x.orders_by_lane.get(l['id'], [])]
            red = sorted(v['id'] for v in ov if v['status'] == 'open' and v['slack'] < 0)
            why = []
            if w['id'] == 'q4':
                fl = [f for f in flags(x) if f['rule'] == 'carrier_lane' and f['lane'] == l['id']]
                ta = tender_lane(x, l['id'])['firstAcceptance']
                st = 'red' if fl else ('amber' if ta is not None and ta < x.C['tender']['bad'] else 'green')
                if fl: why.append(fl[0]['title'])
                if ta is not None: why.append(f'First-tender acceptance {pct(ta)}')
            elif w['id'] == 'hormuz':
                st = 'red' if red else 'amber'
                why.append(f'Cockpit standard {x.std(l["id"])["ocean"]} plus or minus {x.std(l["id"])["oceanSd"]} days')
                if red: why.append(f'{len(red)} open {"order" if len(red) == 1 else "orders"} red: {", ".join(red)}')
            else:
                ws, we = s, e
                bk = [b for b in x.db['bills'] if b['lane'] == l['id'] and ws <= od(b['etd_planned']) <= we]
                st = 'amber' if (bk or state == 'active') else ('green' if state == 'later' else 'amber')
                why.append(f'{len(bk)} {"booking sails" if len(bk) == 1 else "bookings sail"} inside the window' if w['id'] == 'cny' else 'Plan alternate port and pre-pull before the window')
            lanes.append(dict(lane=l['id'], status=st, red=red, why=why))
        out.append(dict(id=w['id'], name=w['name'], start=w['start'], end=w['end'], state=state, note=w['note'], lanes=lanes))
    gates = []
    for l in x.db['lanes']:
        if l['status'] != 'proposed': continue
        g = dict(l['launch'] or {})
        notes = g.pop('notes', {})
        prods = [x.prod[p] for p in l['products']]
        g['product_master'] = all(p['hts'] and p['tsca_cert'] and (p['un'] is None or (p['hazmat_class'] and p['pg'])) for p in prods)
        checks = [dict(check=k, ok=bool(g.get(k)), note=notes.get(k)) for k in x.C['launchGate']]
        gates.append(dict(lane=l['id'], name=l['name'], pass_=all(c['ok'] for c in checks), passing=sum(1 for c in checks if c['ok']),
                          of=len(checks), checks=checks))
    return dict(windows=out, launch=gates)


# ---------------------------------------------------------------- shipment board (12-step state machine)
def board(x, c):
    bl = x.bl[c['bl']]; lid = bl['lane']; st = x.std(lid); L = x.C['lifecycle']['stepLimits']
    cur = None
    for s in STEPS:      # the current step is the last one before the first step with no actual (an empty back early does not close a shipment that is not delivered)
        if not x.act(c['id'], s): break
        cur = s
    if cur is None: return dict(container=c['id'], step=None, stuck=False)
    i = STEPS.index(cur)
    if i == len(STEPS) - 1: return dict(container=c['id'], step=cur, seq=i + 1, next=None, daysInStep=None, limit=None, stuck=False)
    nxt = STEPS[i + 1]
    lim = L[nxt]
    if lim == 'ocean': lim = st['ocean']
    elif lim == 'drayTransit': lim = st['drayTransit']
    elif lim == 'linehaul': lim = (x.C['lifecycle']['pickupDays'] + st['linehaul']) if bl['kind'] == 'direct' else 0
    days = x.today - od(x.act(c['id'], cur))
    return dict(container=c['id'], step=cur, seq=i + 1, next=nxt, daysInStep=days, limit=lim, stuck=days > lim)


# ---------------------------------------------------------------- map rollups (lanes map)
# 14 of 18 lanes have under 8 deliveries in the window, so a map coloured by lane is mostly grey. The map draws two
# rollups instead: ocean lanes (origin port to US port) and inland legs (US port to demand node). Each is scored with the
# same section 9 formula over the union of its member lanes, with the same under-8-deliveries rule.
def short_code(s):
    if s['kind'] in ('origin_port', 'us_port'): return s['code'][2:]
    if s['kind'] == '3pl': return '3PL-' + s['id'][2:]
    return s['id']

def node_code(x, n):
    """Chip code of a demand node: its seed code (DLT for Dalton, whose id is ATL), else its id, or PLT when the id equals a US port code
    (the Houston plants), so no chip reads HOU->HOU."""
    if n.get('code'): return n['code']
    return 'PLT' if any(s['kind'] == 'us_port' and s['code'][2:] == n['id'] for s in x.db['sites']) else n['id']

def places(x):
    """Every map endpoint with coordinates and a chip code: sites, plus demand nodes at the mean of their plant sites."""
    out = {}
    for s in x.db['sites']:
        out[s['id']] = dict(id=s['id'], kind=s['kind'], name=s['name'], city=s['city'], region=s['region'], short=short_code(s), lat=s['lat'], lng=s['lng'])
    for n in x.db['nodes']:
        ss = [x.site[i] for i in n['sites']]
        out[n['id']] = dict(id=n['id'], kind='node', name=n['name'], city=n['name'], region=ss[0]['region'], short=node_code(x, n),
                            lat=r4(sum(s['lat'] for s in ss) / len(ss)), lng=r4(sum(s['lng'] for s in ss) / len(ss)), sites=n['sites'])
    return out

def row_lane(x, r):
    """The lane a Today row belongs to: BL, order and invoice rows by their own lane, a carrier_lane flag by its lane.
    A cause flag (keyed by counterparty) can span lanes and is not attributed."""
    kind, _, rid = r['subject'].partition(':')
    if kind == 'bl': return x.bl[rid]['lane']
    if kind == 'order': return x.order[rid]['lane']
    if kind == 'inv': return x.inv[rid]['lane']
    if kind == 'flag': return next((f['lane'] for f in flags(x) if f['key'] == rid), None)
    return None

def rollup(x, key, frm, to, lids, T, P, via=None, inland=False):
    """usdAtRisk sums Today's atRisk parts on the member lanes, so an order counts once. Origin-side rows (ISF, document gate)
    attach to ocean lanes only."""
    h = health_group(x, lids)
    water = [c['id'] for b in x.db['bills'] if b['lane'] in lids for c in x.conts_by_bl.get(b['id'], [])
             if x.act(c['id'], 'sailed') and not x.act(c['id'], 'discharged')]
    rows = [r for r in T['queue'] if row_lane(x, r) in lids and not (inland and r['kind'] in ORIGIN_KINDS)]
    risk = sum(p['usd'] for p in T['atRisk'] if p['lane'] in lids and not (inland and p['rowKind'] in ORIGIN_KINDS))
    w = rows[0] if rows else None
    crit = sum(1 for r in rows if r['tier'] == 1 or r.get('escalation') == 'L3')     # an open tier 1 row or an L3 escalation draws the line red
    pt = lambda i: dict(id=i, short=P[i]['short'], name=P[i]['name'], lat=P[i]['lat'], lng=P[i]['lng'])
    return dict(key=key, **{'from': pt(frm)}, to=pt(to), via=[pt(v) for v in (via or [])], lanes=list(lids),
                status='live' if any(x.lane[l]['status'] == 'live' for l in lids) else 'proposed',
                health=h, onWater=len(water), containersOnWater=sorted(water), usdAtRisk=r2(risk), exceptions=len(rows), critical=crit,
                worst=dict(rank=w['rank'], tier=w['tier'], kind=w['kind'], subject=w['subject'], title=w['title'], stake=w['stake'],
                           stakeKind=w['stakeKind'], escalation=w.get('escalation'), top=w['subject'] in T['top']) if w else None,
                info=dict(f='Rollup of ' + str(len(lids)) + (' lane' if len(lids) == 1 else ' lanes') + '; health uses the section 9 formula over their combined deliveries, containers, BLs, tenders and invoices',
                          inputs=dict(lanes=list(lids)), calc=f'{h["deliveries"]} deliveries = ' + ' + '.join(f'{l} {lane_health(x, l)["deliveries"]}' for l in lids)))

def map_rollups(x, T):
    P = places(x); ocean, inland = {}, {}
    for l in x.db['lanes']:
        ocean.setdefault((l['origin'], l['port']), []).append(l['id'])
        inland.setdefault((l['port'], l['node']), []).append(l['id'])
    oc = {f'{a}-{b}': rollup(x, f'{a}-{b}', a, b, ids, T, P) for (a, b), ids in ocean.items()}
    il = {}
    for (a, b), ids in inland.items():
        tpl = []
        for i in ids:
            if x.lane[i]['devan_site'] not in tpl: tpl.append(x.lane[i]['devan_site'])
        il[f'{a}-{b}'] = rollup(x, f'{a}-{b}', a, b, ids, T, P, via=tpl, inland=True)
    return P, oc, il


# ---------------------------------------------------------------- run
def run(db, cfg, now):
    x = Ctx(db, cfg, now)
    lanes = {}
    for l in db['lanes']:
        lanes[l['id']] = dict(health=lane_health(x, l['id']), tenders=tender_lane(x, l['id']), lastMile=lastmile_lane(x, l['id']))
    conts = {c['id']: dict(clocks=clocks(x, c), board=board(x, c)) for c in db['containers']}
    bls = {b['id']: dict(gate=gate(x, b['id']), isf=isf(x, b['id'])) for b in db['bills']}
    orders = {o['id']: order_view(x, o['id']) for o in db['orders']}
    holds = [hold_view(x, h) for h in x.holds]
    inv = {v['id']: audit(x, v) for v in db['invoices']}
    alerts = {l['id']: a for l in db['truck_legs'] for a in [leg_alerts(x, l)] if a}
    T = today(x)
    sites, ocean, inland = map_rollups(x, T)
    return dict(asOf=db['meta']['seed_as_of'], now=now, lanes=lanes, containers=conts, bills=bls, orders=orders, holds=holds,
                invoices=inv, review=sorted(k for k, v in inv.items() if v['review']), dispute=sorted(k for k, v in inv.items() if v['dispute']),
                legAlerts=alerts, flags=flags(x),
                rca=rca(x), today=T, readiness=readiness(x), sites=sites, oceanLanes=ocean, inlandLegs=inland)


def load():
    db = json.load(open(os.path.join(HERE, '..', 'web', 'data', 'seed', 'db.seed.json')))
    cfg = json.load(open(os.path.join(HERE, 'config.json')))
    return db, cfg

if __name__ == '__main__':
    db, cfg = load()
    out = run(db, cfg, db['meta']['now'])
    json.dump(out, open(os.path.join(HERE, 'acceptance.json'), 'w'), indent=1, sort_keys=True)
    t = out['today']
    print('tiles', t['tiles'])
    for sid in t['top']:
        r = next(r for r in t['queue'] if r['subject'] == sid)
        print(f' T{r["tier"]} {r["kind"]:13s} {r["stake"]:>11} {r["title"][:95]}', '(kept)' if r.get('keptSlot') else '', r['also'] or '')
    print('queue by tier', {k: sum(1 for r in t['queue'] if r['tier'] == k) for k in (1, 2, 3, 4)})
    for k, v in out['lanes'].items():
        h = v['health']; print(k, h['deliveries'], h['score'], h['band'], h['label'], {p: q['value'] for p, q in h['parts'].items()})
    print('flags', [(f['title'], f['redOrders']) for f in out['flags']])
    for name in ('oceanLanes', 'inlandLegs'):
        for k, v in out[name].items():
            h = v['health']; print(name[:5], k, v['lanes'], h['deliveries'], h['score'], h['band'], 'water', v['onWater'], 'risk', v['usdAtRisk'], 'exc', v['exceptions'], v['worst'] and v['worst']['kind'])
    r = out['rca']; print('rca', r['delivered'], r['onTime'], r['otd'], [(b['leg'], b['late'], b['share']) for b in r['bars'] if b['late']], r['topCauses'], r['usdByFault'])
