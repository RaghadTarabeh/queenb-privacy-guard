import { afterEach, beforeEach, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ cursor: 0, values: [] }));

vi.mock("react", async (importOriginal) => {
  const react = await importOriginal();
  return {
    ...react,
    useEffect: () => {},
    useRef(initial) {
      const index = hooks.cursor++;
      if (!(index in hooks.values)) hooks.values[index] = { current: initial };
      return hooks.values[index];
    },
    useState(initial) {
      const index = hooks.cursor++;
      if (!(index in hooks.values)) hooks.values[index] = initial;
      return [
        hooks.values[index],
        (value) => {
          hooks.values[index] = typeof value === "function" ? value(hooks.values[index]) : value;
        },
      ];
    },
  };
});
vi.mock("../context/LanguageContext.jsx", () => ({ useLanguage: () => ({ language: "en" }) }));
vi.mock("../utils/videoScan.js", () => ({
  scanVideo: vi.fn(),
  videoResultStatuses: () => [],
}));

import VideoScanner from "./VideoScanner.jsx";
import { scanVideo } from "../utils/videoScan.js";

function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !node.type) return [];
  return [node, ...elements(node.props?.children)];
}

function element(tree, predicate) {
  return elements(tree).find(predicate);
}

function renderScanner() {
  hooks.cursor = 0;
  return VideoScanner({});
}

function boxCount(tree) {
  return elements(tree).filter(node => node.props?.className === "video-detection-box").length;
}

beforeEach(() => {
  hooks.cursor = 0;
  hooks.values = [];
  vi.resetAllMocks();
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:video"),
    revokeObjectURL: vi.fn(),
  });
});
afterEach(() => vi.unstubAllGlobals());

it("shows boxes only after selection and clears them on play, seek, or a new video", async () => {
  const finding = {
    type: "phone",
    startTimestamp: 0,
    endTimestamp: 0,
    frames: [{ timestamp: 0, boxes: [{ x: 0.1, y: 0.2, width: 0.3, height: 0.4 }] }],
  };
  scanVideo.mockResolvedValue({
    findings: [finding], failures: [], successfulFrameCount: 1, cancelled: false,
  });
  const file = new Blob(["video"], { type: "video/mp4" });
  const video = { currentTime: 0, pause: vi.fn() };
  let tree = renderScanner();
  const input = element(tree, node => node.type === "input");
  await input.props.onChange({ currentTarget: { files: [file], value: "video" } });
  tree = renderScanner();
  hooks.values[0].current = video;
  expect(boxCount(tree)).toBe(0);

  element(tree, node => node.type === "button" && node.props?.className?.startsWith("video-finding")).props.onClick();
  tree = renderScanner();
  expect(boxCount(tree)).toBe(1);
  element(tree, node => node.type === "video").props.onSeeking();
  tree = renderScanner();
  expect(boxCount(tree)).toBe(1);

  video.currentTime = 1;
  element(tree, node => node.type === "video").props.onSeeking();
  tree = renderScanner();
  expect(boxCount(tree)).toBe(0);

  element(tree, node => node.type === "button" && node.props?.className?.startsWith("video-finding")).props.onClick();
  tree = renderScanner();
  element(tree, node => node.type === "video").props.onPlay();
  tree = renderScanner();
  expect(boxCount(tree)).toBe(0);

  element(tree, node => node.type === "button" && node.props?.className?.startsWith("video-finding")).props.onClick();
  tree = renderScanner();
  await element(tree, node => node.type === "input").props.onChange({
    currentTarget: { files: [file], value: "video" },
  });
  expect(boxCount(renderScanner())).toBe(0);
});
