# Phase 13.1 synthetic OCR measurements

Windows, Node 26.14.0. Reference b41fe5e. P, R, F1, matched IoU, excess and coverage are percentages. A dash means no denominator. Overall coverage counts each miss as zero. Class results are region matches, not literal transcription scores.

## development

|Group|Run|TP|FP|FN|P|R|F1|IoU|Excess|Matched coverage|Overall coverage|
|---|---|---|---|---|---|---|---|---|---|---|---|
|All|before|28|0|2|100.0|93.3|96.5|74.3|25.7|100.0|93.3|
|All|after|30|0|0|100.0|100.0|100.0|74.2|25.8|100.0|100.0|
|en|before|18|0|0|100.0|100.0|100.0|74.4|25.7|100.0|100.0|
|en|after|18|0|0|100.0|100.0|100.0|74.4|25.7|100.0|100.0|
|mixed|before|5|0|0|100.0|100.0|100.0|75.1|24.9|100.0|100.0|
|mixed|after|5|0|0|100.0|100.0|100.0|75.1|24.9|100.0|100.0|
|he|before|4|0|0|100.0|100.0|100.0|72.3|27.7|100.0|100.0|
|he|after|4|0|0|100.0|100.0|100.0|72.3|27.7|100.0|100.0|
|ar|before|1|0|2|100.0|33.3|50.0|78.4|21.6|100.0|33.3|
|ar|after|3|0|0|100.0|100.0|100.0|74.6|25.4|100.0|100.0|
|email|before|15|0|0|100.0|100.0|100.0|75.1|24.9|100.0|100.0|
|email|after|15|0|0|100.0|100.0|100.0|75.1|24.9|100.0|100.0|
|school|before|3|0|0|100.0|100.0|100.0|70.7|29.3|100.0|100.0|
|school|after|3|0|0|100.0|100.0|100.0|70.7|29.3|100.0|100.0|
|street_sign|before|1|0|0|100.0|100.0|100.0|81.5|18.5|100.0|100.0|
|street_sign|after|1|0|0|100.0|100.0|100.0|81.5|18.5|100.0|100.0|
|social_handle|before|1|0|0|100.0|100.0|100.0|74.1|25.9|100.0|100.0|
|social_handle|after|1|0|0|100.0|100.0|100.0|74.1|25.9|100.0|100.0|
|package_label|before|1|0|0|100.0|100.0|100.0|74.6|25.4|100.0|100.0|
|package_label|after|1|0|0|100.0|100.0|100.0|74.6|25.4|100.0|100.0|
|address|before|2|0|1|100.0|66.7|80.0|70.9|29.1|100.0|66.7|
|address|after|3|0|0|100.0|100.0|100.0|72.9|27.1|100.0|100.0|
|credit_card|before|1|0|0|100.0|100.0|100.0|71.4|28.6|100.0|100.0|
|credit_card|after|1|0|0|100.0|100.0|100.0|71.4|28.6|100.0|100.0|
|phone|before|3|0|0|100.0|100.0|100.0|76.4|23.6|100.0|100.0|
|phone|after|3|0|0|100.0|100.0|100.0|76.4|23.6|100.0|100.0|
|id_number|before|1|0|1|100.0|50.0|66.7|69.9|30.1|100.0|50.0|
|id_number|after|2|0|0|100.0|100.0|100.0|69.2|30.8|100.0|100.0|

## social

