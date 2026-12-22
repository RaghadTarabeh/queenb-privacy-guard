# Scan latency and resource audit

Revision `99bff28`, Windows 11 Pro Education 10.0.26300 x64, Node.js
26.14.0, four logical CPUs and 8 GiB RAM. Both local people models were
available. Synthetic images only. The benchmarks run local HTTP without
dotenv, remote Vision or a database.

## Reproduction

Run one command at a time from `server`. Use a distinct evaluation name
for each run. The evaluation writes synthetic overlays and JSON under
`test-output/phase13`. See [OCR evaluation](OCR-EVALUATION.md) for scoring.

```powershell
node --experimental-test-module-mocks scripts/benchmark-ocr.js 4
node --experimental-test-module-mocks scripts/benchmark-scans.js 3
foreach ($split in 'development','social','holdout','gaps','blind') {
  node --experimental-test-module-mocks scripts/evaluate-ocr.js $split audit94
}
node test/fixtures/location-eval.js
npm.cmd test
```

The performance run order was OCR A, scans A, scans B, OCR B, each in a
fresh process with identical production code. In scans B an in-memory
probe also counted calls to the existing timed init, en and mixed wrappers
and sampled `process.memoryUsage().heapUsed` after each response alongside
RSS. The stock scan script emits per-scene summaries. The pooled scan
statistics below require those extra per-request samples.

## Repeated OCR workload

Each run warms up with five requests, then measures four cycles of five.
HTTP includes all local detectors and response parsing. Times are ms.
The median averages the middle two observations and p95 uses nearest rank.
For 20 observations p95 is the second slowest. Treat these values as
descriptive measurements of this fixture mix.

| Warm metric | A | B |
| --- | ---: | ---: |
| HTTP median / p95 / max | 1104 / 4105 / 4453 | 978 / 1951 / 2917 |
| OCR median / p95 / max | 969 / 2169 / 2287 | 818 / 1390 / 1834 |
| Sum HTTP / OCR | 29907 / 21704 | 22825 / 17909 |
| Sum additional recognition time | 2365 | 1839 |
| Workers initialized / warm calls / retries | 2 / 52 / 12 | 2 / 52 / 12 |
| Warm RSS range, MiB | 435–502 | 409–491 |
| Process peak RSS, MiB | 547 | 532 |

Across 40 warm samples HTTP median / p95 was 1048 / 2917 and OCR was
882 / 1834. Each cycle had one retry for signature and two for chat.
The category lists matched across runs. The same revision produced large
tail variation. These measurements do not establish a speedup.

## Full scan workload

Cold is the first small HTTP scan after benchmark setup, excluding Node
startup. A and B took 1820 and 1308 ms respectively. Each process then ran
three warm scans per scene. The table reports medians in ms. Detector
timers overlap and include scheduling delays. Reader time is part of codes.

| Scene | HTTP A | HTTP B | OCR B | Codes B | Reader B |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small | 665 | 536 | 491 | 533 | 81 |
| 720p | 1208 | 820 | 521 | 816 | 639 |
| 1080p | 1670 | 1469 | 790 | 1464 | 1105 |
| 4032 × 3024 | 4292 | 3444 | 2423 | 3440 | 2187 |
| Blank | 674 | 811 | 625 | 805 | 639 |
| Languages | 932 | 985 | 979 | 902 | 275 |
| Figure | 723 | 797 | 551 | 792 | 294 |
| Codes | 721 | 1257 | 962 | 1245 | 646 |

The 24 warm HTTP durations summed to 34407 / 34634 ms, maxima 4758 /
6572 ms. B had median 991 and p95 3444 ms. Codes took longer than OCR
on 21 of 24 requests. The slowest spent 6565 ms in codes including 5106
ms in the reader. EXIF and risk scoring each had sub-millisecond medians.
B initialized two OCR workers on the cold scan, then recorded 51 warm
recognitions including three retries and no further initializations.

Each run ended with three concurrent pairs. Median pair latency was
986 / 877 ms. The email stayed on the intended image. Each pair had one
busy people check. The admission limit is two scans, with one active
people job. A detector worker admits one active and one waiting job.
The detector deadline is 60 seconds and the idle timer is unreferenced
at five minutes. The people deadline is 15 seconds. Its slot remains
occupied until native work settles.

Peak RSS including concurrent pairs was 778 / 788 MiB. B warm serial
RSS ranged from 342 to 615 MiB, main JS heap from 29.7 to 58.6 MiB,
ending near 41 MiB. RSS includes native allocations and workers. The short
run cannot determine long-term retention. Per-request event loop maxima
at 10 ms resolution had median 523 ms and p95 949 ms in B. The largest
observed delays were 1795 / 1062 ms.

## Isolation checks and decision

With one synthetic 4032 × 3024 PNG, one warm-up and three isolated calls
per detector, median wall time / maximum loop delay per call (median of
three maxima) was 1234 / 24 ms for OCR, 2843 / 54 for barcode and
527 / 343 for people. These probes narrow the investigation to stages.
They cannot attribute stalls to a particular kernel or runtime. Investigate
people inference scheduling and the cost of the five barcode orientations
with their owners before considering changes.

For that RGBA image, six alternating pairs after warm-up compared the
existing OCR preparation with PNG compression levels 1 and 0. Decoded raw
pixels matched. Level 1 took a median 903 ms and produced 133975 bytes.
Level 0 took 914 ms and produced 12020714 bytes. Keep level 1. A separate
640 × 480 blank grayscale probe measured 23 ms for Sharp statistics and
5 ms for raw decoding. The two operations serve different recovery checks.
The measurements did not justify replacing contrast logic, sharing raw
frames across detectors or retaining images between requests.

## Accuracy and safeguards

Counts are TP / FP / FN. IoU and coverage are means over matched regions.
The final coverage column includes zero for misses. Unsupported cases are
excluded from scoring. Recognition retries include all rendered inputs.

| Split | Inputs | Counts | IoU | Coverage | Overall coverage | Retries |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| Development | 29 | 30 / 0 / 0 | .7738 | 1 | 1 | 21 |
| Social | 15 | 17 / 0 / 0 | .7645 | 1 | 1 | 15 |
| Holdout | 9 | 9 / 0 / 0 | .7266 | 1 | 1 | 1 |
| Gaps | 42 | 35 / 0 / 1 | .7694 | .9984 | .9707 | 13 |
| Blind | 15 | 10 / 0 / 1 | .7841 | 1 | .9091 | 11 |

Each split initialized two OCR workers. The address in `block` and phone
in `home-phone` were missed. School coverage in `my-school` was 96.77%
and email coverage in `grid` was 97.61%. All four outcomes repeated on
both the first and second scan in a fresh process per fixture. Keep blind
data separate from tuning. Independent location evaluation scored
13 / 0 / 0 with mean IoU .8638.

All eight scan signatures matched between A and B. Scoring one result
per scene gave 19 / 0 / 1 in both runs. The illustrated face was found
and the body was missed, also recorded in [Phase 12.2](PERFORMANCE-12-2.md).
Targeted tests passed 79/79 and the backend passed 341/341, including
worker failure recovery, consent, privacy and storage tests. No production
code, thresholds, timeout settings or fixtures changed.
