# Newspaper coverage network

This static GitHub Pages visualization uses the existing `../events_final.json`, the publication-city authority in `authority.json`, and projected state outlines and city anchors in `geometry.json`. No source records are modified. The network is deliberately a **co-coverage** graph, not a protest-location or proven newspaper-reprinting graph.

- Publication identity is the Library of Congress Control Number from each page URL.
- A city represents the approximate municipal center. The title authority retains links to the LOC title catalog and notes for ambiguous/multi-place titles.
- An event–page citation is unique within each cluster by LCCN, issue date, edition, and page number. Search parameters other than the page number do not identify separate pages.
- An undirected edge is one cluster shared by two different publication cities. All pairs contribute once per cluster. A title or city with several pages for the same cluster contributes only one event to that city.
- The assigned cluster publication date drives the quarterly (44 steps, Q1 1946 through Q4 1956) or annual timeline and cumulative filter; corroborating pages can fall outside the selected cluster period; the site does not infer the actual dates or locations of the protests.
- Modern state outlines are visual geographic context. Alaska and the U.S. Virgin Islands are separately projected/inset.

To work locally, serve the repository's root (e.g. `python3 -m http.server 8000`) and visit `/newspaper-network/`. Run `node --test newspaper-network/network.test.mjs` from the repository root. If new LCCNs are added to the dataset, add their catalog metadata to authority.json and their projected city coordinates to geometry.json, then rerun the test. No build step or third-party map service is required at runtime.

## Article-source research pilot (2026-12-16)

Adds page-scoped provisional source-credit cues from existing OCR, independent archival text comparisons, and an evidence filter. Dashed links in filtered mode remain ordinary co-coverage, not transmission. See [the pilot workflow](../research/article-provenance/README.md), [review queue](../research/article-provenance/pilot_pages.csv), and [evidence records](provenance.json). After browser verification, four target scans were visually reviewed and the article headers re-OCRed. Two United Press article pairs are confirmed, with different headlines but matching opening paragraphs. The Verified shared source only filter limits edges to those specific pairs, not related unreviewed pages. Direction remains unknown. Bulk scan retrieval and intermittent viewer delays still constrain the pilot.
