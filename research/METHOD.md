# LOC protests 1946–1956 — method notes

Research directory for Kevin's assignment: use the Library of Congress
(Chronicling America) to find articles reporting on protests in the United
States, 1946–1956; unique protests only (one article link + brief
description each); table + graph of frequency by year; exhaustive if
possible.

## Status (Nov 28, 2026, 12:15 EST)

- **FINAL TABLE — v7 (merged): 1,125 unique events** (`events_final.csv`,
  1,126 lines incl. header; `events_final_by_year.png`). Per year:
  1946: 194, 1947: 178, 1948: 98, 1949: 61, 1950: 88, 1951: 75,
  1952: 84, 1953: 92, 1954: 62, 1955: 81, 1956: 112.
  Built with `dedup_final.py` from all 3,322 pages with full text
  (2,773 phrase pages + 549 bare-"protest" sample pages) → 1,367
  event-bearing pages → 1,125 events; 198 multi-page clusters.
- The merge added 80 events the phrase table missed (sample-only
  events), and 36 sample pages corroborated existing phrase events.
  Phrase-derived events re-clustered to 1,045 (v6 was 1,040) because
  the rare-word frequencies are computed over the combined page set.
- The phrase-only table v6 (1,040 events) is preserved as
  `events_phrases_v6_1040.*`; v5 (855) as `events_phrases_v5_855.*`.

## Sources and API

- The legacy Chronicling America search API was retired Aug 4, 2025
  (308 → 404). Current access is the loc.gov JSON API:
  `https://www.loc.gov/collections/chronicling-america/?q=...&fo=json&dates=YYYY&c=N`
  Do NOT use `fa=partof:chronicling-america` on `/search/` (0 hits).
  Month filters work (`dates=YYYY-MM`).
- `pagination.total` = number of RESULT pages, not matching newspaper
  pages. `search.hits` ≈ matching newspaper pages but is unstable
  across identical queries (same query, different runs, different totals).
- Rate limits: newspapers endpoints burst 20 req/min (block 5 min),
  crawl 20 req/10 s (block 1 hr). Pace ~4–5 s between searches,
  8 s between search pages, 1.5 s between full-text fetches.
- tile.loc.gov (word-coordinates service) drops connections
  (IncompleteRead / 503s) even with retries — some pages end up with
  no full text and need a re-pass.

## What was pulled

Bare-word queries are ANDed by the API (useless for narrowing), so the
work uses quoted phrases. Each result's `word_coordinates_url` +
`&full_text=1` returns the complete page OCR (~12 KB).

| Phrase | Collected | With full text | Years done |
|---|---|---|---|
| "protest march" | 61 | 61 | all (exhaustive) |
| "protest demonstration" | 129 | 129 | all (exhaustive) |
| "protest rally" | 81 | 81 | all (exhaustive) |
| "protest meeting" | 546 | 517 | all (exhaustive) |
| "picket line" | 1,402 | 1,066 | 1946–1956 (exhaustive) |
| "boycott" | 1,120 | 1,097 | 1946–1956 (all 11 years, complete) |

- "Collected" counts search results returned, including pages already
  seen under another phrase; the sample file now holds 2,951 unique pages,
  2,773 of them with full text (178 still null — refetch recovers some).
- Separately, a 50/year sample of bare "protest" (550 pages, 549 with
  full text) exists in `data_fulltext.json`. It was merged into the
  final table Nov 28, 2026 (see "Final merge" below).
- Per-year "protest" hits at c=50 (for scale): 1946: 9,103; 1947: 6,649;
  1948: 5,526; 1949: 5,374; 1950: 4,670; 1951: 5,163; 1952: 4,928;
  1953: 4,962; 1954: 4,513; 1955: 3,930; 1956: 4,546 (≈60,334 total).
  Fully exhaustive full-text review of that set is not feasible in
  this workflow — the phrase pulls cover the event space instead.

## Dedup method (`dedup_phrases_v2.py`)

- Clusters event-bearing pages into unique events. Description = the
  cleaned sentence containing the protest mention. Similarity on a
  ±250-char window of tokens; merge if within 10 days of the cluster's
  earliest date AND (Jaccard ≥ 0.18 OR a shared rare word, df ≤ 2,
  ≥ 7 chars, non-generic, OR same state + ≤ 3 days + Jaccard ≥ 0.12).
- v5: 1,953 pages with full text → 1,025 event-bearing pages →
  855 events; 139 multi-page clusters; 928 pages ambiguous (no event
  extracted).
- Table versions: v1 210 (3 phrases only), v2 587, v3 607, v4 709,
  v5 855 (Nov 22 21:09). Each version rebuilt from all data collected
  to that point; earlier CSV/JSON/PNG preserved as
  `events_phrases_v1_210.*` and `events_phrases_v4_709.*`.

## Boycott method change (Nov 22)

