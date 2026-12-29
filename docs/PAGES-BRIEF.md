# Page builders' brief (shared by every page agent)

Project: /home/claude/mstack-ops. App in web/ (Next.js 16: read web/AGENTS.md; docs in web/node_modules/next/dist/docs/).
Read first: docs/BLUEPRINT.md (sections 1, 2, 5, 6, 8), web/ENGINE.md (the engine shape and where every (i) lives), SPEC.md when a formula is unclear.
The look to match: the sister project /home/claude/firstclub-ops/web (read its launches, clubhouses, inventory, today, patterns, how-it-works pages and globals.css; do not edit it). The user said its UI was clean, easy to grasp, detailed and impactful. Same feel here.

## Who reads this and what they must get
A Mstack ops lead (Business Head or the Director of Program Management Ops who built their OTIF control tower) opens the link from a job application for "US Generalist, Shipment Operations". In 30 seconds they must see: this person already runs our US legs, port to plant, and watches the three clocks a scan feed never shows (carrier free time, the pre-arrival document gate at ETA -5, truck tenders), with every number traced to a formula.

## Layout rules
- Map pages (Lanes; any other page where a map helps): the map takes about 70% of the screen (the Atlas component: map left, list right), the list holds collapsible rows (Item): code chip, finding, the numbers inside. Clicking a map chip or lane opens its row.
- Other pages: boxless cards, collapsible groups, no dashboard tile walls. Four tiles at most, only on Today.
- Phone at 390 px: nothing clipped; wide tables either hide minor columns on phone or scroll inside their card.
- Every number has an (i) built from the engine's `info {f, inputs, calc}`; never rebuild arithmetic in the page. Missing = null, show the label ("Not enough data: 5 delivered in 28 days"), never 0.
- No new colours. Status uses the existing three tones + muted. If you need CSS, append it to web/src/app/globals.css inside a block headed `/* ==== <your agent name>: <pages> ==== */` and use class names prefixed with your pages' short name. Do not change existing rules. New shared components go in web/src/components/<YourArea>.tsx; do not edit Atlas.tsx, ui.tsx, LaneMap.tsx, Nav.tsx, layout.tsx or anything in src/lib/engine (if you truly need an engine change, write it in your final message instead).
- The map: `<LaneMap view="world"|"us" .../>` (props in web/src/components/LaneMap.tsx). For ocean lanes pass `via: seaRoute(from, to).via` from web/src/lib/routes.ts so lines follow sea lanes (India/Gulf via Suez to the US Gulf and East Coast, China/Korea via Panama, transpacific to the West Coast). Colour: lane health band where scored; where health is null, colour by the worst open exception on it (tier 1-2 bad, tier 3-4 warn, none good) and say so in the legend.

## Copy rules (the user's voice; this matters as much as the layout)
- Page titles are findings computed from the data, one sentence, not labels. Example from the sister: "Manikonda is 15 days over at the FSSAI and trade licences stage." Here: "Two Houston containers hit the carrier's last free day tomorrow; $1,200 a day after that." Build them from engine values so they stay true after reset.
- Short, flat, declarative sentences. Lead with the point. No warm-up, no summary line restating it.
- Words he would say out loud. Never: leverage, utilize, streamline, robust, seamless, delve, synergy, empower, unlock, holistic, actionable insights.
- No em dashes anywhere (use a colon, a comma or a new sentence). No "not X but Y". No exclamation marks, no emoji.
- One concrete number per claim. Dollars as $1,200, days as 4d or "4 days", dates as 29 Dec.
- Sources only where the page states a real-world fact (Port Houston tariff, Maersk 2026 tariff, Sea-Intelligence Oct 2026 reliability, 19 CFR 12.122, ATRI). Short, in a muted line: "(Port Houston tariff, Sep 2026)". Everything about Mstack shipments is demo data; never imply it is real.
- No pitch, no "I built this", no personal claims anywhere in pages (the footer already says "Built by Piyush Verma").

## Checks before you finish
- npx tsc --noEmit clean; npx vitest run still green; npx next build passes.
- Run `npx next dev -p <your port>` (ports given in your task; never 3100 or 3200) and use Playwright (python, installed) to screenshot each of your pages at 1440x900 (full page) and 390x844 into /home/claude/mstack-ops/shots/<page>-d.png and -m.png. Read the screenshots and fix anything clipped, overlapping, cramped or confusing. Click a map chip and a collapsible row once. No console errors.
- grep your pages for "—" (em dash) and the banned words: zero hits.
- Stop your dev server. Do not commit.
