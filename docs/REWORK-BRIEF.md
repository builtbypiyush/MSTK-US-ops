# Rework brief: clean and dense on demand

The owner looked at the live build and said: UI and copy are all over the place; a first-time reader will be lost. Open on a clean Overview homepage that says what this is and shows the logic and value chain with icons. Core idea for any AI dashboard: dense on the reader's choice. Minimal text upfront; depth through collapsibles, ? popovers and similar.

Engine and numbers are correct and tested (917 tests, 11 checks). Do not change engine maths. This is a UI and copy rework.

## What is wrong now (named)
1. Titles run 3 to 4 lines (Free time: "Four Houston containers on a TSCA hold will pass the carrier's last free day on 29 Dec before release on 30 Dec: $2,400 projected, unless ...").
2. Rules and sources sit as paragraphs at the top of pages (tier rules on Today, tariffs on Free time, colour rules on Lanes). The same advice repeats (release under bond appears twice on Free time).
3. Short forms are never explained: LFD, BL, ISF, TSCA, D&D, OTD, ETA-5, 3PL, dray, L1 to L3, SOC.
4. 15 nav items in one row. No page says what the cockpit is.
5. Pages do not share one skeleton, so each reads differently.

## The rules for every page
- Skeleton: eyebrow (page name), title, one-line sub, a strip of at most 4 key numbers, then sections that start collapsed except the first. Same order on every page.
- Title: a finding, at most 10 words, numbers included. Example: "TSCA hold: 4 boxes, $2,400 if not cleared today." No second clause chained on.
- Sub: at most one line (about 14 words). Everything else (rules, tariffs, sources, how ranks work, colour legends) goes behind a `?` popover beside the thing it explains, or in a collapsed "How this works" section at the bottom of the page.
- Every short form gets a `?` glossary popover the first time it appears on a page (one shared glossary component and one glossary object; plain one-line definitions, e.g. LFD: "Last free day. After it, the carrier or terminal charges a daily fee."). The (i) formula popovers stay as they are.
- Rows: one line collapsed (code, short finding, the one number that matters); the detail, the action, the why and the evidence inside. Never show the action paragraph and the why list collapsed.
- Say each thing once on a page.
- Icons: use lucide-react (install from npm) consistently, one icon per value-chain step and per clock, small, monochrome, used as wayfinding not decoration.
- Nav: group it. Overview | Flow (Lanes, Shipments, Today) | Clocks (Free time, Documents, Customs, Trucks) | Money (Freight audit, RCA) | More (Patterns, Issues, Outbox, Readiness, How it works, Settings). Groups open as small menus on desktop; on phone a compact menu. Keep it calm.
- Phone at 390 px works on every page.

## Overview (new front page at "/"; Lanes stays as a page)
- One line saying what this is: "One desk for every US shipment, port to plant." (or tighter), the data date, and a "How to read this ?" popover with three short lines.
- The value chain as an icon strip, left to right: Origin, Ocean, Port, Customs, Dray, 3PL, Truck, Plant. Each step: icon, label, the live count in that step from the engine, red/amber when something there is stuck or burning, click opens the page that handles it. A `?` on the strip explains in two lines that a scan feed sees the boxes move, this desk watches the clocks between steps.
- Three clock cards: Free time (carrier last free day and $/day burning), Documents at ETA-5 (BLs short and what's missing), Tenders (first carrier acceptance %). One number each, one short line, a ?, a link.
- "Needs you now": the top 3 Today rows, one line each with the stake, link to Today for the rest.
- Nothing else above the fold. Optional below: a tiny "What this reads" line (8 tables, 447 emails, all demo data) with a link to How it works.

## Copy check (do this before you finish, on every string you touch)
Apply the owner's writing rules (from his pv-writing-voice and my-writing-style profiles):
- Short, flat, declarative. Lead with the point. End clean, no summary line.
- Words he would say out loud. Never: leverage, utilize, streamline, robust, seamless, delve, synergy, empower, unlock, holistic, actionable, quietly, honestly, truly.
- No em dashes. No "not X but Y". No exclamation marks, no emoji.
- Digits for numbers. One concrete number per claim.
- No neat bow at the end. No pitch, no "I built this" (the footer already says Built by Piyush Verma).
Grep rendered HTML for "—", the banned words, "(s)": zero hits. Measure: no page title over 10 words; no sub over one line at 1440 px.
