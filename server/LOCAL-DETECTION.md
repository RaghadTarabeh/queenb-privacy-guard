# Local face and person detection

Run these commands in the server directory. Windows x64 with Node 26 was tested. Use npm in place of npm.cmd on other platforms. The Windows CPU binaries ship with onnxruntime-node. Skipping install scripts avoids optional GPU setup.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run models:setup
node scripts/check-people.js
node --experimental-test-module-mocks --test test/*.test.js
```

The setup command fetches only missing files from [OpenCV Zoo at the pinned revision](https://github.com/opencv/opencv_zoo/tree/48b10fa505aeb51fbd127fc60a5c660040e823b7/models). It checks the byte count and SHA-256 from the upstream Git LFS pointers before installation. See [the manifest](src/services/modelFiles.js) for the full digests. The models remain under the ignored server/local-models directory. For offline setup, copy the two verified files into that directory. Keep the upstream licenses with any redistributed model copies.

| Task | File | Bytes | License |
|---|---|---:|---|
| Face | face_detection_yunet_2023mar.onnx | 232589 | [MIT](https://github.com/opencv/opencv_zoo/blob/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/face_detection_yunet/LICENSE) |
| Person | object_detection_yolox_2022nov.onnx | 35858002 | [Apache 2.0](https://github.com/opencv/opencv_zoo/blob/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/object_detection_yolox/LICENSE) |

If a checksum fails, quarantine the bad file outside the project and repeat setup. Restart the server after replacing an already loaded model. The scan path never downloads weights. No OpenAI credentials are needed for local inference. Use the tesseract provider and leave VISION_ENABLED disabled for local-only scans. External Vision remains a separate feature with its own consent controls.

The real-model check generates a synthetic illustration in memory, reports confidence and approximate IoU, and requires both models to run. Misses are printed. This is a smoke test, not a real-world accuracy benchmark. The automated geometry tests use mock model outputs. Native Windows ONNX Runtime builds may emit diagnostics or telemetry. Node permission tests cover JavaScript APIs only. For strict offline deployment, enforce network isolation for the process at the OS level.

## API

In tesseract mode, inspect metadata.peopleDetection.face and metadata.peopleDetection.person. Each is one of ok, missing, failed, invalid_image, timeout or busy. Only ok means the check completed. A successful empty result cannot guarantee that nobody is visible. Missing coverage adds a review reminder and cannot produce a safe rating. One scan per process uses the detector at a time. A concurrent scan still runs the other checks and reports busy rather than queuing images. The 15 second deadline covers the local people detector only. It releases the caller when the JS event loop can run. It cannot interrupt a native kernel and keeps the slot busy until completion.

Both face and person entries remain independently selectable. Use each finding's box on the oriented image. Multiply x and width by the displayed image width and y and height by its height. Ignore unboxed warnings for blur. The detector accepts a padding option as a fraction of each face dimension per edge, default 0.08, clamped to 0–0.25. Use detectPeople(buffer, { padding: 0.1 }) to override it. NMS uses unpadded boxes. Spatial pairing only reduces repeated advice and has no identity meaning.

The model inputs share one oriented RGB resize, padded along the right and bottom to 640 by 640. Only face scores and rectangles, COCO person scores and rectangles, and the screen classes described below are used. No identity, consent status, crops or image features are stored.

## Possible screens

The person model also knows three COCO classes for screens: tv (62), laptop (63) and cell phone (67). decodeScreens reads them from the output that the person check already produced, so there is no extra model, dependency or inference. The confidence limit is 0.4, the same as for people. The result is a suggestion with low severity, not a finding: the model recognizes the device and not what it shows.

When a photo has a possible screen, screenService.js reads the two largest regions again. It crops the original photo, measures the direction of the text rows, turns the crop upright, enlarges it up to 3 times (2000 pixels at most) and runs the English reader once. If almost nothing is readable it turns the crop again, up to three reads for the whole photo. Only payment cards, phones, emails and ID numbers are accepted, with the same rules and confidence limit as the full photo.

Known limits: a strongly slanted screen can be suggested without its text being read, an upside-down or steeply turned laptop can be missed, a blank screen is still suggested, and an object shaped like a phone, such as a power adapter, can be suggested by mistake.

## Coverage evaluation

Run in server with local weights installed.

```powershell
node scripts/evaluate-coverage.js --baseline
node scripts/evaluate-coverage.js --preview
```

The first command uses the earlier symmetric 8% face margin and estimates symmetric alternatives. The second uses the production setting, adding 10% of raw face height above the face only. Pass forehead: 0 to disable this addition. Setting padding to zero disables both margins. The baseline option compares padding with the current decoder. The earlier decoder was separately evaluated before changing class selection.

The script accepts only its own generated fixtures. Each ignored test-output PNG shows the original, green reference and magenta predictions, then a simulated opaque mask of all detected regions. Coordinates use the canvas's independent rounding. A same-class match requires IoU of at least 0.5. Matching maximizes the number of one-to-one matches. Mean IoU, coverage (intersection over reference area) and excess (outside area over prediction area) use matched regions. Overall coverage also counts each miss as zero. Face rectangles approximate the drawn ovals. Text rectangles use rendered layer extents. Multiline addresses count once per line. Repeated drawings are correlated. This measures region geometry, not readability, security or real-world recall.

The [OpenCV Zoo demo](https://github.com/opencv/opencv_zoo/blob/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/object_detection_yolox/demo.py) uses floor dimensions and OpenCV linear interpolation. Sharp's shared resize uses its own rounding and filter. Testing floor dimensions and Sharp linear on the original scenes left the person count at one of six. Peak person scores before NMS were 0.00192, 0.49721, 0.06631 and 0.00172. The demo uses 0.5 for both confidence and NMS. We retain 0.4 and 0.6. The local decoder now follows the [reference argmax](https://github.com/opencv/opencv_zoo/blob/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/object_detection_yolox/yolox.py) before person filtering. This prevents runner-up class errors. It did not recover missed bodies.

The local reference origin/feature/image-blur at 5aee9c6 builds auto IDs after filtering boxed findings and defaults all to SOLID. That level applies three averaging passes with size 25. The current branch selects high/medium boxed indexes and its hideArea is a stub. Overlapping person buttons may cover smaller face buttons. Verify keyboard and pointer access, browser EXIF handling and downloaded pixels in the UI before relying on the result.

## Person scale evaluation

Run these commands separately in the server folder. Both use local ONNX weights, the same in-memory drawings and the same matching threshold. They do not load the web server, database or Vision.

```powershell
node scripts/people-holdout.js --single-scale
node scripts/people-holdout.js
```

Use the earlier evaluate-coverage.js scenes for development. Keep people-holdout.js separate from tuning. The holdout includes original vector drawings with approximate visible rectangles, three negative scenes, and a separate printed-figure probe. The printed figure is excluded from subject metrics and reported separately. Repeated variants of one illustration cannot establish photographic performance.

YOLOX always receives a 640 by 640 tensor. On the development drawings, changing the score threshold to 0.25 or NMS to 0.45 individually did not improve on 1 of 13 person matches. Reducing the content to 384, 320 and 256 pixels gave 1, 2 and 4 matches respectively. YuNet keeps its original input. When there are at least two face detections and fewer person detections, a second YOLOX pass uses a 256-pixel long side with the same 114 letterbox fill. The extra pass costs one resize and inference. It shares the session and deadline. Proposals must pass the same score checks and IoU suppression. Face boxes never determine body coordinates. No fallback is attempted for a single missed body. A failed retry retains existing detections and marks person coverage incomplete.

## Native diagnostics

The service sets ORT_DISABLE_TELEMETRY=1 before importing the native runtime. [ORT 1.31.1 environment handling](https://github.com/microsoft/onnxruntime/blob/v1.31.1/onnxruntime/core/platform/telemetry_environment.h#L258-L265) and [1DS initialization](https://github.com/microsoft/onnxruntime/blob/v1.31.1/onnxruntime/core/platform/telemetry_1ds.cc#L361-L370) document the process-wide opt-out. Keep this module as the first native runtime loader. The device ID warning disappeared in fresh processes. This does not verify network isolation.