|Group|Run|TP|FP|FN|P|R|F1|IoU|Excess|Matched coverage|Overall coverage|
|---|---|---|---|---|---|---|---|---|---|---|---|
|All|before|12|1|5|92.3|70.6|80.0|71.5|28.5|100.0|70.6|
|All|after|17|0|0|100.0|100.0|100.0|72.9|27.1|100.0|100.0|
|en|before|9|1|3|90.0|75.0|81.8|71.0|29.0|100.0|75.0|
|en|after|12|0|0|100.0|100.0|100.0|72.8|27.2|100.0|100.0|
|he|before|1|0|0|100.0|100.0|100.0|64.9|35.1|100.0|100.0|
|he|after|1|0|0|100.0|100.0|100.0|64.9|35.1|100.0|100.0|
|ar|before|1|0|1|100.0|50.0|66.7|78.4|21.6|100.0|50.0|
|ar|after|2|0|0|100.0|100.0|100.0|77.7|22.3|100.0|100.0|
|mixed|before|1|0|1|100.0|50.0|66.7|75.7|24.3|100.0|50.0|
|mixed|after|2|0|0|100.0|100.0|100.0|73.0|27.1|100.0|100.0|
|email|before|6|0|2|100.0|75.0|85.7|70.5|29.5|100.0|75.0|
|email|after|8|0|0|100.0|100.0|100.0|72.8|27.2|100.0|100.0|
|social_handle|before|1|0|0|100.0|100.0|100.0|74.1|25.9|100.0|100.0|
|social_handle|after|1|0|0|100.0|100.0|100.0|74.1|25.9|100.0|100.0|
|school|before|2|0|0|100.0|100.0|100.0|71.6|28.4|100.0|100.0|
|school|after|2|0|0|100.0|100.0|100.0|71.6|28.4|100.0|100.0|
|package_label|before|0|0|1|—|0.0|0.0|—|—|—|0.0|
|package_label|after|1|0|0|100.0|100.0|100.0|74.6|25.4|100.0|100.0|
|address|before|1|1|1|50.0|50.0|50.0|71.0|28.9|100.0|50.0|
|address|after|2|0|0|100.0|100.0|100.0|74.0|26.0|100.0|100.0|
|credit_card|before|1|0|0|100.0|100.0|100.0|71.4|28.6|100.0|100.0|
|credit_card|after|1|0|0|100.0|100.0|100.0|71.4|28.6|100.0|100.0|
|phone|before|1|0|1|100.0|50.0|66.7|75.4|24.6|100.0|50.0|
|phone|after|2|0|0|100.0|100.0|100.0|72.8|27.2|100.0|100.0|

## holdout

|Group|Run|TP|FP|FN|P|R|F1|IoU|Excess|Matched coverage|Overall coverage|
|---|---|---|---|---|---|---|---|---|---|---|---|
|All|before|6|0|3|100.0|66.7|80.0|72.2|27.8|100.0|66.7|
|All|after|9|0|0|100.0|100.0|100.0|68.9|31.1|100.0|100.0|
|en|before|3|0|1|100.0|75.0|85.7|71.6|28.4|100.0|75.0|
|en|after|4|0|0|100.0|100.0|100.0|66.9|33.1|100.0|100.0|
|he|before|1|0|0|100.0|100.0|100.0|68.2|31.8|100.0|100.0|
|he|after|1|0|0|100.0|100.0|100.0|68.2|31.8|100.0|100.0|
|ar|before|0|0|2|—|0.0|0.0|—|—|—|0.0|
|ar|after|2|0|0|100.0|100.0|100.0|67.0|33.0|100.0|100.0|
|mixed|before|2|0|0|100.0|100.0|100.0|75.2|24.8|100.0|100.0|
|mixed|after|2|0|0|100.0|100.0|100.0|75.2|24.8|100.0|100.0|
|email|before|3|0|1|100.0|75.0|85.7|74.3|25.8|100.0|75.0|
|email|after|4|0|0|100.0|100.0|100.0|68.9|31.1|100.0|100.0|
|address|before|1|0|1|100.0|50.0|66.7|71.1|28.9|100.0|50.0|
|address|after|2|0|0|100.0|100.0|100.0|68.2|31.8|100.0|100.0|
|phone|before|1|0|1|100.0|50.0|66.7|71.3|28.7|100.0|50.0|
|phone|after|2|0|0|100.0|100.0|100.0|70.0|30.0|100.0|100.0|
|school|before|1|0|0|100.0|100.0|100.0|68.2|31.8|100.0|100.0|
|school|after|1|0|0|100.0|100.0|100.0|68.2|31.8|100.0|100.0|

## gaps

