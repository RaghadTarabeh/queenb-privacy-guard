# Local OCR evaluation

Use Node 26 from the repository root with server dependencies installed.
The scripts use local Tesseract data and Sharp. They do not load dotenv, the API,
MongoDB or an external provider. Arial and Tahoma were used on Windows.
Different font fallbacks or OCR builds can change the pixels and results.

```powershell
cd server
node scripts/evaluate-ocr.js development current
node scripts/evaluate-ocr.js social current
node scripts/evaluate-ocr.js holdout current
```

Each run writes the synthetic inputs, overlays and report.json to
`server/test-output/phase13/<split>-<run-name>/` (ignored by Git).
Green outlines mark expected regions. Pink outlines mark the predictions
rounded and clipped like the canvas. No recognized values are written to the report.

- **Development** includes the five Phase 12.1 email images reconstructed from
  the original Sharp generator. Its non-RGBA text layer intentionally retains
  the tight black background. Other samples use RGBA glyphs.
- **Social** adds graphics to 15 development scenes. These are correlated
  stress tests. Do not pool their results with the independent holdout.
  Decorative ticket stripes are not encoded barcodes.
- **Holdout** uses distinct examples and should be evaluated after freezing
  detector changes. Use a new blind set for future tuning.
- The verification code sample is reported separately as unsupported.
  It is neither a negative nor a successful detection.

Count a hit only once per expected region with the same category and IoU
of at least 0.5. Extra predictions are false positives. Misses receive zero
coverage in the overall mean. IoU, excess and matched coverage use hits only.
Excess includes safety padding. Coverage measures rectangles, not character
recognition or the effectiveness of the final blur. Language labels describe
the scene, including any surrounding context. Timing includes OCR initialization
on the first input and excludes rendering and drawing overlays. Per-category
time covers whole images containing that category and can overlap.

## Windows comparison against 3df3c5f

The reference used the original services in an isolated archive with the same
evaluation scripts, installed packages, language cache and fonts.

| Split | TP / FP / FN before | TP / FP / FN after | F1 before | F1 after |
| --- | --- | --- | --- | --- |
| Development | 18 / 2 / 12 | 28 / 0 / 2 | 0.720 | 0.966 |
| Social | 10 / 1 / 7 | 12 / 1 / 5 | 0.714 | 0.800 |
| Holdout | 4 / 0 / 5 | 6 / 0 / 3 | 0.615 | 0.800 |

The local detector still missed Arabic-Indic digits in address, identity and phone
examples. The small, low-contrast holdout email was missed. These synthetic
results cannot establish real-world accuracy.

The separate full-pipeline benchmark (`node --experimental-test-module-mocks scripts/benchmark-scans.js 1`)
found 19 of 20 expected items including metadata. On the illustration, the
largest YOLOX objectness times person probability was about 0.00192 over 8400
anchors. The existing 0.4 cutoff rejects all candidates before non-maximum
suppression. The face was detected. No model or threshold changes were made.
