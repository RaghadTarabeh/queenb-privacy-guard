import { describe, expect, it } from "vitest";
import { markExtensionPopup } from "./popup.js";

function fakeRoot() {
  const classes = new Set();
  return {
    classes,
    classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) },
  };
}

describe("markExtensionPopup", () => {
  it("marks the page inside the Chrome extension popup", () => {
    const root = fakeRoot();
    expect(markExtensionPopup(root, "chrome-extension:")).toBe(true);
    expect(root.classes.has("popup")).toBe(true);
  });

  it.each(["http:", "https:", "file:"])("leaves the website layout alone on %s", (protocol) => {
    const root = fakeRoot();
    expect(markExtensionPopup(root, protocol)).toBe(false);
    expect(root.classes.has("popup")).toBe(false);
  });
});