|Group|Run|TP|FP|FN|P|R|F1|IoU|Excess|Matched coverage|Overall coverage|
|---|---|---|---|---|---|---|---|---|---|---|---|
|All|before|21|1|15|95.5|58.3|72.4|68.9|29.4|97.9|57.1|
|All|after|35|0|1|100.0|97.2|98.6|70.5|29.5|99.9|97.2|
|ar|before|6|1|10|85.7|37.5|52.2|71.0|23.2|92.9|34.8|
|ar|after|15|0|1|100.0|93.8|96.8|73.1|26.9|100.0|93.8|
|mixed|before|3|0|3|100.0|50.0|66.7|68.0|32.0|100.0|50.0|
|mixed|after|6|0|0|100.0|100.0|100.0|68.2|31.9|100.0|100.0|
|he|before|7|0|1|100.0|87.5|93.3|68.9|31.1|100.0|87.5|
|he|after|8|0|0|100.0|100.0|100.0|69.2|30.8|100.0|100.0|
|en|before|5|0|1|100.0|83.3|90.9|67.0|32.7|99.5|82.9|
|en|after|6|0|0|100.0|100.0|100.0|67.8|32.0|99.6|99.6|
|phone|before|3|0|5|100.0|37.5|54.5|68.4|31.6|100.0|37.5|
|phone|after|8|0|0|100.0|100.0|100.0|69.2|30.8|100.0|100.0|
|id_number|before|0|0|1|—|0.0|0.0|—|—|—|0.0|
|id_number|after|1|0|0|100.0|100.0|100.0|75.7|24.3|100.0|100.0|
|credit_card|before|0|0|1|—|0.0|0.0|—|—|—|0.0|
|credit_card|after|1|0|0|100.0|100.0|100.0|69.0|31.0|100.0|100.0|
|address|before|8|0|4|100.0|66.7|80.0|70.9|29.1|100.0|66.7|
|address|after|11|0|1|100.0|91.7|95.7|71.9|28.1|100.0|91.7|
|school|before|4|1|1|80.0|80.0|80.0|67.3|23.9|89.4|71.5|
|school|after|5|0|0|100.0|100.0|100.0|73.0|27.0|100.0|100.0|
|email|before|5|0|3|100.0|62.5|76.9|65.9|33.8|99.5|62.2|
|email|after|8|0|0|100.0|100.0|100.0|66.9|32.9|99.7|99.7|
|package_label|before|1|0|0|100.0|100.0|100.0|76.3|23.7|100.0|100.0|
|package_label|after|1|0|0|100.0|100.0|100.0|76.3|23.7|100.0|100.0|
|digits|before|1|0|6|100.0|14.3|25.0|71.0|29.0|100.0|14.3|
|digits|after|7|0|0|100.0|100.0|100.0|70.4|29.6|100.0|100.0|
|location|before|7|0|4|100.0|63.6|77.8|67.4|27.6|93.9|59.8|
|location|after|10|0|1|100.0|90.9|95.2|73.0|27.0|100.0|90.9|
|chat|before|7|1|2|87.5|77.8|82.3|69.3|30.7|100.0|77.8|
|chat|after|9|0|0|100.0|100.0|100.0|67.5|32.5|100.0|100.0|
|small|before|1|0|3|100.0|25.0|40.0|56.6|43.4|100.0|25.0|
|small|after|4|0|0|100.0|100.0|100.0|68.2|31.8|100.0|100.0|
|document|before|5|0|0|100.0|100.0|100.0|72.6|27.1|99.5|99.5|
|document|after|5|0|0|100.0|100.0|100.0|72.6|27.1|99.5|99.5|
|negative|before|0|0|0|—|—|—|—|—|—|—|
|negative|after|0|0|0|—|—|—|—|—|—|—|

## blind

|Group|Run|TP|FP|FN|P|R|F1|IoU|Excess|Matched coverage|Overall coverage|
|---|---|---|---|---|---|---|---|---|---|---|---|
|All|before|5|0|6|100.0|45.5|62.5|70.1|29.9|100.0|45.5|
|All|after|9|0|2|100.0|81.8|90.0|71.5|28.5|100.0|81.8|
|en|before|1|0|2|100.0|33.3|50.0|83.2|16.8|100.0|33.3|
|en|after|2|0|1|100.0|66.7|80.0|76.0|24.0|100.0|66.7|
|mixed|before|2|0|0|100.0|100.0|100.0|64.7|35.3|100.0|100.0|
|mixed|after|2|0|0|100.0|100.0|100.0|65.0|35.0|100.0|100.0|
|ar|before|0|0|4|—|0.0|0.0|—|—|—|0.0|
|ar|after|3|0|1|100.0|75.0|85.7|74.5|25.5|100.0|75.0|
|he|before|2|0|0|100.0|100.0|100.0|69.0|31.0|100.0|100.0|
|he|after|2|0|0|100.0|100.0|100.0|69.0|31.0|100.0|100.0|
|email|before|1|0|2|100.0|33.3|50.0|55.0|45.0|100.0|33.3|
|email|after|2|0|1|100.0|66.7|80.0|62.1|37.9|100.0|66.7|
|address|before|2|0|2|100.0|50.0|66.7|78.8|21.2|100.0|50.0|
|address|after|4|0|0|100.0|100.0|100.0|77.6|22.4|100.0|100.0|
|phone|before|1|0|1|100.0|50.0|66.7|75.5|24.5|100.0|50.0|
|phone|after|1|0|1|100.0|50.0|66.7|75.5|24.5|100.0|50.0|
|school|before|1|0|0|100.0|100.0|100.0|62.5|37.5|100.0|100.0|
|school|after|1|0|0|100.0|100.0|100.0|62.5|37.5|100.0|100.0|
|id_number|before|0|0|1|—|0.0|0.0|—|—|—|0.0|
|id_number|after|1|0|0|100.0|100.0|100.0|70.8|29.2|100.0|100.0|
|chat|before|2|0|2|100.0|50.0|66.7|68.5|31.6|100.0|50.0|
|chat|after|2|0|2|100.0|50.0|66.7|68.5|31.6|100.0|50.0|
|location|before|0|0|2|—|0.0|0.0|—|—|—|0.0|
|location|after|2|0|0|100.0|100.0|100.0|76.3|23.6|100.0|100.0|
|digits|before|1|0|1|100.0|50.0|66.7|75.5|24.5|100.0|50.0|
|digits|after|2|0|0|100.0|100.0|100.0|73.2|26.8|100.0|100.0|
|small|before|1|0|1|100.0|50.0|66.7|55.0|45.0|100.0|50.0|
|small|after|2|0|0|100.0|100.0|100.0|62.1|37.9|100.0|100.0|
|document|before|1|0|0|100.0|100.0|100.0|83.2|16.8|100.0|100.0|
|document|after|1|0|0|100.0|100.0|100.0|83.2|16.8|100.0|100.0|
|negative|before|0|0|0|—|—|—|—|—|—|—|
|negative|after|0|0|0|—|—|—|—|—|—|—|


