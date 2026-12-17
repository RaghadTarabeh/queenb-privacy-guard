# Phase 12.2 local performance check

Run from `server` with installed dependencies and the two verified local models.
Use the same machine, Node version, models and power mode for both revisions.
Run each command separately with other CPU-intensive jobs stopped. Neither
benchmark starts the development watcher or loads dotenv. Both use synthetic
images and local HTTP with external vision and database access disabled.

```powershell
node --experimental-test-module-mocks scripts/benchmark-ocr.js 10
node --experimental-test-module-mocks scripts/benchmark-scans.js 3
foreach ($split in 'development','social','holdout','gaps','blind') {
  node --experimental-test-module-mocks scripts/evaluate-ocr.js $split p122
}
```

## Repeated scan results

Windows, Node 26.14.0, baseline `25fd3d4`, then the working tree. One warm-up
cycle preceded ten cycles of the same five requests. HTTP includes response
parsing. OCR includes preparation, queueing, recognition and recovery. Sort
each metric over 50 warm samples, average ranks 25 and 26 for the median,
and take rank 48 for p95. Timings are milliseconds.

| Metric | Baseline | Updated |
| --- | ---: | ---: |
| HTTP median | 2417 | 2180 |
| HTTP p95 | 8863 | 5365 |
| OCR median | 1888 | 1814 |
| OCR p95 | 6579 | 3034 |
| Additional recognition calls | 25 | 30 |
| Total additional recognition time | 10741 | 11005 |
| Peak process RSS (MiB) | 479.8 | 558.4 |
| OCR worker initializations | 2 | 2 |

Updated RSS at warm samples 1, 10, 20, 30, 40 and 50 was 484, 510, 452,
485, 394 and 373 MiB. This short run cannot rule out long-term leaks.
The 650 ms check previously counted waiting for a worker. One signature
received no retry and missed the email. Four chat scans received only one
retry. The updated run recovered all ten signatures and all ten chats.
The empty-read path processes at most two bands of at most 440,000 output
pixels each. Other line retries retain a three-call cap and the deskew guard.

## Separate full pipeline run

Three warm samples per scene. Values are medians in ms. Reader time includes
worker scheduling, transfer and ZXing. The codes stage includes preparation,
rotation and all five reads. Detector stages overlap.

| Scene | HTTP before | HTTP after | Reader before | Reader after |
| --- | ---: | ---: | ---: | ---: |
| Small | 2476 | 1703 | 2067 | 364 |
| 720p | 4104 | 2575 | 1250 | 2074 |
| 1080p | 6228 | 3923 | 4768 | 3008 |
| Phone | 15128 | 9905 | 7861 | 6377 |
| Blank | 2819 | 1597 | 798 | 476 |
| Languages | 4446 | 2014 | 1311 | 494 |
| Figure | 3068 | 2290 | 879 | 729 |
| Codes | 3104 | 1727 | 811 | 1172 |

The phone codes stage took 15109 then 9894 ms. Peak process RSS including
concurrent pairs was 692.9 then 701 MiB. Each pair returned one busy people
detector and one complete people check. Both revisions produced the same
finding signatures on all eight scenes, including the missed illustrated body.
The unchanged person model also varied substantially between runs. System
load, cold caches and scheduling can affect these comparisons. Do not
attribute all differences to the changes or compare these absolute times
directly to the earlier 20-request Phase 13.1 run.
