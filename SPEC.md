# Mstack US Shipment Ops Cockpit: data contract and formulas

Source of truth: `docs/BLUEPRINT.md` (sections 2 to 4, 6, 7, 9, 10). Research behind it: `docs/gaps-company.md` (GC), `docs/gaps-benchmarks.md` (GB).
Reference implementation: `reference/engine_reference.py`. Expected output: `reference/acceptance.json`. Checks: `reference/check.py`.
Seed: `web/data/seed/db.seed.json`, built by `reference/gen.py`. Thresholds: `reference/config.json` (the TS app loads the same file).

Tags, as in the blueprint: **FACT** (sourced), **INFERENCE** (reasoned from facts), **HYPOTHESIS** (to test), **ASSUMPTION** (a default, editable in Settings).
All demo data is fictional. Ports and city coordinates are real; every company, person, BL, container, vessel and number is invented.

---

## 1. Conventions (the TS port must follow these exactly)

| Topic | Rule |
|---|---|
| Clock | The engine is `run(db, config, now)`. `now` is an ISO string `YYYY-MM-DDTHH:MM`. Default `now = meta.now = "2026-12-28T12:00"` (`seed_as_of` at noon). The engine never reads the system clock. |
| Time strings | Datetimes are `YYYY-MM-DDTHH:MM`, naive, no zone (treat as UTC when parsing: `Date.parse(s + ':00Z')`). Dates are `YYYY-MM-DD`. Comparing two datetime strings as strings is valid. |
| Days | A day count is the difference of calendar-date ordinals: `od(s) = date(s[:10]).toordinal()`. `today = od(now)`. |
| Hours | `hours(a, b) = (parse(a) - parse(b)) / 3.6e6` (ms). |
| Window | 28 days ending today: `w0 = today - 27`, `in_win(o) = w0 <= o <= today`. |
| Missing data | A value that cannot be computed is `null`, never 0. A lane under 8 deliveries has `score: null`, `label: "Not enough data"`. |
| Rounding | Python `round()` everywhere (banker's rounding on the exact binary value). TS uses `pyRound(x, nd)` (copy it from `firstclub-ops/web/src/lib/engine/core.ts`). Dollars 2 dp, ratios 4 dp, hours 2 dp. Slack and day counts are integers. Predicted delivery = `ceil` of a float day ordinal. |
| Sorting | Every list sort has an explicit, total key (see each section). Never rely on object key order. |
| Summing | The reference shadows `sum()` with a plain left-to-right fold (Python 3.12+ `sum()` compensates float rounding; JS does not), so TS `sum()` matches to the last bit. Numbers from the data inside text use `num()` (no `.0`), since JSON cannot carry 2 vs 2.0 into JS. |
| Money text | `money(x) = '$' + pyRound(x, 2)` with en-US thousands separators and exactly 2 decimals, e.g. `$1,200.00`. Percent text: `pyRound(x * 100, 1).toFixed(1) + '%'`. One-decimal hours: `pyRound(h, 1).toFixed(1)`. Round first, then format, so JS `toFixed` never meets a tie. |
| (i) text | Every computed object carries `info: {f, inputs, calc}`: formula, the inputs used, and the arithmetic as a string. Numbers must match `acceptance.json` exactly; `info` strings should match too (check 8 compares them in Python). |

---

## 2. Entities and tables

The seed is one JSON object. Every table is an array of plain objects (no columnar packing; the data is under 1 MB).
`meta = {seed_as_of: "2026-12-28", now: "2026-12-28T12:00", from: "2026-08-31", isDemo: true, seed: 20261228, company, note, stories}`.
`meta.stories` indexes the 7 demo stories by id (s1 to s7) with their BL, order, container, leg and invoice ids.
Runtime tables, empty in the seed: `issues`, `flags`, `outbox`, `activity`, `windows` (arrays) and `settings` (object of config overrides).

**Entity.** A container (20ft dry `20DV`, or `ISO` tank) sits under a BL (`bills`). A BL is either `direct` (its containers serve one customer order) or `stock` (its containers fill a 3PL). Every order is delivered by one or more truck legs. A direct order's legs each carry one container (`truck_legs.container`); a stock order's legs ship from 3PL stock (`container: null`). Health is scored per **lane** = origin port to US port to demand node.

### sites (32)
| field | type | notes |
|---|---|---|
| id | string | `INNSA` style port code for ports; `W-HOU` for 3PLs; `P01` for plant zones |
| kind | `origin_port` \| `us_port` \| `3pl` \| `plant` | 6 origin ports, 5 US ports, 6 3PL sites, 15 plant zones |
| name, city | string | |
| region | string | country code for origin ports, US state otherwise |
| code | string \| null | UN/LOCODE for ports |
| lat, lng | number | real coordinates (ports and cities) |
| vendor | string \| null | 3PL operator (vendor id) |
| stock | array of `{product, kg, note}` | on-hand snapshot at seed_as_of, used for the "ship from stock" prompt |

### nodes (8)
`{id, name, sites[]}`: demand regions `HOU` Ship Channel plants (Pasadena, Channelview, Baytown, Deer Park; chip code PLT), `MID` Midland (Permian), `CHI` Chicago, `BTR` Baton Rouge, `STK` Stockton, `CLE` Cleveland, `NJ` New Jersey, `ATL` Dalton (chip code DLT). Each node carries `code`, the map chip code (`PLT` for the Houston plants, `DLT` for Dalton, else the id).

### customers (24)
`{id, name, node, site, priority ('A'|'B'|'C'), dock_open 'HH:MM', dock_close 'HH:MM', contact}`.

### lanes (18)
| field | type | notes |
|---|---|---|
| id | string | `L01` to `L18` |
| name | string | e.g. `Shanghai to Houston to Midland` |
| origin, port | string | site ids |
| node | string | node id |
| devan_site | string | 3PL where containers are devanned and where stock orders ship from |
| products | string[] | product ids that move on the lane |
| status | `live` \| `proposed` | L18 Mundra to Savannah to Dalton is proposed |
| launch | object \| null | launch-gate answers for a proposed lane: booleans per check plus `notes{check: text}` |

Leg standards per lane (ocean days and SD, dray transit, FTL/bulk linehaul, LTL transit) live in `config.laneStd`, not in this table.

### vendors (18)
`{id, name, type, scac, hazmat_classes[], region, contact}`. Types: `ocean_carrier` (V01 to V04), `forwarder` (V05, V06), `broker` (V07), `dray` (V08, V09), `3pl` (V10 to V13), `bulk` (V14 Lonestar Tank Lines, V15 Pecos Bulk Transport), `ftl` (V16, V17), `ltl` (V18).

### products (22)
`{id, name, un (string|null), hazmat_class (string|null), pg (string|null), tsca_cert ('positive'|'negative'), hts, pack ('drum'|'ibc'|'iso'), equipment ('20DV'|'ISO'), usd_per_kg, origin}`. This is the product master the document gate checks against. Drum = 200 kg, 80 per 20DV; IBC = 1,000 kg, 18 per 20DV; ISO tank = 20,000 kg.

### orders (210)
`{id 'SO-1xxxx', customer, product, lane, source ('direct'|'stock'), bl (string|null), qty_kg, value_usd, created_at (date), promise (date)}`.

### bills (70)
| field | type | notes |
|---|---|---|
| id | string | BL number, carrier SCAC prefix |
| lane, carrier, forwarder, broker | string | ids |
| shipper | string | fictional supplier name |
| product | string | one product per BL |
| containers | number | count |
| kind | `direct` \| `stock` | |
| order | string \| null | the direct order |
| vessel, voyage | string | fictional |
| booked_at | datetime | PO / booking |
| etd_planned | date | |
| load_at | datetime | loading on board at origin (the ISF clock) |
| atd | datetime \| null | actual departure |
| booked_transit | number | days the booking (and the promise) was planned on |
| eta_planned | date | `etd_planned + booked_transit` |
| eta_current | date | the carrier's latest ETA as of now |
| ata | datetime \| null | actual arrival (discharge) |
| isf_filed_at | datetime \| null | |
| free_days_bl | number \| null | free days printed on the BL; shown for reference. The engine uses Settings (config), never this field |

### containers (164)
`{id, bl, type ('20DV'|'ISO'), packing, kg, devan_site, dray_vendor, dray_appt_at (datetime|null)}`.

### milestones (1,968 = 164 x 12)
`{container, step, seq (1..12), planned (date), actual (datetime|null)}`. Steps in order:
`booked, cargo_ready, gate_in, sailed, discharged, released, gate_out, at_3pl, devanned, delivered, pod, empty_returned` (seq 1 to 12). The empty coming back is the last step, so a container is closed only when its detention clock has stopped.
For a stock container `delivered` and `pod` = `devanned` (received into stock with a warehouse receipt). For a direct container they are the latest `delivered_at` / `pod_at` of its legs. An actual never exists after a missing earlier container-track actual; `delivered`/`pod` come from the truck legs and neither gate nor close the container track (an empty can be back before the plant delivery).

### documents (490 = 70 x 7)
`{id, bl, type, received_at (datetime|null), status ('ok'|'defect'|'pending'), defect (string|null), defect_at, fixed_at, fields}`.
Types: `isf, ci_pl, coa, sds, dg_decl, tsca_cert, hts`. `fields` holds what the document says: `dg_decl {un, cls, pg}`, `tsca_cert {cert_type}`, `hts {code}`. The engine derives pass/fail from these, not from `status`.

### holds (8)
`{id, bl, containers[], type ('xray'|'intensive'|'tsca'|'docs'), opened_at, last_update_at, released_at (null = open), reason, fee_usd}`.

### truck_legs (228)
| field | type | notes |
|---|---|---|
| id, order | string | |
| container | string \| null | null = ships from 3PL stock |
| from_site, to_site | string | 3PL site to plant site |
| mode | `FTL` \| `LTL` \| `bulk` | |
| carrier | string \| null | the carrier that accepted; null = not covered |
| quote_usd | number | agreed rate |
| need_pickup | date | when the load must leave to make the promise |
| pickup_planned_at, pickup_at | datetime \| null | |
| appt_at, appt_confirmed_at | datetime \| null | delivery appointment and when it was confirmed |
| arrived_at, delivered_at | datetime \| null | at the customer dock, and unloaded |
| refused | boolean | first attempt turned away; delivered next day |
| pod_at | datetime \| null | |
| osd, osd_note, claim_usd | string \| null, string \| null, number \| null | OS&D on the POD |

### tenders (254)
`{id, leg, seq, carrier, sent_at, response ('accepted'|'rejected'|null), responded_at, minutes, pickup_offered (date|null)}`. `null` response = no answer.

### invoices (324)
`{id, vendor, kind ('dray'|'linehaul'), ref_kind ('container'|'leg'), ref, lane, issued_at, quote_usd, invoiced_usd, lines[{code, qty, rate, amount, desc}], status ('open'|'disputed'|'paid'|'credited'), resolved_at}`. `invoiced_usd = sum(lines.amount)`. Line `base` is the linehaul or dray rate; every other code is an accessorial.

### messages (447)
`{id, at, from_name, from_org, role ('ocean_carrier'|'forwarder'|'broker'|'dray'|'3pl'|'truck_carrier'|'customer'), vendor, customer, subject, body, label, refs{bl?, container?, order?, leg?, invoice?}}`.
English emails. `label` is the generator's ground truth (arrival_notice, eta_change, customs_release, hold_notice, hold_update, hold_release, gate_out, devan_receipt, detention_notice, empty_return, tender_rejected, tender_accepted, pickup_late, appointment, pod, osd, dock_refused, customer_query, invoice, booking, isf_late). The app may classify with rules or a model; `label` lets it test itself.

### Seed volumes and rates (blueprint s7)

| Item | Seed | Basis |
|---|---|---|
| Containers | 164: 149 discharge inside 31 Aug to 28 Dec (about 37 a month), the rest are at sea; 60 of 70 BLs (86%) via Houston | ASSUMPTION 40 a month, 80% Houston (s7) |
| BLs, orders, legs, tenders, invoices, emails, holds | 70, 210, 228, 254, 324, 447, 8 | s7 table (invoices 324 vs 380: only dray and linehaul are invoiced; D&D comes from M2) |
| Vessel late | 50% of sailings; when late, max(1, round(exponential with mean 6.3 d)), capped at 18 d; Jebel Ali transit drawn from 48 plus or minus 7 d against a 38 d booking | GB Sea-Intel |
| Customs exam | 4% of containers; X-ray 2 to 3 d, intensive 5 to 7 d | HYPOTHESIS rate, FACT durations |
| TSCA hold | 0.7% of BLs, 3 to 5 d | HYPOTHESIS |
| Tender rejection | 15% per FTL or bulk tender, 3% LTL (ASSUMPTION), 3% no response | GB 15.9% national |
| Dock wait over 2 h | 35% of stops, 2.1 to 4.2 h | GB seed table |
| POD | 80% within 20 h, 17.5% at 25 to 72 h, 2.5% missing | ASSUMPTION |
| OS&D | 2.5% of LTL, 0.4% of FTL and bulk | GB 1.24% damaged, raised for drums |
| Stock order dates | ramp toward December (triangular); every Shanghai to Midland BL is a stock BL and random L04 stock orders dated 3 to 22 Dec move back 20 days, so only the story touches that week | ASSUMPTION: a growing business |

---

## 3. Lifecycle steps and day limits

Container state machine (Shipments board, 12 columns). Current step = the last step before the first step with no actual (an empty back before the plant delivery does not close the shipment). Closed = step 12, empty returned. Stuck = `today - od(actual(current)) > limit(next step)`.

| Next step | Limit (days in the current step) | Tag |
|---|---|---|
| cargo_ready | 14 from booking | ASSUMPTION (s2: 14d from PO) |
| gate_in | 3 | ASSUMPTION |
| sailed | 2 | FACT (cut-off 1 to 2 d before sailing) |
| discharged | lane ocean standard | per lane, see config |
| released | 2 | HYPOTHESIS (1 to 2 d pre-filed) |
| gate_out | 1 | ASSUMPTION (dray out before carrier LFD) |
| at_3pl | lane dray transit (0 local, 2 Houston to Chicago, 1 LA to Stockton) | ASSUMPTION |
| devanned | 2 | ASSUMPTION (s2) |
| delivered | direct: pickup 1 + linehaul; stock: 0 | INFERENCE (HOS) |
| pod | 1 | ASSUMPTION (POD within 24 h) |
| empty_returned | 2 | ASSUMPTION (detention free time is the money clock, M2) |

Order chain legs (M5 and M9), in order. `plan` is what the promise was built on; `exp` is what the cockpit expects for an unfinished leg.

| Leg | From to | plan | exp (unfinished) |
|---|---|---|---|
| origin | order created to cargo_ready | 14 | 14 |
| export | cargo_ready to sailed | 4 | 4 |
| ocean | sailed to discharged | `bill.booked_transit` | `laneStd.ocean`, plus `0.534 x 6.34 = 3.38556` while at sea; floored by `eta_current` |
| customs | discharged to released | 2 | 2; floored by `opened + holdDelay[type]` when a hold is open |
| dray | released to at_3pl | 1 + dray transit | same |
| devan | at_3pl to devanned | 2 | 2 |
| pickup | direct: devanned to pickup (plan 1); stock: created to pickup (plan `stockLeadDays[mode]`: FTL 2, LTL 2, bulk 7) | | floored by `pickup_planned_at` when covered, or by `today + lead` when no carrier accepted (bulk 7, FTL 1, LTL 1) |
| linehaul | pickup to arrived | `laneStd.linehaul` (FTL, bulk) or `laneStd.ltl` | same |
| dock | arrived to delivered | 0 | 0 |

Direct orders use all nine legs; stock orders use pickup, linehaul, dock. A direct order's promise in the seed = planned delivery + 3 to 9 days; a stock order's = need_pickup + linehaul + 0 to 3 days.

---

## 4. Modules

### M2. Free-time clocks (per container)
Only after discharge (`dis = od(actual discharged)`), else all clocks `null`. `end = od(gate_out)` if gated out, else `today` (or a projected gate-out for M4).
- **Terminal.** `free = 10` if the container has an `xray` or `intensive` hold, else `7` (FACT, PHA Tariff 15). `lfd = dis + free`. `days = end - dis`, `charged = max(0, days - free)`. `amount = charged x 35.79 + max(0, charged - 7) x 48.53` (dwell fee from charged day 8 stacks on top, ASSUMPTION; FACT rates). Applied at every port (ASSUMPTION: only the Houston tariff was sourced).
- **Carrier demurrage.** Tariff group `tank` for ISO, else `dry`. `free = carrierOverrides[carrier].dem[group]` if set, else `carrierDem[group].freeDays` (dry 4, tank 2). `lfd = dis + free`. `charged = max(0, end - dis - free)`. Tiered: the first `bands[0]` = 4 charged days at `rates[0]`, the next `bands[1]` = 5 at `rates[1]`, the rest at `rates[2]` (dry $300 / $345 / $395, tank $440 / $540 / $590, FACT Maersk 2026). Tiers count from the end of free time, so with 4 free days they are days 5 to 8, 9 to 13, 14+ exactly as Maersk publishes. `freeDay = today - dis` (story 1: "free day 3 of 4"; past free time the pages say "2 free days ended 26 Dec, 2 days charged" from `lfd` and `charged`), `daysToLfd = lfd - today` (null once out). Tank rates assume the tank is on carrier equipment; a shipper-owned tank (SOC) pays the lessor's per diem instead, which the cockpit does not model.
- **Detention.** After gate-out `go`: `free` from `detention[group]` (dry 4, tank 3), `lfd = go + free`, `end = od(empty_returned)` or today, `charged = max(0, end - go - free)`, same tier rule (dry $210 / $260 / $290 FACT, tank $515 / $640 / $715 FACT, grid unclear). Day bands copied from demurrage (ASSUMPTION).
- **Total** = terminal + carrier + detention.
- **Burn per day.** Not out: `nd = max(today, carrier lfd) + 1`; `burn = carrier rate on charged day (nd - dis - free) + terminal rate if nd - dis - terminal free > 0` (plus the dwell fee from terminal charged day 8). This is "the $ per day once LFD passes" while inside free time, and the current daily rate after it. Out, not back: detention rate on the day after `max(today, detention lfd)`. Returned: null.
- **Alert.** Carrier `0 <= daysToLfd <= 1`, not out, no `dray_appt_at` on or before the LFD, and **not on an open hold**: tier 3 `lfd_soon` with $/day. Title: no appointment on any of the BL's alerting containers reads "Carrier free time ends today, no dray on or before the LFD: BL ..."; when every one has an appointment after the LFD it names it and the cost of keeping it: "Dray booked 29 Dec 08:41, a day after the 28 Dec LFD: pull it to today or pay $300" (cost = M2 total with the appointment day as gate-out, minus the total today). A held container cannot be pulled, so it never gets a dray instruction: its free time sits on the hold row (`heldNote`: "On TSCA hold: carrier LFD 29 Dec will pass before release (projected 30 Dec). $2,400 projected. Broker files the corrected positive TSCA certification in ACE today; ask about release under bond (19 CFR 12.123(b)). A free-time extension is a long shot when the paperwork is ours"). Exam holds keep "Ask the carrier for a free-time extension".

### M3. Pre-arrival document gate (per BL)
`gateDate = od(eta_current) - 5`. A document passes at time `t` when:
- `isf`: `isf_filed_at <= t` and `load_at - isf_filed_at >= 48 h` (the cockpit buffer; FACT rule is 24 h). The failing text says which: under 24 h "ISF filed 18.0 h before load: broke CBP's 24-hour rule ($5,000 exposure)"; 24 to 48 h "ISF filed 30.0 h before load, under the 48 h buffer".
- others: `received_at <= t`; for `dg_decl` (when the product has a UN number) `fields.un/cls/pg` equal the product master; for `tsca_cert` `fields.cert_type == product.tsca_cert`; for `hts` `fields.code == product.hts`; and no open defect (`defect_at <= t` and `fixed_at` null or `> t`).
`passing` = count of the 7; `readiness = passing / 7`; status green 7, amber 6, red 5 or fewer (ASSUMPTION). Reported `now` (at `now`) and `atGate` (at `gateDate` 23:59, only once today >= gateDate).
`fixableGaps` = failing types except an ISF that was filed (an ISF that missed only the 48 h buffer cannot be fixed; it still counts against the gate metric). `readyForClearance = no fixable gaps`.
**ISF check:** `hoursBefore = hours(load_at, isf_filed_at)`; `violation = hoursBefore < 24`; `exposure = $5,000` when violated (FACT).

### M4. Customs hold tracker
Open hold: `ageHours = hours(now, opened_at)`; level `L3` if > 48 h (ASSUMPTION; the FACT behind it: 19 CFR 12.122, CBP holds TSCA cargo 48 h, then EPA), `L2` if > 24 h, else `L1`. Expected delay days: X-ray 2.5, intensive 6 (FACT ranges), TSCA 4 (HYPOTHESIS 3 to 5), docs 2 (ASSUMPTION).
`projectedRelease = max(ceil(od(opened_at) + delay), today)`; `projectedGateOut = projectedRelease + 1` (dray days); `ddProjected = sum over held containers of M2 total with end = projectedGateOut`.

### M5. ETA-drift slack engine (per order)
For each leg of the order build the chain (section 3). Walking legs in order with `cur` = previous end (start = `od(created_at)`):
`end = actual end ordinal` if the leg's end milestone has an actual, else `end = max(cur + exp, floors..., today)` (an unfinished leg cannot end before today).
`predicted = ceil(end of dock leg)` of the **critical leg** (the truck leg with the latest end; tie: lowest leg id). `slack = od(promise) - predicted` (integer days).
Bands: red `slack < 0`, amber `0 <= slack <= 2`, green above (ASSUMPTION). Escalation: L2 when `slack < 0`, L3 when `slack <= -3` (ASSUMPTION), L1 for amber.
**Cause leg (open order)** = the leg with the biggest overrun, `overrun = (end - start) - plan` (tie: earlier leg); none if no overrun is positive.
Delivered order: `delivered = predicted` (all actuals), `onTime = delivered <= promise`.

### M6. Tender and pickup monitor
Per lane, 28 days: `firstAcceptance = legs whose first tender (seq 1) was sent in the window and accepted / legs whose first tender was sent in the window`. Good 90%, bad 80% (ASSUMPTION near the 87.98% market figure).
Alerts per leg not yet picked up and order not delivered: `no_response` (latest tender unanswered > 2 h, nothing accepted), `rejections` (2 or more rejected, nothing accepted), `bulk_not_booked` (bulk, nothing accepted, `today >= need_pickup - 7`), `pickup_late` (accepted, `now > pickup_planned_at + 2 h`, no pickup). Each alert lists backup carriers not yet tried (bulk V14, V15; FTL V16, V17; LTL V18, V17) and the spot estimate `config.spot[node]` (Midland $2,100, Chicago $4,000, INFERENCE) or null.

### M7. Appointment, POD and OS&D (per lane, legs delivered in the window)
`apptConfirmed = legs with appt_at whose appt_confirmed_at <= appt_at - 48 h / legs with appt_at`. `dockOver2h` = legs (not refused) with `hours(delivered_at, arrived_at) > 2`; `dockUsd = sum(ceil((wait - 2) x 2) / 2 x $75)`. `pod24 = POD within 24 h / legs delivered more than 24 h ago`. `claims = legs with osd / delivered legs` (good 0.35%, FACT).
Alerts: appointment within 48 h, carrier booked, not confirmed (`appt`; tier 4, or tier 3 once it is due inside `lifecycle.apptUrgentHours` = 24 h); delivered > 24 h, no POD (`pod`); OS&D in the window (`osd`, claim task).

### M8. Freight audit
Per invoice: `variance = (invoiced - quote) / quote`; `accessorialShare = sum(non-base lines) / invoiced`.
Line check against `config.audit.rateCard` (Rhenus 2026, FACT): a non-base line is unapproved when its code is not on the card, its rate differs from the card by more than $0.005, or (for `detention_hr` on a leg) the billed hours exceed `ceil((dock wait - 2) x 2) / 2`.
`flagged = variance > 5% or any unapproved line` (blueprint rule). `review = flagged and status open/disputed` (Freight audit screen). `dispute = any unapproved line and status open/disputed` (the dispute queue: money to claim back, Today tier 4).
Lane variance (health part) = `sum(invoiced - quote) / sum(quote)` over invoices issued in the window.

### M9. Weekly RCA waterfall
Population: orders delivered in the window. For each late order walk the critical leg's chain: `buffer = promise - (start + sum(plan))`; `cum += overrun` leg by leg; **cause = the first leg where `cum > buffer`** (the leg whose overrun used up the remaining slack).
Cause code and fault (`config.fault`): origin `cargo_late` vendor; export `cutoff_missed` vendor; ocean `wrong_standard` Mstack if `booked_transit < laneStd.ocean - 5`, else `vessel_late` external; customs by hold type (`exam` external, `tsca` Mstack, `docs` Mstack) or `broker_slow` vendor; dray `dray_late` vendor; devan `devan_slow` vendor; pickup `tender_rejected` vendor if any tender was rejected, else `pickup_late` vendor; linehaul `transit_late` vendor; dock `dock_refused` external.
Waterfall: `otdBp = round(onTime x 10000 / n)`; bars per leg in leg order = late count, converted to basis points by **largest remainder** so `sum(barsBp) = 10000 - otdBp` exactly (ties: larger remainder first, then earlier leg). `otd = otdBp / 10000`. Top 3 causes by count, then value, then code. Four 7-day buckets ending today are reported as `weeks`.
**$ by fault** (window): every cost line carries its own fault: demurrage per container discharged in the window (fault from the port: hold type, else `broker_slow` if release took more than 2 days, else `dray_late` if gate-out took more than 1 day after release, else `demurrage_unplanned` Mstack); detention (vendor); dock detention $ (external); ISF exposure for loads in the window (Mstack); unapproved invoice lines (vendor). **ISF exposure is not money lost**: it could be charged and has not been, so it sits in `exposure[]` / `usdExposure` (fault Mstack), outside `usdByFault`.

### Patterns and systemic flags
Events in the window (time `at <= now`): tender rejected, tender with no response, pickup more than 2 h late, OS&D, reclass charge (rule `carrier_lane`, keyed carrier + lane); dock wait over 2 h (keyed customer), hold opened (keyed shipper for TSCA, broker otherwise; a TSCA hold is still Mstack fault, because certification is the importer of record's duty, and the flag says so), empty returned after free time (keyed 3PL), pulled after carrier LFD (keyed dray vendor), document defect (keyed shipper) (rule `cause`, keyed cause + counterparty).
For each key, sort events by time; for every start event take the events within 7 days (`< 7 x 24 h`); count = events (carrier_lane) or distinct shipments (cause). Keep the densest window (earliest on ties). **Flag** when count >= 3 and the window's last event is within 14 days of today (ASSUMPTION: a flag stays open 14 days). Window label = start date to start + 6.
For a carrier_lane flag made only of tender rejections, `of` = tenders sent to that carrier on that lane with sent date inside the label window ("5 of 11"). `redOrders` = member orders open with slack < 0. `stake` = their order value (`at_risk`), else the events' own $ (`lost`).

### M1. US exceptions queue (Today)
Rows, one kind per condition. Strict tiers: no row of a lower tier ranks above any row of a higher tier, whatever its $.

| Tier | Kind | Condition | Stake (kind) | Sort inside tier | SLA h |
|---|---|---|---|---|---|
| 1 | hold | open customs or TSCA hold | ddProjected (exposure) | hours left to the hard limit asc, then stake desc | 24 |
| 1 | doc_gap | today >= gateDate, fixable gaps, sailed, not discharged, today <= ETA, not released, no open hold | 2 d x carrier tier-1 rate x containers (exposure) | hours left to the hard limit asc, then stake desc | 24 |
| 2 | promise_risk | open order, slack < 0 | order value (at_risk) | slack asc (most days short first), then value desc | 24 |
| 3 | past_lfd | containers past carrier LFD, not out, not held | sum of burn (lost) | group 0, $/day desc | 4 |
| 3 | detention | out, not returned, detention `daysToLfd <= 1` | detention burn | group 0 when past free time (lost), else group 1 (exposure); $/day desc | 8 |
| 3 | lfd_soon | M2 alert (not held) | burn after LFD (exposure) | group 1, $/day desc | 4 |
| 3 | appt | M7 alert due inside 24 h | 0 | group 1, after the $ rows | 24 |
| 3 | osd | M7 OS&D in the window | claim $ (lost) | group 2 (other $), $ desc | 48 |
| 4 | tender | M6 alert | 0 | age (oldest first) | 2 |
| 4 | appt, pod | M7 alerts (appt due more than 24 h out) | 0 | age | 24, 24 |
| 4 | invoice | M8 dispute | invoiced - quote (lost) | age | 72 |
| 4 | isf_late | ISF violation, BL not yet released | $5,000 (exposure) | age | 4 |
| 1 to 4 | flag | open systemic flag | flag stake | see below | 24 |

**Hard limit (tier 1).** TSCA hold: `hoursLeft = holds.tscaLimitHours (48) - ageHours`, the point where CBP turns the cargo over to EPA (19 CFR 12.122). Other holds and document gaps: hours from now to the end of the carrier LFD (`od(carrierLfd) + 1` at 00:00), the LFD projected as `od(eta_current) + carrier free days` before discharge. Negative = passed. Rows carry `hoursLeft`.
**Late ISF is tier 4**: it is already filed and cannot be fixed now; the action is to log the exposure and fix the origin cut-off.
**Patterns are not their own tier.** Member rows of a flag = Today rows whose subject is `order:<s>` for `s` in its `shipments`. A flag with members sits in the highest tier among them, takes the best member's sort key, and **folds the member rows in** (removed from the queue, listed in `members`, their kinds in `also`, their titles in `folded`); its escalation is the highest of its own and its members'. A flag with no member row and stake > 0 sits in tier 3 group 2 (other $); with no $, tier 4 by its last event.
Full sort key: `(tier, tier key, subject, kind)`. **Dedupe by subject** (`bl:<id>`, `order:<id>`, `inv:<id>`, `flag:<key>`) before flags fold: the first row kept, later kinds listed in `also` and `folded` (`{kind, subject, title}`). BL rows carry `clocks = {containers, terminalLfd, carrierLfd, carrierFreeDay, carrierFreeDays, carrierCharged, burnPerDay, ddToDate, gate{status at gate, date, now}}`; hold rows also `hoursLeft` and `heldNote`.
`ageHours = hours(now, openedAt)` (openedAt per kind: hold opened, ISF filed, gate date, flag last event, LFD - 1, need_pickup - 7, appt - 48 h, delivered + 24 h, issued). `overSlaHours = ageHours - slaHours`. This is the one SLA clock: Issues, Customs and the shipment page show the Today row's numbers for the same exception, and an issue type's SLA comes from `today.slaHours` of its kind. Promise rows have no openedAt in a stateless engine (age null).
**Escalation, tiers 3 and 4:** by the SLA clock, `today.escalateAt` (ASSUMPTION): `L1` when `ageHours > slaHours`, `L2` when `> 2 x slaHours`, `L3` when `> 5 x slaHours`, none inside SLA. It replaces the row's own level for every tier 3 and 4 row, patterns included. Holds (M4 levels) and orders (M5 slack levels) keep their own rules; document gaps stay L2.
**Queue order and top list:** tiers 1 to 3 in order, then **kept slots** = up to 3 tier 4 rows past SLA, oldest first (`ageHours` desc), then the rest of tier 4. `top` = the first `max(12, rows in tiers 1 to 3 + kept slots)`: kept slots never displace a tier 1 to 3 row, and when tiers 1 to 3 already fill the 12 the list grows to hold the kept slots, so the oldest SLA breaches always show above "show all" (seed: 13 rows in tiers 1 to 3 + 3 kept = top 16). Each row carries `rankWhy`: the tier rule and the sort key in words.
**$ at risk** (`atRisk[]`): each tier 1-2 row adds parts: an `at_risk` row adds one part per order (`order:<id>`, value, the order's lane; a flag adds its red orders), any other row adds its stake once (key = subject, lane = the row's lane). Parts are de-duplicated by key, so an order counts once. Tiles: `exceptions` = queue rows; `usdAtRisk` = sum of parts; `otd28` = RCA otd; `pastLfd` = containers past carrier LFD and not out (held ones included).

---

## 5. Lane health score (section 9)
Parts over the window, each `clamp((value - bad) / (good - bad), 0, 1) x 100`:

| Part | Value | Population | Weight | Good | Bad |
|---|---|---|---|---|---|
| otd | on-time share | orders on the lane delivered in the window | 30 | 95% | 85% |
| dd | mean M2 total | containers discharged in the window | 20 | $0 | $900 |
| docs | share green at the gate | BLs whose gateDate is in the window and passed | 20 | 100% | 80% |
| tender | firstAcceptance (M6) | | 15 | 90% | 80% |
| variance | lane variance (M8) | | 15 | 2% | 8% |

`score = 100 x sum(w x part) / sum(w)` over parts that have a value (a part with no data drops out and the weights renormalize). Fewer than 8 delivered orders: `score: null, band: null, label: "Not enough data"` (parts still shown with their n). Bands green 80+, amber 60+, red below.

---

## 6. Readiness and the new-lane launch gate
Window state: `active` (start <= today <= end, or no end), `past`, `upcoming` (starts within 60 days), `later`. Lanes in scope: origin windows by `origins`, port windows by `ports`, `q4` covers every live lane.
- **q4** (1 Nov 2026 to 15 Jan 2027; FACT tender rejections 15.87% on 18 Dec): lane red if a carrier_lane flag is open on it, amber if firstAcceptance < 80%, else green.
- **hormuz** (since 25 Feb 2026, open; FACT): lanes from Jebel Ali. Red if any open order on the lane has slack < 0, else amber.
- **cny** (25 Jan to 20 Feb 2027, holiday 6 Feb 2027, ASSUMPTION date to confirm): Shanghai lanes; amber if a booking sails inside the window or the window is active, green if `later`.
- **hurricane** (1 Jun to 31 Oct 2027; INFERENCE 2 to 4 closure days, no 2026 closures FACT): Houston, Savannah, Norfolk lanes; green while `later`, amber once upcoming.
**Launch gate** (proposed lanes): checks `carrier_free_days, hazmat_dray, threepl_classes, broker_tsca, product_master, backup_truck, standard_set, doc_dry_run`. `product_master` is computed: every lane product has HTS and TSCA type, and a UN number comes with class and PG. Pass = all true. L18 passes 5 of 8 in the seed.

---

## 7. The seven demo stories (injected with no random draws)
`gen.py` draws every random value first, then injects the stories and asserts the RNG state did not move. Ids are assigned after both phases.

| # | Story | Seed rows | Engine result at now |
|---|---|---|---|
| 1 | TSCA hold, Houston | BL NSOL264418201, 4 x 20DV AEEA, Nhava Sheva to Houston to Chicago, Lakeshore Coatings; discharged 25 Dec 06:30; TSCA cert says `negative`, master says `positive` (received 12 Dec); hold opened 26 Dec 09:00 | Tier 1 hold, L3 (51 h); carrier free day 3 of 4, carrier LFD 29 Dec, terminal LFD 1 Jan, $1,200/day once LFD passes; gate amber on 20 Dec; projected D&D $2,400; slack +3 |
| 2 | Q4 tender rejections | 11 bulk MEA triazine legs on L04, first tender to Lonestar Tank Lines 14 to 20 Dec; 5 rejected; 3 recovered by Pecos, 2 rejected by Pecos too | One flag "Lonestar Tank Lines rejected 5 of 11 bulk tenders, Houston to Midland, 14 Dec to 20 Dec"; exactly two orders red (slack -8 and -7: no truck, so pickup = today + 7 d bulk lead); the flag sits in tier 2 and folds both order rows, so $54,675 counts once |
| 3 | Hormuz lane | BL ACLU264930117, 2 x 20DV ATMP phosphonate, Desert Polymers FZE, booked on 38 d, sailed 2 Dec | predicted 29 Jan (2 Dec + 48 + 3.39 + 6, ceil) vs promise 20 Jan: slack -9, cause leg ocean (`wrong_standard`, Mstack), L3; Readiness Hormuz L07 red; Houston stock prompt |
| 4 | ISO tank empty late | HBXT7720416, out 7 Dec, devanned at Windy City Chem 3PL 10 Dec, returned 16 Dec | detention 9 days out - 3 free = 6 charged, 4 x $515 + 2 x $640 = $3,340; fault vendor |
| 5 | LTL reclass | acetone, 20 drums, Houston to Chicago, Gulf Arrow Freight; invoice $2,150 + reclass $312 + reweigh $75 | variance 18.00%, two unapproved lines, in the dispute queue |
| 6 | Customer at risk | BL NSOL265102936, alkyd resin for Gulfline Coatings; carrier ETA moved 25 Dec to 31 Dec | predicted 7 Jan vs promise 4 Jan: slack -3, cause ocean, L3; Houston stock prompt (48 drums) |
| 7 | ISF late | BL PCLU264655019, Busan; ISF 19 Dec 20:00, load 20 Dec 14:00 | 18.0 h before load: violation, $5,000 exposure, tier 4 (already filed: log it, fix the origin cut-off) |

---

## 8. Acceptance
`acceptance.json` = `run(db, config, "2026-12-28T12:00")`, keys sorted: `lanes{health, tenders, lastMile}`, `containers{clocks, board}`, `bills{gate, isf}`, `orders`, `holds`, `invoices`, `review`, `dispute`, `legAlerts`, `flags`, `rca`, `today{tiles, top, queue, atRisk}`, `readiness{windows, launch}`, `sites`, `oceanLanes`, `inlandLegs`.
Map rollups: `oceanLanes` keyed `origin-port` (e.g. `INNSA-USHOU`) and `inlandLegs` keyed `port-node` (e.g. `USHOU-HOU`, with the 3PLs it runs through in `via`). Each scores its member lanes together with the section 5 formula and the same under-8 rule, and carries containers on the water, `usdAtRisk` (Today `atRisk` parts on member lanes, so an order counts once; cause flags are not attributed; origin-side rows `isf_late` and `doc_gap` attach to ocean lanes only, never to inland legs), the `worst` Today row, `critical` (rows on it that are tier 1 or escalated to L3: any one draws the line red on the map whatever its health), and endpoints with lat/lng and a chip code (the node's `code`: the Houston plants read `PLT`, so no chip shows HOU to HOU; Dalton reads `DLT`). `sites` = every site plus demand nodes at the mean of their plant sites. Check 11 in `check.py` reconciles them with the lanes.
Check 1: the TS engine must reproduce every number in it. `reference/check.py` asserts blueprint checks 2 to 9 and prints PASS/FAIL (check 10 is an app check). Check 12: the $ at risk tile = distinct order values in tiers 1-2 + exposures there, and no held container gets a dray row.

## 9. Where this differs from the blueprint, and why
- Tier 2 sort: days short then $ (blueprint M1), not $ first (build prompt).
- Kept slots sit after tier 3 and never displace tiers 1 to 3; the top list grows to show them (ops review, Dec 2026).
- Tier 3 and 4 rows escalate by SLA multiple (L1 past SLA, L2 past 2x, L3 past 5x), and an unconfirmed delivery appointment due inside 24 h is tier 3 (ops review 2, Dec 2026).
- Tier 1 is compliance stops only, sorted by hours to the hard limit; patterns take the tier of their member rows (ops review, Dec 2026).
- Free days: Settings is the only source; `free_days_bl` is reference only, so check 8 (4 to 7) moves every dry clock.
- Ocean prediction is floored by the carrier's latest ETA (story 6: carrier says +6 d, more than the 3.39 d prior). ASSUMPTION.
- Dispute queue = invoices with an unapproved line. Invoices over 5% with only approved, evidenced lines go to review, not dispute (a correctly billed 2 h dock detention on a $650 local load is 24% over quote and is not a dispute).
- An ISF that missed only the 48 h buffer lowers the gate metric but does not raise a Today row (nothing left to fix); under 24 h is a tier 4 row (log the exposure, fix the origin cut-off).
- Holds: 8 in the seed vs 9 in s7 (4% exam rate plus TSCA 0.7%, only holds already opened by now). Invoices 324 vs 380 (D&D is computed, not invoiced).
- Ocean standards not in the blueprint (Mundra 33, Salalah 30, Newark 25, Shanghai to Los Angeles 15, Mundra to Savannah 30 days) are tagged INFERENCE in config.
- Ocean carriers are fictional (Northstar, Pacific Crest, Atlas, Hanse) with Maersk's published 2026 tariff applied to all of them, so no real carrier is shown with invented events.

---

## 10. Config (`reference/config.json`)

One object. The TS app loads this file; Settings stores overrides in `db.settings` (same shape, deep-merged). `_meta` in the file holds the tag and source for each key; it is listed in the table after the JSON.

```json
{
  "version": 1,
  "windowDays": 28,
  "minDeliveries": 8,
  "lifecycle": {
    "originDays": 14,
    "exportDays": 4,
    "customsDays": 2,
    "drayDays": 1,
    "devanDays": 2,
    "pickupDays": 1,
    "dockDays": 0,
    "gateOffsetDays": 5,
    "isfRuleHours": 24,
    "isfBufferHours": 48,
    "podHours": 24,
    "apptConfirmHours": 48,
    "apptUrgentHours": 24,
    "stepLimits": {
      "cargo_ready": 14,
      "gate_in": 3,
      "sailed": 2,
      "discharged": "ocean",
      "released": 2,
      "gate_out": 1,
      "at_3pl": "drayTransit",
      "devanned": 2,
      "empty_returned": 2,
      "delivered": "linehaul",
      "pod": 1
    }
  },
  "laneStd": {
    "L01": {
      "ocean": 34,
      "oceanSd": 4,
      "drayTransit": 0,
      "linehaul": 0,
      "ltl": 1
    },
    "L02": {
      "ocean": 28,
      "oceanSd": 3,
      "drayTransit": 0,
      "linehaul": 0,
      "ltl": 1
    },
    "L03": {
      "ocean": 33,
      "oceanSd": 4,
      "drayTransit": 0,
      "linehaul": 0,
      "ltl": 1
    },
    "L04": {
      "ocean": 28,
      "oceanSd": 3,
      "drayTransit": 0,
      "linehaul": 1,
      "ltl": 3
    },
    "L05": {
      "ocean": 34,
      "oceanSd": 4,
      "drayTransit": 0,
      "linehaul": 2,
      "ltl": 4
    },
    "L06": {
      "ocean": 25,
      "oceanSd": 3,
      "drayTransit": 0,
      "linehaul": 0,
      "ltl": 1
    },
    "L07": {
      "ocean": 48,
      "oceanSd": 7,
      "drayTransit": 0,
      "linehaul": 0,
      "ltl": 1
    },
    "L08": {
      "ocean": 30,
      "oceanSd": 4,
      "drayTransit": 0,
      "linehaul": 0,
      "ltl": 1
    },
    "L09": {
      "ocean": 33,
      "oceanSd": 4,
      "drayTransit": 0,
      "linehaul": 1,
      "ltl": 2
    },
    "L10": {
      "ocean": 25,
      "oceanSd": 3,
      "drayTransit": 2,
      "linehaul": 0,
      "ltl": 1
    },
    "L11": {
      "ocean": 34,
      "oceanSd": 4,
      "drayTransit": 0,
      "linehaul": 1,
      "ltl": 3
    },
    "L12": {
      "ocean": 28,
      "oceanSd": 3,
      "drayTransit": 0,
      "linehaul": 2,
      "ltl": 4
    },
    "L13": {
      "ocean": 38,
      "oceanSd": 4,
      "drayTransit": 0,
      "linehaul": 1,
      "ltl": 3
    },
    "L14": {
      "ocean": 25,
      "oceanSd": 4,
      "drayTransit": 0,
      "linehaul": 0,
      "ltl": 1
    },
    "L15": {
      "ocean": 28,
      "oceanSd": 4,
      "drayTransit": 0,
      "linehaul": 1,
      "ltl": 2
    },
    "L16": {
      "ocean": 15,
      "oceanSd": 3,
      "drayTransit": 1,
      "linehaul": 0,
      "ltl": 1
    },
    "L17": {
      "ocean": 34,
      "oceanSd": 4,
      "drayTransit": 0,
      "linehaul": 3,
      "ltl": 5
    },
    "L18": {
      "ocean": 30,
      "oceanSd": 4,
      "drayTransit": 0,
      "linehaul": 1,
      "ltl": 2
    }
  },
  "ocean": {
    "atSeaLateShare": 0.534,
    "lateMeanDays": 6.34,
    "carrierEtaFloor": true,
    "wrongStandardDays": 5
  },
  "slack": {
    "amberDays": 2
  },
  "stockLeadDays": {
    "FTL": 2,
    "LTL": 2,
    "bulk": 7
  },
  "holds": {
    "delayDays": {
      "xray": 2.5,
      "intensive": 6,
      "tsca": 4,
      "docs": 2
    },
    "l2Hours": 24,
    "l3Hours": 48,
    "tscaLimitHours": 48
  },
  "terminal": {
    "freeDays": 7,
    "examFreeDays": 10,
    "ratePerDay": 35.79,
    "dwellFeeFromDay": 8,
    "dwellFeePerDay": 48.53
  },
  "carrierDem": {
    "dry": {
      "freeDays": 4,
      "bands": [
        4,
        5
      ],
      "rates": [
        300,
        345,
        395
      ]
    },
    "tank": {
      "freeDays": 2,
      "bands": [
        4,
        5
      ],
      "rates": [
        440,
        540,
        590
      ]
    }
  },
  "detention": {
    "dry": {
      "freeDays": 4,
      "bands": [
        4,
        5
      ],
      "rates": [
        210,
        260,
        290
      ]
    },
    "tank": {
      "freeDays": 3,
      "bands": [
        4,
        5
      ],
      "rates": [
        515,
        640,
        715
      ]
    }
  },
  "carrierOverrides": {},
  "isfPenalty": 5000,
  "tender": {
    "good": 0.9,
    "bad": 0.8,
    "noResponseHours": 2,
    "maxRejections": 2,
    "bulkLeadDays": 7,
    "ftlLeadDays": 1,
    "ltlLeadDays": 1,
    "pickupLateHours": 2
  },
  "spot": {
    "MID": 2100,
    "CHI": 4000
  },
  "dock": {
    "freeHours": 2,
    "ratePerHour": 75
  },
  "claimsGood": 0.0035,
  "audit": {
    "varianceFlag": 0.05,
    "rateCard": {
      "chassis_day": 45,
      "hazmat": 200,
      "prepull": 150,
      "yard_storage_day": 50,
      "wait_customer_hr": 85,
      "wait_port_hr": 115,
      "redelivery": 250,
      "appointment": 100,
      "detention_hr": 75
    }
  },
  "health": {
    "otd": {
      "w": 30,
      "good": 0.95,
      "bad": 0.85
    },
    "dd": {
      "w": 20,
      "good": 0,
      "bad": 900
    },
    "docs": {
      "w": 20,
      "good": 1.0,
      "bad": 0.8
    },
    "tender": {
      "w": 15,
      "good": 0.9,
      "bad": 0.8
    },
    "variance": {
      "w": 15,
      "good": 0.02,
      "bad": 0.08
    }
  },
  "bands": {
    "green": 80,
    "amber": 60
  },
  "gate": {
    "amberMinPassing": 6
  },
  "escalation": {
    "l3SlackDays": -3
  },
  "patterns": {
    "days": 7,
    "min": 3,
    "openDays": 14
  },
  "today": {
    "top": 12,
    "keptSlots": 3,
    "escalateAt": {
      "L1": 1,
      "L2": 2,
      "L3": 5
    },
    "slaHours": {
      "hold": 24,
      "isf_late": 4,
      "doc_gap": 24,
      "flag": 24,
      "promise_risk": 24,
      "lfd_soon": 4,
      "past_lfd": 4,
      "detention": 8,
      "tender": 2,
      "appt": 24,
      "pod": 24,
      "osd": 48,
      "invoice": 72
    }
  },
  "fault": {
    "cargo_late": "vendor",
    "cutoff_missed": "vendor",
    "vessel_late": "external",
    "wrong_standard": "mstack",
    "broker_slow": "vendor",
    "exam": "external",
    "tsca": "mstack",
    "docs": "mstack",
    "dray_late": "vendor",
    "devan_slow": "vendor",
    "tender_rejected": "vendor",
    "pickup_late": "vendor",
    "transit_late": "vendor",
    "dock_refused": "external",
    "appt_missed": "mstack",
    "detention": "vendor",
    "dock_wait": "external",
    "isf_late": "mstack",
    "invoice_unapproved": "vendor",
    "invoice_approved": "mstack",
    "demurrage_unplanned": "mstack"
  },
  "readiness": {
    "lookaheadDays": 60,
    "windows": [
      {
        "id": "q4",
        "name": "Q4 truck capacity",
        "start": "2026-11-01",
        "end": "2027-01-15",
        "scope": "trucks",
        "note": "National tender rejections 15.87% on 18 Dec 2026 vs a 13.8% 2026 average."
      },
      {
        "id": "hormuz",
        "name": "Hormuz and the Jebel Ali lane",
        "start": "2026-02-25",
        "end": null,
        "scope": "origin",
        "origins": [
          "AEJEA"
        ],
        "note": "Shipping throttled since late Feb 2026; Jebel Ali Q2 volume down 90.1%. Cockpit standard 48 days plus or minus 7."
      },
      {
        "id": "cny",
        "name": "Chinese New Year",
        "start": "2027-01-25",
        "end": "2027-02-20",
        "holiday": "2027-02-06",
        "scope": "origin",
        "origins": [
          "CNSHA"
        ],
        "note": "Factories close around the holiday. Date to confirm."
      },
      {
        "id": "hurricane",
        "name": "Hurricane season",
        "start": "2027-06-01",
        "end": "2027-10-31",
        "scope": "port",
        "ports": [
          "USHOU",
          "USSAV",
          "USORF"
        ],
        "note": "2 to 4 closure days a year at Gulf ports, peak Aug to Sep. No closures in 2026."
      }
    ]
  },
  "launchGate": [
    "carrier_free_days",
    "hazmat_dray",
    "threepl_classes",
    "broker_tsca",
    "product_master",
    "backup_truck",
    "standard_set",
    "doc_dry_run"
  ]
}
```

### Tags and sources

| Key | Tag | Source |
|---|---|---|
| `windowDays` | ASSUMPTION | Blueprint s9: 28-day window |
| `minDeliveries` | ASSUMPTION | Blueprint s9: below 8 delivered shipments shows Not enough data |
| `lifecycle.originDays` | ASSUMPTION | Blueprint s2: cargo ready 14d from PO |
| `lifecycle.exportDays` | ASSUMPTION | Gate-in by cut-off, 1 to 2d before sailing (FACT); 4d cargo ready to sailed is my default |
| `lifecycle.customsDays` | HYPOTHESIS | GB s4: broker clearance 1 to 2 days pre-filed, no hold |
| `lifecycle.drayDays` | ASSUMPTION | Release to gate-out 1 day; PHA dwell median 3.85d (FACT, Nov 2025) = customs 2 + dray 1 + slack |
| `lifecycle.devanDays` | ASSUMPTION | Blueprint s2: 3PL devan 2d |
| `lifecycle.pickupDays` | ASSUMPTION | Devanned to truck pickup 1 day |
| `lifecycle.dockDays` | ASSUMPTION | Delivered the day the truck arrives |
| `lifecycle.gateOffsetDays` | ASSUMPTION | Blueprint M3: all docs pass by ETA -5d |
| `lifecycle.isfRuleHours` | FACT | ISF due 24h before loading at origin (FreightWaves, Dec 2026) |
| `lifecycle.isfBufferHours` | ASSUMPTION | Blueprint M3: ISF by load -48h, buffer on the 24h rule |
| `lifecycle.podHours` | ASSUMPTION | Blueprint s2: POD within 24h |
| `lifecycle.apptConfirmHours` | ASSUMPTION | Blueprint s2: appointment confirmed T-48h |
| `lifecycle.apptUrgentHours` | ASSUMPTION | A delivery appointment due inside 24h and not confirmed moves from tier 4 to tier 3: the truck may be turned away |
| `laneStd.L01.ocean` | INFERENCE | Nhava Sheva to Houston 33 to 36d from the MECL Savannah time plus the extra leg (GB s1) |
| `laneStd.L02.ocean` | FACT | Shanghai to Houston 28d, ONE EC4 (GB s1, Jun 2026) |
| `laneStd.L03.ocean` | INFERENCE | Mundra to Houston, one call before Nhava Sheva on India to US Gulf services |
| `laneStd.L06.ocean` | FACT | Busan to Houston 25d, ONE EC4 (GB s1) |
| `laneStd.L07.ocean` | HYPOTHESIS | Jebel Ali to Houston 48 plus or minus 7d via feeder plus mainline; Hormuz disrupted (GB s1) |
| `laneStd.L08.ocean` | INFERENCE | MECL calls Salalah after Nhava Sheva; about 4 days less than NSA |
| `laneStd.L13.ocean` | FACT | Nhava Sheva to Norfolk 38d, ONE WIN via Cape (GB s1) |
| `laneStd.L14.ocean` | INFERENCE | MECL calls Newark before Savannah (28d FACT) |
| `laneStd.L15.ocean` | FACT | Nhava Sheva to Savannah 28d, Maersk MECL (FreightWaves, Sep 2026) |
| `laneStd.L16.ocean` | INFERENCE | Shanghai to Los Angeles, common transpacific 13 to 16d; not in GB |
| `laneStd.L18.ocean` | INFERENCE | Proposed lane, Mundra to Savannah |
| `laneStd.*.linehaul` | INFERENCE | Hours-of-service: Houston to Midland 1d, to Chicago 2d, to Stockton 3d (GB s3) |
| `laneStd.*.ltl` | HYPOTHESIS | LTL Houston to Chicago 3 to 4d, to Midland 2 to 3d (GB s3) |
| `laneStd.*.drayTransit` | ASSUMPTION | Port to devan site: local 0d, Houston to Chicago 2d over the road, Los Angeles to Stockton 1d |
| `ocean.atSeaLateShare` | FACT | Sea-Intel GLP Oct 2026: 46.6% on time, so 53.4% late |
| `ocean.lateMeanDays` | FACT | Sea-Intel Oct 2026: late vessels 6.34 days late on average |
| `ocean.carrierEtaFloor` | ASSUMPTION | A carrier ETA later than the cockpit's own estimate replaces it |
| `ocean.wrongStandardDays` | ASSUMPTION | Booked transit this many days under the cockpit standard counts as a wrong standard (Mstack fault) |
| `slack.amberDays` | ASSUMPTION | Blueprint M5: slack 0 to 2d amber, below 0 red |
| `stockLeadDays.FTL` | ASSUMPTION | Order to pickup from 3PL stock |
| `stockLeadDays.bulk` | FACT | Bulk lead time 7 to 10 days (Trucking Dive, Sep 2026) |
| `holds.delayDays.xray` | FACT | X-ray exam 2 to 3 days (Flexport) |
| `holds.delayDays.intensive` | FACT | Intensive exam 5 to 7 days (Flexport) |
| `holds.delayDays.tsca` | HYPOTHESIS | TSCA hold adds 3 to 5 days |
| `holds.delayDays.docs` | ASSUMPTION | Document hold, re-file and release |
| `holds.l2Hours` | ASSUMPTION | Blueprint M4: hold over 24h goes to L2 |
| `holds.l3Hours` | ASSUMPTION | Hold open past 48h goes to L3. The FACT behind it: CBP holds TSCA cargo 48h at most, then turns it over to EPA (19 CFR 12.122) |
| `terminal.freeDays` | FACT | Port Houston Tariff 15 Sub. 095: 7 free days loaded import (Sep 2026) |
| `terminal.examFreeDays` | FACT | Same tariff: 10 days if a CBP or USDA exam |
| `terminal.ratePerDay` | FACT | $35.79 a day for a 20ft (PHA Sep 2026) |
| `terminal.dwellFeePerDay` | FACT | Sustained dwell fee $48.53 from day 8 after free time ends (PHA 095A); stacking on top is my ASSUMPTION |
| `carrierDem.dry` | FACT | Maersk US import demurrage 2026: 4 free days, $300 / $345 / $395 for days 5-8 / 9-13 / 14+; applied to every demo carrier |
| `carrierDem.tank` | FACT | Maersk special equipment: 2 free days, $440 / $540 / $590 |
| `detention.dry` | FACT | Maersk detention 2026: 4 free days, $210 / $260 / $290; day bands copied from demurrage (ASSUMPTION) |
| `detention.tank` | FACT | Hapag tank detention 3 free days, about $515 / $640 / $715; grid mapping unclear |
| `carrierOverrides` | ASSUMPTION | Settings holds free days per carrier; contracts may give more than 4 |
| `isfPenalty` | FACT | $5,000 per ISF violation |
| `tender.good` | ASSUMPTION | Near the 87.98% market acceptance (FACT) |
| `tender.bad` | ASSUMPTION | Near the 87.98% market acceptance (FACT) |
| `tender.noResponseHours` | ASSUMPTION | Blueprint M6 |
| `tender.bulkLeadDays` | FACT | Bulk lead time 7 days (Uber Freight / Trucking Dive) |
| `tender.ftlLeadDays` | ASSUMPTION | An uncovered FTL load finds a truck the next day |
| `tender.pickupLateHours` | ASSUMPTION | Blueprint M6: pickup over 2h late |
| `spot` | INFERENCE | Hazmat FTL Houston to Midland about $2,100, to Chicago about $4,000 (DAT plus premium) |
| `dock.freeHours` | FACT | ATRI: 67% of detention billing starts at 2 hours |
| `dock.ratePerHour` | ASSUMPTION | ATRI median $50/hr truckload, $80/hr specialized; $75 with a hazmat uplift (GB seed table) |
| `claimsGood` | FACT | LTL claims index 0.35% |
| `audit.varianceFlag` | INFERENCE | Blueprint M8: flag over 5% or any unapproved line |
| `audit.rateCard` | FACT | Rhenus published accessorial charges 2026; detention_hr is the dock rate above (ASSUMPTION) |
| `health.otd` | FACT | APQC median 90%; 95% OTIF target (Walmart proxy, secondary) |
| `health.dd` | ASSUMPTION | Bad = 3 days of Maersk tier 1 ($900); rate FACT |
| `health.docs` | ASSUMPTION | Blueprint s9 |
| `health.tender` | ASSUMPTION | Near the 87.98% market figure (FACT) |
| `health.variance` | ASSUMPTION | Accessorials run 8 to 12% (FACT, vendor) |
| `bands` | ASSUMPTION | Blueprint s9: green 80+, amber 60+ |
| `gate.amberMinPassing` | ASSUMPTION | 6 of 7 documents passing at ETA -5 is amber, fewer is red |
| `escalation.l3SlackDays` | ASSUMPTION | Slack below 0 is L2; 3 or more days short is L3 |
| `patterns` | ASSUMPTION | Blueprint s5: one cause across 3+ shipments, or one carrier on one lane 3+ times in 7 days; a flag stays open 14 days after its last event |
| `today.escalateAt` | ASSUMPTION | Tier 3 and 4 rows: L1 once past SLA, L2 past 2x SLA, L3 past 5x SLA. Holds and orders keep their own rules |
| `today.top` | ASSUMPTION | Blueprint M1: top 12, 3 slots kept for the oldest SLA breaches, placed after tier 3, never displacing tiers 1 to 3; the list grows when tiers 1 to 3 fill it |
| `today.slaHours` | ASSUMPTION | Hours ops has to clear each kind of row |
| `fault` | ASSUMPTION | Blueprint M9: each cause coded Mstack, vendor or external |
| `readiness.windows.q4` | FACT | FreightWaves 18 Dec 2026 |
| `readiness.windows.hormuz` | FACT | DP World H1 results via Seatrade; Splash, KN |
| `readiness.windows.cny` | ASSUMPTION | Chinese New Year 6 Feb 2027, date to confirm |
| `readiness.windows.hurricane` | INFERENCE | Beryl 2024 and the Jan 2025 freeze; no 2026 closures (FACT) |
| `launchGate` | ASSUMPTION | New lane launch gate, modelled on the Mysore launch checklist |
| `lifecycle.stepLimits` | ASSUMPTION | Days a container may sit in a step before the next one is due; ocean and transit use the lane standard; cut-off 1 to 2d before sailing is FACT |