## Reproduction

From the server folder on Windows with Node 26, local npm dependencies and the verified local ONNX files, run

```powershell
foreach ($split in 'development','social','holdout','gaps','blind') {
  node --experimental-test-module-mocks scripts/evaluate-ocr.js $split current
}
node --experimental-test-module-mocks scripts/benchmark-ocr.js 4
node --experimental-test-module-mocks scripts/benchmark-scans.js 1
```

Reports and overlays go to `server/test-output/phase13/<split>-current/`. The mock flag instruments the real local workers. The first two recognize calls are the standard OCR passes. Counts and retry time cover additional recognize calls only. Image preparation, queue time and local glyph comparison are part of total OCR time. The benchmark runs one warm-up cycle, then the requested number of cycles on five synthetic fixtures through the local HTTP route. It does not load dotenv or start the development watcher.

The reference comparison used an isolated Git archive of b41fe5e, the same evaluation scripts and local dependencies, and identical generated image hashes. The original three Phase 13 sets are regression samples. The gaps set has 42 images. The separate blind set has 15 images with 11 expected regions and four negative scenes. It was opened after freezing the detector changes. Use new unseen examples for future tuning.

## Interpretation

Coverage measures geometric intersection with known synthetic target rectangles after canvas rounding. A match requires the category and at least 0.5 IoU. Excess includes safety margins. The results cannot establish character-level correctness or real-world privacy. The legacy verification-code scenario remains listed separately as unsupported. The social set reuses some development content.

The gaps set missed the second line in the neighborhood/building scene. The angled grid email covered 97.6% of its reference rectangle. Both blind misses were in conversation screenshots, a compressed email and an Arabic landline. Digit shape comparison relies on available local fonts and separated glyphs. Different font fallback, compression, overlapping strokes and right-to-left group order may change the outcome. No digit atlas contains user input.

A second run of the unchanged blind set recovered the compressed email with two retries instead of one, reaching 10/11 with no extras. The first run remains the primary score. The 650 ms check limits starting another band under load. It cannot cancel work already running. The Arabic landline remained unreadable.

## Timings

A separate sequential comparison ran the new version first, followed by the archived reference. Both processed four cycles of five requests after warm-up. Times below are milliseconds. The 95th percentile uses nearest rank over 20 requests and is sensitive to individual outliers.

| Measure | Reference | Phase 13.1 |
| --- | ---: | ---: |
| Median HTTP scan | 839 | 1037 |
| p95 HTTP scan | 1947 | 2178 |
| Median OCR | 596 | 853 |
| p95 OCR | 1254 | 1448 |
| Median blank HTTP scan | 573 | 627 |
| Median previously successful email HTTP scan | 661 | 867 |
| Additional recognize calls | 0 | 12 |
| Additional recognize time | 0 | 1895 |
| Peak RSS in MiB | 503.2 | 496.7 |

Both processes initialized two OCR workers. The four signature images used one retry each and the four dark chats used two each. The other twelve requests used none. An earlier comparison with overlapping workload saw median HTTP time rise from 864 to 1258 ms. These measurements do not isolate detector cost from system load.
