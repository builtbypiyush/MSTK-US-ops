# Mstack cockpit: benchmark parameters (researched 29 Dec 2026)

Tags: FACT (sourced), INFERENCE (derived from facts), HYPOTHESIS (to tune).

## 1. Ocean transit and reliability

| Parameter | Value | Unit | Source | Date | Tag |
|---|---|---|---|---|---|
| Shanghai→Houston (ONE EC4, via Panama) | 28 | days port-port | [ONE TP schedule](https://us.one-line.com/sites/unitedstates/files/2026-06/2026%20TRANSPACIFIC%20SERVICE%20%2822June2026%29.pdf) | Jun 2026 | FACT |
| Busan→Houston (EC4) | 25 | days | same | Jun 2026 | FACT |
| Nhava Sheva→Savannah (Maersk MECL, via Suez) | 28 | days | [FreightWaves](https://www.freightwaves.com/news/suez-return-speeds-up-savannah-india-service-by-10-14-days) | Sep 2026 | FACT |
| MECL westbound order | NSA→Salalah→Newark→Charleston→Savannah→Houston→Norfolk | — | [Maritime Gateway](https://www.maritimegateway.com/maersk-mecl-india-us-larger-ships/) | Dec 2026 | FACT |
| Nhava Sheva→Houston (MECL) | 33–36 | days | from the Savannah time plus the extra leg | — | INFERENCE |
| Nhava Sheva/Mumbai→Houston, port to door quotes | 31–49 | days | [Warp](https://www.wearewarp.com/ocean/mumbai-to-houston) | Dec 2026 | FACT |
| Nhava Sheva→Norfolk (ONE WIN, via Cape) | 38 | days | ONE TP schedule | Jun 2026 | FACT |
| Jebel Ali→Houston | no reliable direct schedule; Hormuz mostly shut since Mar 2026; Q2 volume down more than 90% | — | [Splash](https://splash247.com/hormuz-shock-sends-jebel-ali-tumbling-out-of-global-top-30/), [KN](https://mykn.kuehne-nagel.com/news/article/strait-of-hormuz--situation-update-2-july) | Aug 2026 | FACT |
| Jebel Ali→Houston via Khor Fakkan feeder plus mainline | 40–55 | days | — | — | HYPOTHESIS |
| Global schedule reliability, Oct 2026 | 46.6 (lowest since Sep 2022) | % | [Sea-Intel GLP 183](https://container-news.com/sea-intelligence-global-schedule-reliability-drops-3-7-pp-m-m-in-october-2026/) | 30 Nov 2026 | FACT |
| Average delay of late vessels, Oct 2026 | 6.34 | days | same | Nov 2026 | FACT |
| Reliability by carrier, Oct 2026 | Maersk 61.7, Hapag 56.5, MSC 54.0 | % | same | Nov 2026 | FACT |

## 2. Port Houston, D&D, drayage

| Parameter | Value | Unit | Source | Date | Tag |
|---|---|---|---|---|---|
| Import dwell, rolling 12 weeks | 3.85 (BCT 3.76, Bayport 3.89) | days | [PHA status report](https://porthouston.com/wp-content/uploads/2025/11/Terminal-Status-Report-11.24.2025.pdf) | Nov 2025 | FACT |
| Terminal free time, loaded import | 7 (10 if a CBP or USDA exam) | days | [PHA Tariff 15, Sub. 095](https://porthouston.com/wp-content/uploads/2026/08/Tariff-15.-September-2026.pdf) | Sep 2026 | FACT |
| Terminal demurrage | $35.79 for a 20', $71.55 for a 40' | per day | same | Sep 2026 | FACT |
| Sustained import dwell fee | $48.53, from day 8 after free time ends | per day | PHA Sub. 095A | Sep 2026 | FACT |
| Maersk import demurrage, dry | 4 free days, then $300 / $345 / $395 (days 5–8 / 9–13 / 14+) | per day | [Maersk tariff](https://eascpcd.maersk.com/~/media_sc9/maersk/local-information/files/north-america/united-states-of-america/import/us-import-demurrage-tariff-effective-01-jan-2026.pdf) | 1 Jan 2026 | FACT |
| Maersk import demurrage, special equipment | 2 free days, then $440 / $540 / $590 | per day | same | Jan 2026 | FACT |
| Maersk import detention, dry | 4 free days, then $210 / $260 / $290 | per day | [Maersk det.](https://eascpcd.maersk.com/~/media_sc9/maersk/local-information/files/north-america/united-states-of-america/import/us-import-detention-tariff-effective-01-jan-2026.pdf) | Jan 2026 | FACT |
| Hapag import detention, tank (in its temp-controlled group) | 3 free days, then about $515 / $640 / $715 | per day | same | Oct 2025 | FACT (grid mapping unclear) |
| Shipper-owned ISO tank: lessor free time and per diem | 14–21 free days, then $35–75 | per day | — | — | HYPOTHESIS |
| Drayage, 40', port to Houston-area warehouse | $590 (20 mi) to $722 (ZIP 77032) | per move | [Avison Young](https://www.avisonyoung.us/w/drayage-overview-and-cost-estimates-from-the-port-of-houston-to-key-texas-markets); [Warp](https://www.wearewarp.com/drayage/houston) | Aug 2025; Dec 2026 | FACT |
| Drayage accessorials (Rhenus) | chassis $45/day; hazmat $200; prepull $150; yard storage $50/day; waiting $85/hr (customer) or $115/hr (port) after 1 hr free; redelivery $250; appointment $100; dry run 100% of linehaul | — | [Rhenus](https://www.rhenus.group/us/en/standard-accessorial-charges/) | 2026 | FACT |
| Container drayed to Midland (about 960 mi round trip) | $3,500–4,500 | per move | DAT rate per mile times distance | — | INFERENCE |

## 3. Truck legs

| Parameter | Value | Unit | Source | Date | Tag |
|---|---|---|---|---|---|
| DAT van spot, all-in / linehaul only | 3.22 / 2.55 | $/mi | [DAT via AJOT](https://www.ajot.com/news/dat-spot-market-rates-and-load-to-truck-ratios-dec-12-18) | Dec 12–18, 2026 | FACT |
| Houston–Lubbock flatbed spot (West Texas proxy) | 4.13 | $/mi | [DAT](https://www.dat.com/blog/flatbed-report-permian-rigs-are-back-so-are-flatbed-demand-and-spot-rates) | May 2026 | FACT |
| Bulk tank linehaul | about 4.40 (+3.8% YoY) | $/mi | [Uber Freight Chemical Current](https://insights.uberfreight.com/hubfs/Uber-Freight-Chemical-Current.pdf?hsLang=en) | Apr 2026 | FACT |
| Bulk lead time | 24–72 hrs → 7–10 days; Gulf Coast tight | — | [Trucking Dive](https://truckingdive.com/news/bulk-carrier-constraints-pinch-multiple-markets/830398) | Sep 2026 | FACT |
| National tender rejection | 15.87 (2026 average 13.8) | % | [FreightWaves](https://www.freightwaves.com/news/tender-rejections-hit-15-87-1-in-6-loads-rejected) | 18 Dec 2026 | FACT |
| Houston tender rejection | 10.47 | % | [FreightWaves](https://freightwaves.com/news/houston-freight-tightened-fast-no-2-in-2-weeks) | Sep 2026 | FACT |
| Hazmat FTL premium over dry van | +15–25 | % | — | — | HYPOTHESIS |
| Hazmat FTL, Houston→Midland (480 mi) | 1 day; $4.00–4.60/mi, about $2,000–2,200 | — | DAT anchors plus premium | — | INFERENCE |
| Hazmat FTL, Houston→Chicago (1,090 mi) | 2 days solo; $3.50–3.90/mi, about $3,800–4,250 | — | HOS limit of 11 driving hrs, DAT plus premium | — | INFERENCE |
| LTL transit, Houston→Chicago / →Midland | 3–4 / 2–3 | days | — | — | HYPOTHESIS |
| LTL on-time | about 90–95 | % | Mastio and Quest for Quality give scores, not percentages | — | HYPOTHESIS |
| Detention: stops with any / stops over 2 hrs | 39.3 / 9.9 | % | [ATRI](https://truckingresearch.org/wp-content/uploads/2024/09/ATRI-Costs-and-Consequences-of-Truck-Driver-Detention-09-2024.pdf) | Sep 2024 | FACT |
| Detention billing | 67% start at 2 hrs; median $50/hr (truckload), $80/hr (specialized) | — | ATRI | Sep 2024 | FACT |

## 4. Customs

| Parameter | Value | Unit | Source | Date | Tag |
|---|---|---|---|---|---|
| X-ray (VACIS) exam | 2–3 days; $150–350 per container | — | [Flexport](https://www.flexport.com/help/customs-holds-and-exams/) | 2026 | FACT |
| Intensive exam | 5–7 days; $1,000–2,500 or more per container | — | same | 2026 | FACT |
| Exam rate, ocean entries | 3–5 (higher for a new importer of record or hazmat) | % | — | — | HYPOTHESIS |
| TSCA detention custody | CBP holds at most 48 hrs, then hands to EPA unless released under bond | — | [19 CFR 12.122](https://www.law.cornell.edu/cfr/text/19/12.122) | current | FACT |
| TSCA-hold frequency | 0.5–1 | % of entries | — | — | HYPOTHESIS |
| Broker clearance, arrival to release | 1–2 days (pre-filed, no hold) | — | — | — | HYPOTHESIS |
| ISF late or missing filing | $5,000 per violation; due 24 hrs before loading at origin | — | [FreightWaves](https://www.freightwaves.com/?p=587375) | Dec 2026 | FACT |

## 5. Tariffs (December 2026)

| Parameter | Value | Source | Date | Tag |
|---|---|---|---|---|
| IEEPA tariffs | struck down (*Learning Resources v. Trump*) | [Steptoe](https://www.steptoe.com/en/news-publications/global-trade-and-investment-law-blog/tariff-litigation-update-cit-expands-access-to-ieepa-tariff-refunds-and-state-of-play-in-other-tariff-appeals.html) | Feb 2026 | FACT |
| Section 122 surcharge | 10%, Feb 24 to Jul 24, 2026; lawfulness on appeal | Steptoe | Dec 2026 | FACT |
| Section 301 forced-labor tariff, India | +10% from 24 Jul 2026 | [USTR](https://www.ustr.gov/about/policy-offices/press-office/press-releases/2026/july/ustr-takes-action-forced-labor-section-301-investigations); [FR 2026-15181](https://www.federalregister.gov/documents/2026/07/28/2026-15181/notice-of-actions-in-section-301-investigations-of-acts-policies-and-practices-of-various-economies) | Jul 2026 | FACT |
| Same tariff, China (UAE also 12.5%) | +12.5%, on top of the legacy China 301 List 3 rate of 25%; example: MFN 3% + 25% + 12.5% = 40.5% | [Zonos](https://zonos.com/docs/guides/section-301-forced-labor) (third party) | Aug 2026 | FACT (secondary source) |
| Chemical exclusions | about 863 HTS codes exempt; check each line against Annex I | Zonos | Aug 2026 | FACT / check |
| Excess-capacity 301 | proposed 15–40% on 14 economies | Steptoe | Dec 2026 | FACT |
| IEEPA refunds | CBP's CAPE platform since Apr; class-wide injunction on 18 Dec extends Phase 3 to finally liquidated entries; CBP has 60+30 days to get ready; possibly over $30B | Steptoe | 23 Dec 2026 | FACT |

## 6. Missed pickups, fees, OTIF

| Parameter | Value | Unit | Source | Date | Tag |
|---|---|---|---|---|---|
| Dry run (drayage) | 100% of linehaul if cancelled with less than 24 hrs' notice | — | Rhenus | 2026 | FACT |
| Carrier no-show / fall-off rate | 3–6 (spot hazmat higher) | % of loads | — | — | HYPOTHESIS |
| Walmart OTIF targets | 90% on-time (prepaid), 98% (collect), 95% in-full | % | [Beancount](https://beancount.io/blog/2026/10/14/walmart-otif-chargebacks-on-time-in-full-targets-fines-dispute-guide.md) | Oct 2026 | FACT (secondary source) |
| Walmart OTIF fine | 3% of COGS per non-compliant case | % | same | Oct 2026 | FACT |
| Chemical distribution OTD target | 92–95 | % | — | — | HYPOTHESIS |

## 7. Weather

| Parameter | Value | Source | Date | Tag |
|---|---|---|---|---|
| Hurricane Beryl | closed 8–9 Jul 2024; reopened 10 Jul | [FreightWaves](https://www.freightwaves.com/news/ports-in-houston-and-galveston-remain-closed-in-wake-of-hurricane-beryl) | Jul 2024 | FACT |
| January 2025 winter storm | terminals shut 20–22 Jan (about 2 days) | [Yahoo](https://www.yahoo.com/news/historic-winter-storm-forces-houston-173435255.html) | Jan 2025 | FACT |
| 2026 storms | TS Arthur (Matagorda, 17 Jun); TS Edouard (TX/LA line, about 1 Sep); no closures reported | [NWS HGX](https://www.weather.gov/media/hgx/TropicalEventSummary/PSHHGX_2026AL01_Arthur_Summary.pdf), [KTVU](https://www.ktvu.com/weather/tropical-storm-edouard-houston-texas-2026) | 2026 | FACT |
| Weather closure days per year | 2–4 days, Jun–Oct, peak Aug–Sep; plus about 1 winter event | from the above | — | INFERENCE |

## Suggested seed parameters

| Parameter | Value to use | Why |
|---|---|---|
| Ocean transit to Houston (mean ± SD), NSA / SHA / PUS / JEA | 34±4 / 28±3 / 25±3 / 48±7 days | carrier schedules; Jebel Ali gets wide variance because of Hormuz |
| NSA→Norfolk | 38±4 days | ONE WIN |
| Chance a vessel arrives late / delay if late | 50% / 6.3 days | GLP for Oct 2026 |
| Terminal free time | 7 days | PHA tariff |
| Carrier demurrage, dry | 4 free days, then $300 / $345 / $395 | Maersk 2026 |
| Detention, dry / tank | $210–290 / $515–715 per day after 3–4 days | Maersk and Hapag |
| Local drayage + hazmat + chassis | $700 + $200 + $45/day | Warp and Rhenus |
| Hazmat FTL, Houston→Midland / →Chicago | $2,100 (1 day) / $4,000 (2 days) | DAT plus premium |
| Bulk tanker booking lead time | 7 days | Uber Freight Q3 2026 |
| Tender rejection, hazmat lanes | 15% | national 15.9% |
| Detention | 2 hrs free, $75/hr, 35% of stops | ATRI with a hazmat uplift |
| Customs exam rate / X-ray / intensive | 4% / +2.5 days / +6 days | Flexport ranges |
| TSCA hold rate | 0.7%, adds 3–5 days | hypothesis |
| Tariffs, India / China organic chemical | MFN + 10% / MFN + 25% + 12.5% | USTR, Zonos |
| OTIF target / fine | 95% / 3% of invoice | Walmart benchmark used as a proxy |
| Hurricane event | 4% of weeks, Jun–Oct, 2-day closure | Beryl, winter storm |

## Conflicts

- Warp's door-to-door quotes (31–49 days) include inland legs, so they run longer than carrier port-to-port times.
- Hapag's detention PDF has several rate grids that don't map cleanly to lanes. Its tank rates may be inland or California figures, not Houston.
- Port Houston's 2023 dwell fee was $45/day; the Sep 2026 tariff says $48.53/day. Use the 2026 figure.
- No primary source (Federal Register or CSMS) was readable for China's 12.5% forced-labor rate. USTR lists China only under "all other investigated economies", and the rate comes from Zonos. Check against CSMS #69326983 and FR 2026-15181.
- Jebel Ali: DP World said in March that its terminals were operating, but carriers skipped the port. Treat the lane as disrupted.
- The dwell figure is from Nov 2025. LTL on-time and the CBP exam rate have no published percentages, so both stay hypotheses.
