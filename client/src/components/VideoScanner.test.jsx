import { afterEach, beforeEach, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ cursor: 0, values: [], language: "en" }));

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
vi.mock("../context/LanguageContext.jsx", () => ({ useLanguage: () => ({ language: hooks.language }) }));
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

function textContent(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join("");
  return node?.props?.children ? textContent(node.props.children) : "";
}

beforeEach(() => {
  hooks.cursor = 0;
  hooks.values = [];
  hooks.language = "en";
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

it("labels suggested screens as possible findings visibly and accessibly", async () => {
  hooks.language = "he";
  scanVideo.mockResolvedValue({
    findings: [{
      type: "screen",
      suggested: true,
      startTimestamp: 0,
      endTimestamp: 0,
      frames: [{ timestamp: 0, boxes: [null] }],
    }],
    failures: [],
    successfulFrameCount: 1,
    cancelled: false,
  });
  const tree = renderScanner();
  await element(tree, node => node.type === "input").props.onChange({
    currentTarget: { files: [new Blob(["video"], { type: "video/mp4" })], value: "video" },
  });
  const button = element(renderScanner(), node =>
    node.type === "button" && node.props?.className?.startsWith("video-finding"));

  expect(textContent(button)).toContain("מסך אפשרי");
  expect(button.props["aria-label"]).toContain("מסך אפשרי");
});

it.each([
  ["he", "לא ניתן היה לבדוק את הפריים בשנייה 2."],
  ["ar", "تعذر فحص الإطار عند الثانية 2."],
])("shows only localized frame errors in %s", async (language, translatedError) => {
  hooks.language = language;
  const rawError = "HTTP 500: detector private details";
  scanVideo.mockResolvedValue({
    findings: [],
    failures: [{ timestamp: 2, error: rawError }],
    successfulFrameCount: 0,
    cancelled: false,
  });
  const tree = renderScanner();
  await element(tree, node => node.type === "input").props.onChange({
    currentTarget: { files: [new Blob(["video"], { type: "video/mp4" })], value: "video" },
  });
  const output = textContent(renderScanner());

  expect(output).toContain(translatedError);
  expect(output).not.toContain(rawError);
});
