# Article-source research pilot

The first pass covers all 137 event clusters containing at least two publication cities, comprising 311 distinct cited newspaper pages. On 2026-12-16 the existing **representative excerpts** for all 137 clusters were screened for potential credits. Nine clusters have provisional leads; one adjacent-article credit was excluded; two independent archived newspaper texts match a representative excerpt. The source scan viewer was blocked by security verification. **Zero target pages have been visually reviewed or re-OCRed**, and no mapped shared-source relationship is verified.

## Workflow

1. Start with `pilot_pages.csv`. Visit the linked issue/page, identify the *specific* article containing the excerpt, and obtain its image from the holding institution through normal authorized access. Prioritize the lead-bearing clusters and those with three or more cities. If the page is unavailable, retain the unreviewed status. Do not infer source from a nearby article.
2. Crop the headline, deck, byline, dateline, service or copyright credit, and opening paragraph. Inspect any section heading (e.g., scissors-and-paste) and continuation/footer credits. If the heading is ambiguous, preserve the larger article/column crop.
3. Prepare a second CSV from the queue with the columns `cluster_key,page_key,page_url,image_path,left,top,right,bottom`. Coordinates are optional if a separate cropped image is already supplied. One row per cluster/page/artifact; coordinates are pixels in the original image. The script refuses duplicate cluster/page keys and records image and crop SHA-256 checksums.
4. Run (Tesseract 5 and Python Pillow required):

   ```sh
   python research/article-provenance/ocr_headers.py crops.csv --images path/to/obtained/scans --out path/to/ocr-output
   ```

   The output contains the exact crop used and raw machine OCR from it. It is labeled **machine OCR pending visual review**, not verified.
5. A reviewer checks the crop against the target article and transcribes source wording exactly. Record article genre, literal source credit, normalized credit only when certain, byline, dateline, article-boundary evidence, crop URL, and explanatory note. Possible categories include wire service, explicit newspaper attribution (including scissors-and-paste), syndicated feature/photo, byline, letter/statement, and unresolved credit. A byline alone does not imply independent reporting; the absence of a visible credit does not demonstrate original reporting.
6. Publish reviewable evidence in [provenance.json](../../newspaper-network/provenance.json) with `eventKey`, `pageKey`, `category`, `credit`, `note`, `cropUrl`, and `status: "scan_verified"` only after visual confirmation. The current map supports page evidence and cluster filters; it does not draw transmission links. Before adding any pair-level transmission visualization, require article-specific evidence on both original pages, matching text (or explicit reprint attribution), and a documented relationship. Keep direction unknown unless there is explicit directional evidence.

## Independent archival comparisons

- *The Bend Bulletin*, January 10, 1946, p. 2: its independent [Oregon Digital Newspaper Program archival text/PDF](https://oregonnews.uoregon.edu/lccn/sn90051770/1946-01-10/ed-1/seq-2.pdf#page=1) has the matching United Press opening. It is not a target page in the mapping corpus.
- *Charlevoix County Herald*, April 25, 1947, p. 2: its [archival text/PDF](https://w.jvdl.info/newspapers/CHARLEVOIX%20COUNTY%20HERALD%201902-05-23%20thru%201953-07-24/CHARLEVOIX%20COUNTY%20HERALD%201943-01-01%20thru%201953-07-24/1947-04-25.pdf#page=2) has a matching caption. The Western Newspaper Union credit appears on the same page; the association with this particular picture needs visual confirmation.

Both comparators are independent archival **text** matches; neither is a re-OCRed target scan. The existing excerpt may extend into an adjacent article, as the excluded LPA cue demonstrates. The map's co-coverage lines must not be interpreted as transmission.
