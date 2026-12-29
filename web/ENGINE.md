# Engine guide for page builders

`const v = getEngine(await getDb())` (from `@/lib/selectors`) gives you everything below, built once per DB object (about 0.4 s cold; logged as `[engine] built in Nms`). Pages only read. Writes go through the API routes; client components POST, then `router.refresh()` (`PostButton` and `NoteAction` in `components/Actions.tsx` already do this).

`v` is the engine output (`Engine`, the exact shape of `reference/acceptance.json`) plus `v.C` (the config with Settings overrides), `v.db` (seed and state tables) and `v.issues` (issues with `hoursOpen` and `breached`). The engine clock is `v.now` (`meta.now`, the seed day at 12:00, moved by reset-demo). Never use `Date.now()` on a page for anything the engine decides.

Types: `import type { Engine, TodayRow, Rollup, OrderView, ... } from '@/lib/engine'`. A missing value is `null`, never 0: show "—" or the `label`.

## Every (i)

Every computed object has `info: { f, inputs, calc }`: `f` is the formula in words, `inputs` the values used, `calc` the arithmetic as a string with the real numbers (for example `LFD 2026-12-25 + 4 = 2026-12-29; 3 days - 4 free = 0 charged; 0 days = $0.00`). Render the (i) popover from these three fields; do not rebuild the arithmetic in the page. Where they live:

| (i) on | Path |
|---|---|
| Terminal, carrier, detention clock | `v.containers[id].clocks.terminal.info`, `.carrier.info`, `.detention.info`; total `clocks.info`; next-day burn `clocks.burnInfo` (string) |
| Document gate | `v.bills[bl].gate.info` |
| ISF | `v.bills[bl].isf.info` (absent when no ISF filed) |
| Hold projection | `v.holds[i].info` |
| Order slack | `v.orders[id].info` (the leg-by-leg table is `legs`) |
| Lane health and each part | `v.lanes[id].health.info` (calc lists each part score x weight) |
| Tender acceptance | `v.lanes[id].tenders.info` |
| Invoice variance | `v.invoices[id].info`; each bad line has its own `why` in `unapproved[]` |
| RCA waterfall | `v.rca.info` |
| Flag | `v.flags[i].info` and the evidence lines in `why[]` |
| Map rollup | `v.oceanLanes[k].info` (deliveries = sum of members) and `.health.info` |
| Today row | the row's `why[]` (reasons, newest data) and `rankWhy` (why it sits where it does) |

## Top-level keys

`asOf, now, today, lanes, containers, bills, orders, holds, invoices, review, dispute, legAlerts, flags, rca, readiness, sites, oceanLanes, inlandLegs`.

