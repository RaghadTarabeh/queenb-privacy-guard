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

## Connected Arabic phone digits

At small sizes, antialiasing can fill the gap between two numerals in the
column projection. In the reported Linux contact case, a single wide span
failed glyph classification. Ten spans can also represent a valid landline
with a dash, so the count alone cannot justify splitting a digit.

Only the Arabic phone reader considers a second mask for ten spans. The
widest span must be at least 1.5 times as wide as every peer and at least
60% of the tallest span's height. The reader moves the midpoint threshold
toward the ink by one eighth of the intensity range, using the same crop.
This adds no Tesseract calls. A readable wide glyph keeps its original
segmentation.

The new mask must produce eleven spans. Only the wide span may split, into
two substantial, vertically overlapping shapes. Every other span, including
each small zero dot, must retain a single core with at least half its width
and height. The reader requires seven subscriber digits, a thin horizontal
dash and a three-digit mobile prefix beginning with 05 in visual order.
The existing Arabic glyph checks (maximum distance 0.24 and uniqueness
margin 0.035), RTL group reversal and phone validation still apply. The
masking box uses the original ink extent, including faint edges.

Solid joins, multiple merges, disappearing dots and unclear separators
can still prevent recovery. The reader does not infer missing digits.

Run from `server` with local OCR models installed.

```sh
node --experimental-test-module-mocks --test test/connectedPhone.test.js test/contactPhone.test.js test/labelledDigits.test.js
node test/fixtures/contactPhone.js
```

The connected-phone test simulates the reported Linux widths with fixed
glyph masks and mocked OCR proposals. It checks both contrast polarities,
colored contacts, masking, full bounds, call counts and rejection of noise.
The contact fixture runner uses native rendering and real local OCR,
including `hold-10`. Run it on Linux to verify the platform-specific result.

## Location box refinement (Issue #10)

Tesseract can recognize both words on an Arabic sign while reporting word
boxes that extend far above and below the text. In the reported Linux example,
the text occupied 171 × 43 pixels, but the padded box measured 174 × 91.
It covered all the text and still scored only 0.4644 IoU. Measure both coverage
and excess area so that tightening a box cannot hide a clipped dot.

### How the scanner protects the text

The scanner considers street signs, addresses and house numbers after crop
projection and deduplication. It keeps the horizontal bounds, classification,
confidence and masked text unchanged. Refinement uses no additional OCR calls.

1. Inspect the oriented grayscale image inside the proposed box. Reuse the
   phone detector's pixel buffer when available. The top-left pixel supplies
   the background value. A change in either outer padding strip cancels the
   trim. Even a single faint pixel elsewhere extends the foreground bounds.
2. Require at least three rows, each with at least three separate runs of
   pixels that differ from the background by 48 or more on the 8-bit scale.
   The first and last foreground rows include detached dots, diacritics,
   nearby digits and any intervening lines. Keep the existing two-pixel
   padding on each side. The proposed height including padding must be at
   most 75% of the original height.
3. Validate the candidate against the original image decoded as 8-bit sRGB
   with the same EXIF orientation. A red mark and a gray background can
   produce identical grayscale values. Map the proposed margins back to the
   source pixel grid, rounding outwards and checking the padding too.
   Every pixel in both margins must match the background in all three color
   channels. A single mismatch preserves the entire original box.

The color buffer is decoded at most once per scan, only for a candidate that
would shrink. It stays in memory and never enters the report. If decoding
fails, any pixel is transparent, or the source exceeds the native color
budget of 4 million pixels, the scanner retains the original boxes. This
avoids relying on a downsampled image to rule out a small colored mark.
Noise, gradients and weak contrast can leave extra background covered.
The check cannot restore text already outside the OCR box or recover detail
lost in the source encoding.

### Reproducing the checks

Run these commands from `server` with the server dependencies installed.
The performance benchmark uses a temporary local HTTP server with Vision
and database storage disabled.

```powershell
node --experimental-test-module-mocks --test test/locationBounds.test.js test/location.test.js test/localization.test.js
node test/fixtures/location-eval.js
node --experimental-test-module-mocks scripts/evaluate-ocr.js development rgb-check
node --experimental-test-module-mocks scripts/benchmark-ocr.js 4
node --experimental-test-module-mocks --test "test/**/*.test.js"
```

`locationBounds.test.js` supplies synthetic pixels and mocked OCR word boxes.
It tests equal-luminance marks on gray and dark backgrounds, faint detached
marks, transparent pixels, adjacent text, image edges, multiline addresses
and EXIF rotation. With the reported Linux coordinates, the simulated box
changes from `(69, 38, 174, 91)` to `(69, 63, 174, 47)` in pixel units
`(x, y, width, height)`. The expected IoU is 0.8991 with full coverage and
left, top, right and bottom margins of 1, 2, 2 and 2 pixels.

`location-eval.js` renders text with the host fonts and runs real local OCR.
It checks IoU of at least 0.50 and margins from 0 through 3 pixels for
matched regions. On Windows the Arabic sign scored 0.916 in the verification
run. The coordinate simulation exercises the reported failure geometry.
Run the real evaluation on Linux separately to verify that platform's output.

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