- Plan was top 50/year, c=10 × 5 pages. Per-year boycott searches
  return ~2 MB responses that the Library truncates (IncompleteRead)
  — in run6, boycott 1947, 1952, 1953 and 1954 failed on every page.
- Fix (run7, Nov 22 18:03): one c=10 page per month (top 10/month,
  up to 120/year) — a LARGER sample than planned. It worked for
  1947–1949. Some months still fail intermittently (1950-03, 1950-04
  in run7: same ~2 MB truncation — response size is mostly fixed
  overhead, not result count) and are retried on relaunch.
- Runs die silently (VM replacements kill detached processes "often
  hourly"). Check `ps` + log mtime before assuming progress; never
  run two scripts that write `data_phrases.json` at once. The pull
  saves after every year and skips saved years, so a relaunch loses
  at most one year of work. A year is only marked done when at least
  one page search returned data.

## Final merge (`dedup_final.py`, Nov 28, 2026)

- Phrase pages keep the v2 extraction exactly. Bare-sample pages get a
  STRICTER extraction, because the loose rule let junk through: a
  random 18 of the first 275 loose sample-only events were mostly
  diplomatic protests ("protest to the United Nations"), legal
  protests, "Protestant" false positives (the loose regex matches
  "protest" inside "Protestant"), and OCR fragments.
- Strict rules for sample pages only: (1) protest regex requires a
  word boundary after the word or a real suffix (s/ed/ing/er/ers/or),
  so "Protestant" no longer matches; (2) the best sentence must
  contain a gathering word — march, demonstration, rally, picket,
  strike, walkout, parade, riot, crowd, demonstrators, protesters,
  marchers, mob, sit-in, meeting — and bare "march" followed by a day
  number is the month ("March 15 incident"), not a march (11 of the
  strict 90 were month false positives; 10 dropped, 1 kept on "strike").
- Strict merge: 549 sample pages → 118 event-bearing → 80 sample-only
  events + 36 pages corroborating phrase events. Loose merge would
  have added 275 events, 234 of them without any gathering word.
- Spot-check of the final 80 (random 12): mostly real gatherings
  (a 200,000-strong Detroit labor rally, a Manila GI crowd marching,
  an NAACP anti-lynching rally, pickets at a Customs House). A few
  weak rows remain (a sports protest, a diplomatic note, ad-adjacent
  OCR) — the same noise level as the phrase table's own "protest
  meeting" announcements, covered by the caveats below.
- The merge is NOT strictly additive: phrase-derived events went
  1,040 → 1,045 because rare-word frequencies (df ≤ 2) are computed
  over the combined page set, shifting a few cluster decisions.

## Caveats on the table (state these on delivery)

- Counts are distinct events among the pages actually reviewed — a
  floor, not a census. The API's own totals vary between identical
  queries. OCR is messy; descriptions are single OCR sentences, some
  garbled. City/state columns are mostly blank; ~31 of the v1 rows
  named a foreign place (no US-location filter applied yet).
- The 1946 spike is largely GI demobilization protests overseas
  (Manila, Paris, Andrews Field), not a domestic surge.
- The "protest meeting" slice is noisier than the others: many rows
  are announcements of a scheduled meeting, plus a few incidental
  matches. The phrase slice is far cleaner than the bare-word
  "protest" dedup (v4/events4: 318 events, which counted letters to
  the editor, diplomatic protests, headlines and OCR fragments).
- Claude (claude.ai) was given the same prompt Nov 20 and produced
  591 events with a similar shape (1946 spike, then lower/flatter);
  per-year totals differed by up to 92 in absolute terms. That
  comparison is stale against v5 — do not re-run it against the
  interim table.

## Files in this directory

- `METHOD.md` — this file.
- `data_phrases.json` — snapshot of the sample file at v5 build time
  (2,130 pages).
- `data_fulltext.json` — the 50/year bare-"protest" sample (549 pages).
- `events_phrases.csv` / `.json` / `events_phrases_by_year.png` —
  the v5 table and chart (855 events).
- Working scripts and logs live in the parent directory:
  `pull_remaining.py` (+ `pull_remaining_run*.log`),
  `dedup_phrases_v2.py`, `refetch_nulls.py` (recovers null full-text
  pages; run only when no pull is active).

## Remaining work

1. ~~Finish the boycott pull (1950–1956)~~ — DONE Nov 28, 2026 (run 21);
   final phrase table v6 (1,040 events) built the same morning.
2. Optionally re-run `refetch_nulls.py` for the ~178 nulls, only
   when no pull is active (none is running now).
3. ~~Final dedup merging the 50/year sample + all phrase pages~~ —
   DONE Nov 28, 2026: final table 1,125 events (`events_final.*`).
4. Deliver as a web artifact with the table and per-year bar chart,
   with the caveats above — DONE Nov 28, 2026 (artifact
   `u-s-protests-1946-1956`: 1,125 events, chart, search/year/
   found-by filters, per-row loc.gov links, CSV download; verified
   against events_final.json).