### Today (`v.today`)
- `tiles`: `exceptions` (rows after dedupe), `usdAtRisk` (sum of `atRisk` parts: each order value once, plus each exposure once, tiers 1 and 2), `otd28` (= `rca.otd`), `pastLfd` (containers past carrier LFD, not out).
- `atRisk[]`: `{key (order:<id> or the row subject), kind, rowKind, subject, lane, usd}`. Lane rollups sum the same parts, so a pattern's orders count once everywhere.
- `top`: the first 12 of `queue`. `queue`: every row, ranked (`rank` 1..n): tiers 1 to 3, then up to 3 kept slots (oldest tier 4 rows past SLA), then the rest of tier 4.
- Tiers: 1 cargo stopped by compliance (holds, document gaps fixable before ETA; by `hoursLeft` to the hard limit, then $), 2 promise at risk (days short, then value), 3 money clocks (running charges, then free time ending within a day, then other $), 4 hygiene (POD, appointment, invoice, tender alert, late ISF already filed; oldest first). A pattern (`flag`) sits in the tier of its highest member row and folds its member order rows in (`members`, `folded`).
- Row: `tier` 1-4, `kind` (`hold, isf_late, doc_gap, flag, promise_risk, past_lfd, lfd_soon, detention, tender, appt, pod, osd, invoice`), `subject` (`bl:`, `order:`, `inv:`, `flag:`), `title`, `stake` + `stakeKind`.
- Stake labels: `exposure` = could be charged ("$2,400 exposure"), `at_risk` = order value whose promise is red ("$54,675 at risk"), `lost` = already spent or burning ("$1,200/day lost"), `none` = show no $.
- `why[]`, `rankWhy` (tier rule and sort key in words), `keptSlot`, `also[]` (kinds folded in), `folded[]` (`{kind, subject, title}`: say these in words, never print a kind code), `members[]` (a pattern's folded orders), `ageHours`, `slaHours`, `pastSla`, `overSlaHours` (the one SLA clock: show it with `slaText(r)` from Cockpit), `escalation` (L1 shift desk, L2 ops lead, L3 business head: `escText`), hold rows `hoursLeft` and `heldNote` (the free-time line for held containers; never tell the reader to book dray for them).
- BL rows carry `clocks`: `{containers, terminalLfd, carrierLfd, carrierFreeDay, carrierFreeDays, burnPerDay, ddToDate, gate: {status, date, now}}` (story 1: free day 3 of 4, carrier LFD 29 Dec, terminal LFD 1 Jan, $1,200/day, gate amber on 20 Dec). Order rows carry `order, slack, causeLeg`; truck rows `leg`; tier 3 rows `perDay`.
- `rowHref(row)` in selectors suggests the page a row opens.

### Free time (`v.containers[id].clocks`)
`atPort`, `terminal {free, lfd, days, charged, amount, exam}`, `carrier {free, lfd, charged, amount, daysToLfd, freeDay}`, `detention {free, lfd, charged, amount, daysToLfd, open}` (null until gate-out), `total`, `burnPerDay` ($ for the next charged day: inside free time this is "the $ per day once LFD passes"). All null before discharge. Per-BL rollup: `blClockSummary` in `engine/today.ts`, or the `clocks` on the BL's Today row.

### Shipments (`v.containers[id].board`, `v.orders`)
- Board: `step` (current of 12), `seq`, `next`, `daysInStep`, `limit`, `stuck`.
- Order (M5): `status` open/delivered, `predicted` or `delivered`, `promise`, `slack` (whole days), `band` (red < 0, amber 0-2, green), `escalation`, `causeLeg`, `causeCode`, `fault`, `criticalLeg`, `buffer`, `legs[]` = `{leg, start, end, predicted, days, plan, overrun, note}` for origin, export, ocean, customs, dray, devan, pickup, linehaul, dock (stock orders: pickup, linehaul, dock).

### Documents (`v.bills[bl].gate`, `.isf`)
- Gate per BL: `gateDate` (ETA - 5), `now` and `atGate` (null until the gate date) each `{passing, readiness, status, docs[{type, ok, why}]}`, `fixableGaps[]`, `readyForClearance`.
- ISF: `filed`, `hoursBefore`, `violation` (< 24 h), `bufferMiss` (< 48 h), `exposure`.

### Customs (`v.holds[]`)
`{id, bl, type (xray, intensive, tsca, docs), containers, open, openedAt, ageHours, level (L1-L3), expectedDelayDays, projectedRelease, projectedGateOut, ddProjected, ddToDate, actualDays}`. Only holds opened by `now`.

### Trucks (`v.lanes[id].tenders`, `.lastMile`, `v.legAlerts`)
- Tender monitor per lane: `tenders, firstTenders, firstAccepted, firstAcceptance, rejections`.
- `legAlerts[legId]`: `[{kind (no_response, rejections, bulk_not_booked, pickup_late), since, count?, backups[] (vendor ids not yet tried), spot}]`.
- Appointments, POD, OS&D per lane: `lastMile {delivered, apptConfirmed, dockOver2h, dockOver2hShare, dockUsd, pod24, claims}`; the open ones are Today rows of kind `appt`, `pod`, `osd`.

### Freight audit (`v.invoices`, `v.review`, `v.dispute`)
Per invoice: `quote, invoiced, variance, varianceUsd, accessorialShare, unapproved[{code, amount, why}], unapprovedUsd, flagged, review, dispute, status`. `review` = flagged and open or disputed (the Freight audit list); `dispute` = an unapproved line and open or disputed (money to claim back; story 5 `INV-70294` at +18%).

### RCA (`v.rca`)
`delivered, onTime, otd, otdBp, bars[{leg, late, share}]` (waterfall from 100% down to OTD: `barsBp` + `otdBp` = 10000 exactly), `late[]`, `topCauses[]`, `usdByFault {mstack, vendor, external}`, `usdByFaultKind`, `weeks[4]`.

### Readiness (`v.readiness`)
- `windows[]`: `{id (q4, hormuz, cny, hurricane), name, start, end, state (active, past, upcoming, later), note, lanes[{lane, status, red[], why[]}]}`.
- `launch[]` (proposed lanes, L18): `{lane, name, pass_, passing, of, checks[{check, ok, note}]}`. Note the key is `pass_`. L18 passes 5 of 8.

### Lanes and the map
- `v.lanes[id].health`: `deliveries, onTime, score, band, label ('Not enough data' under 8), parts {otd, dd, docs, tender, variance}` each `{value, n, score, w, good, bad}`. 14 of 18 lanes are under 8.
- `v.oceanLanes['INNSA-USHOU']` (origin port to US port, 11) and `v.inlandLegs['USHOU-HOU']` (US port to demand node, 9): `{key, from, to, via[] (3PL sites, inland only), lanes[], status, health (same shape, same under-8 rule), onWater, containersOnWater[], usdAtRisk, exceptions, worst {rank, tier, kind, subject, title, stake, stakeKind, escalation, top}, info}`. Endpoints carry `{id, short, name, lat, lng}`, so the map needs no other lookup. 3 ocean lanes and 3 inland legs are scored (Houston to Chicago reaches exactly 8).
- `usdAtRisk` and `worst` come from Today rows on member lanes; a cause flag (keyed by a counterparty, not a lane) is not attributed to any lane.
- `v.sites`: every site plus the 8 demand nodes (`kind: 'node'`, at the mean of their plant sites); `short` is the chip code (port `HOU`, 3PL `3PL-HOU`, node `HOU`, plant `P01`).
- `rollupTone(r)` gives `{tone, alert}`: tone from health (muted when null); `alert` says an open exception sits on it, so a grey lane can still carry a ring.

### Flags and patterns (`v.flags[]`)
`{key, rule (carrier_lane or cause), cause, who, whoName, lane, events, of, start, end, last, shipments[], redOrders[], stake, stakeKind, title, why[]}`. Story 2: `carrier_lane:V14:L04`, 5 of 11, red orders SO-10183 and SO-10188. Flag state (new, cleared, alerted) is in `v.db.flags`, written by `syncFlags` after each write.

### Stories (`v.db.meta.stories`)
`s1` TSCA hold (`bl`, `order`, `containers`), `s2` Lonestar tender rejections (`carrier`, `lane`, `orders`, `legs`, `rejected`), `s3` Hormuz (`bl`, `order`, `lane`), `s4` ISO tank empty late (`bl`, `container`), `s5` LTL reclass (`order`, `leg`, `invoice`), `s6` customer at risk (`bl`, `order`), `s7` ISF late (`bl`). Use the ids from here, never hardcoded.

## Formatting helpers (selectors)

`usd(n, dp)`, `usdShort(n)`, `pct(x, dp)`, `fmtDate(s, year?)`, `fmtDateTime(s)`, `hoursText(h)`, `signed(n, unit)`, `laneLabel(v, id)` (`Shanghai → Houston → Midland`), `site`, `lane`, `vendorName`, `customerName`, `productName`, and tones: `tone(band)` green/amber/red/null → good/warn/bad/muted (works for health bands, gate status, slack bands, readiness status), `escTone`, `tierTone`, `rollupTone`.

## Write side

| Route | Body | Does |
|---|---|---|
| `POST /api/reset-demo` | | dates move so the data ends yesterday; state rebuilt; issues re-seeded from the emails |
| `POST /api/issues/[id]` | `{action: 'resolve' \| 'note' \| 'reopen', note}` | resolve tells the owner team (Outbox) |
| `GET /api/flags/[key]`, `POST {action: 'draft'}` | | the brief (to, subject, body) without sending |
| `POST /api/flags/[key]` | `{action: 'send', to?, body?}` | sends the brief (edited if given) |
| `POST /api/digest` | | US-shift handover digest to the Outbox |
| `POST /api/settings` | `{config: {'carrierDem.dry.freeDays': 7}}`, `{reset: true}` or `{reset: [paths]}` | dotted paths; numbers or booleans that exist in the defaults, plus `carrierOverrides.<carrier>.<dem\|det>.<dry\|tank>` |
| `GET /api/export/[table]` | | CSV of any table, plus `queue`, `orders-slack`, `clocks`, `audit` |

With no keys set (`SLACK_WEBHOOK_URL`, `TELEGRAM_BOT_TOKEN` + `TELEGRAM_ALERT_CHAT_ID`, `RESEND_API_KEY` + `EMAIL_FROM`) every send is recorded as `not_configured` in `db.outbox`; the Outbox page shows what would have gone out. `ANTHROPIC_API_KEY` is optional (`analyseMessage` in `lib/ingest.ts`); keyword rules label all 447 seed emails as the generator did.

Issues (`v.issues`): `{id, type, owner, slaH, createdAt, status, resolvedAt, note, notes[], summary, refs {bl, order, leg, container, invoice}, label, hoursOpen, breached}`. Types, owner teams and SLA hours are in `lib/taxonomy.ts`.
