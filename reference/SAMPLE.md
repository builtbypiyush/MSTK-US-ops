# Ten seed rows with the engine's numbers

Picked at random (seed 20261229) from ten tables of `web/data/seed/db.seed.json`, with what `reference/engine_reference.py` computes for each at now = 2026-12-28T12:00.
Regenerate: `python3 reference/sample.py`. All data is fictional.

### 1. `bills` row

```json
{"id": "ACLU265722860", "lane": "L08", "carrier": "V03", "forwarder": "V05", "broker": "V07", "shipper": "Dhofar Amines LLC", "product": "PR21", "containers": 2, "kind": "direct", "order": "SO-10031", "vessel": "Atlas Meridian", "voyage": "648E", "booked_at": "2026-10-06T10:00", "etd_planned": "2026-10-24", "load_at": "2026-10-24T15:07", "atd": "2026-10-24T15:07", "booked_transit": 30, "eta_planned": "2026-11-23", "eta_current": "2026-11-23", "ata": "2026-11-23T05:31", "isf_filed_at": "2026-10-20T02:32", "free_days_bl": 4}
```

- Gate date 2026-11-18 (ETA current 2026-11-23 - 5). At the gate: 7 of 7, green. Now: 7 of 7.
- ISF 108.58 h before load (2026-10-24T15:07 - 2026-10-20T02:32); violation False, buffer miss False.
- Ocean: booked 30 d; sailed 2026-10-24T15:07, arrived 2026-11-23T05:31; carrier ETA moved 2026-11-23 -> 2026-11-23.

### 2. `containers` row

```json
{"id": "HBXU7576780", "bl": "HBXU267495977", "type": "20DV", "packing": "80 drums", "kg": 16000, "devan_site": "W-SAV", "dray_vendor": "V09", "dray_appt_at": "2026-11-08T15:55"}
```

- Terminal: LFD 2026-11-04 + 7 = 2026-11-11; 4 days at port - 7 free = 0 charged; 0 x $35.79 + 0 x $48.53 = $0.00
- Carrier: LFD 2026-11-04 + 4 = 2026-11-08; 4 days - 4 free = 0 charged; 0 days = $0.00
- Detention: LFD 2026-11-08 + 4 = 2026-11-12; 2 days out - 4 free = 0 charged; 0 days = $0.00
- D&D total 0.0; burn per day None.
- Board: step pod (12), None d in step, limit None, stuck False.

### 3. `orders` row

```json
{"id": "SO-10006", "customer": "C06", "product": "PR10", "lane": "L02", "source": "direct", "bl": "PCLU265638916", "qty_kg": 16000, "value_usd": 28800.0, "created_at": "2026-08-19", "promise": "2026-10-16"}
```

- delivered 2026-10-09 vs promise 2026-10-16: on time; buffer 6.0 d; cause leg None (None, None).
- Chain (days actual vs plan): origin 16.0/14, export 3.0/4, ocean 28.0/28, customs 1.0/2, dray 0.0/1, devan 2.0/2, pickup 1.0/1, linehaul 0.0/0, dock 0.0/0

### 4. `truck_legs` row

```json
{"id": "TL-3093", "order": "SO-10076", "container": "NSOU5719499", "from_site": "W-HOU", "to_site": "P01", "mode": "FTL", "carrier": null, "quote_usd": 676, "need_pickup": "2027-01-09", "pickup_planned_at": null, "pickup_at": null, "appt_at": "2027-01-09T10:00", "appt_confirmed_at": null, "arrived_at": null, "delivered_at": null, "refused": false, "pod_at": null, "osd": null, "osd_note": null, "claim_usd": null}
```

- Order SO-10076 open: promise 2027-01-14 - predicted 2027-01-25 = -11 d; cause leg ocean; band red, escalation L3.
- Chain: origin 2026-11-08 to 2026-11-20, export 2026-11-20 to 2026-11-28, ocean 2026-11-28 to 2027-01-19 (pred), customs 2027-01-19 to 2027-01-21 (pred), dray 2027-01-21 to 2027-01-22 (pred), devan 2027-01-22 to 2027-01-24 (pred), pickup 2027-01-24 to 2027-01-25 (pred), linehaul 2027-01-25 to 2027-01-25 (pred), dock 2027-01-25 to 2027-01-25 (pred)
- Alerts on this leg: []

### 5. `tenders` row

```json
{"id": "TD-5047", "leg": "TL-3053", "seq": 1, "carrier": "V14", "sent_at": "2026-10-12T14:34", "response": "rejected", "responded_at": "2026-10-12T14:53", "minutes": 19, "pickup_offered": null}
```

- Lane L10 first-tender acceptance: 2 / 2 = 100.0% (28 days; good 90%, bad 80%).
- Flags naming this carrier on this lane: none (needs 3 in 7 days)

### 6. `invoices` row

```json
{"id": "INV-70289", "vendor": "V14", "kind": "linehaul", "ref_kind": "leg", "ref": "TL-3180", "lane": "L06", "issued_at": "2026-12-21T11:00", "quote_usd": 916, "invoiced_usd": 1097.59, "lines": [{"code": "base", "qty": 1, "rate": 916, "amount": 916, "desc": "bulk linehaul"}, {"code": "detention_hr", "qty": 2.0, "rate": 75, "amount": 150.0, "desc": "Detention at dock, 2.0 h after 2 h free"}, {"code": "fuel_adj", "qty": 1, "rate": 31.59, "amount": 31.59, "desc": "Fuel adjustment"}], "status": "open", "resolved_at": null}
```

- ($1,097.59 - $916.00) / $916.00 = 19.8%; accessorial share 0.1654.
- Unapproved lines: [{'code': 'fuel_adj', 'amount': 31.59, 'why': 'Not on the rate card'}]; flagged True, review True, dispute True.

### 7. `holds` row

```json
{"id": "HD-102", "bl": "PCLU261110218", "containers": ["PCLU1371587"], "type": "xray", "opened_at": "2026-09-13T22:54", "last_update_at": "2026-09-15T19:54", "released_at": "2026-09-16T10:33", "reason": "CBP X-ray (VACIS) exam", "fee_usd": 242}
```

- Open False; took 3 d (expected 2.5).

### 8. `documents` row

```json
{"id": "DOC-0426", "bl": "PCLU261724438", "type": "tsca_cert", "received_at": "2026-09-21T08:56", "status": "ok", "defect": null, "defect_at": null, "fixed_at": null, "fields": {"cert_type": "positive"}}
```

- Product master PR10: UN UN2369, class 6.1, PG III, TSCA positive, HTS 2909.43.0000.
- Passes now: True. BL gate now 7 of 7.

### 9. `milestones` row

```json
{"container": "ACLU9056102", "step": "discharged", "seq": 5, "planned": "2026-09-07", "actual": "2026-09-12T02:03"}
```

- Planned 2026-09-07 (booked transit 34 d), actual 2026-09-12: 5 d late.
- Starts both clocks: terminal LFD 2026-09-19, carrier LFD 2026-09-16; D&D 210.0.

### 10. `messages` row

```json
{"id": "MSG-0394", "at": "2026-12-19T23:28", "from_name": "Bobby Kerr", "from_org": "Lonestar Tank Lines", "role": "truck_carrier", "vendor": "V14", "customer": null, "subject": "POD TL-3179", "body": "Signed POD for load TL-3179, order SO-10161, attached.", "label": "pod", "refs": {"order": "SO-10161", "leg": "TL-3179"}}
```

- Referenced order SO-10161: status delivered, delivered 2026-12-19 vs promise 2026-12-19: on time.
