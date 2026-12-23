import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const read = (path) => readFileSync(new URL(`../public/${path}`, import.meta.url), "utf8");
const manifest = JSON.parse(read("manifest.json"));
const content = read("whatsapp/content.js");

const photo = { name: "a.jpg", type: "image/jpeg" };

// Loads content.js with a small fake page.
function load(id = "extension") {
  const page = { listeners: {}, elements: [], timers: [], panel: null };
  const element = (tag) => {
    const handlers = {};
    const node = {
      tag, style: {}, isConnected: true, append() {}, remove() {}, setAttribute() {},
      addEventListener: (type, handler) => { handlers[type] = handler; },
      press: () => handlers.click(), fire: (type) => handlers[type]?.({}),
      showModal() { page.panel = true; },
      attachShadow: () => element("shadow"),
    };
    page.elements.push(node);
    return node;
  };
  class MessageChannel { port1 = page.port = { close() {} }; port2 = {}; }
  class DataTransfer { files = []; items = { add: (file) => this.files.push(file) }; }
  class File { constructor(name) { this.name = name; this.type = "image/jpeg"; } }
  vm.runInNewContext(content, {
    window: { addEventListener: (type, handler, capture) => { page.listeners[type] = { handler, capture }; } },
    document: { createElement: element, documentElement: { lang: "en", append() {} } },
    chrome: { runtime: { id, getURL: (path) => `chrome-extension://id/${path}` } },
    Event: class { constructor(type) { this.type = type; } },
    MessageChannel, DataTransfer, File, URL: Object.assign(function () { return { origin: "x" }; }, { createObjectURL: () => "blob:x", revokeObjectURL() {} }),
    setTimeout: (run, ms) => page.timers.push({ run, ms }), clearTimeout() {},
  });
  page.File = File;
  page.button = (label) => page.elements.findLast((node) => node.tag === "button" && node.textContent === label);
  page.text = () => page.elements.findLast((node) => node.tag === "p")?.textContent;
  return page;
}

// What the browser does when a file is chosen: "input", then "change". Returns what WhatsApp saw.
function choose(page, files, { type = "file", events = ["input", "change"] } = {}) {
  const seen = [];
  const send = (event) => {
    let stopped = false;
    page.listeners[event.type].handler({
      type: event.type, composedPath: () => [input], stopImmediatePropagation: () => { stopped = true; },
    });
    if (!stopped) seen.push(`${event.type}:${input.files?.[0]?.name ?? "empty"}`);
  };
  const input = {
    type, files, isConnected: true, dispatchEvent: send,
    set value(_) { this.files = []; },
  };
  for (const event of events) send({ type: event });
  return { input, seen };
}
const settled = () => new Promise((resolve) => setImmediate(resolve));

test("WhatsApp gets neither event of one photo, and one panel opens", () => {
  const page = load();
  assert.equal(page.listeners.input.capture, true);
  assert.equal(page.listeners.change.capture, true);
  const { seen, input } = choose(page, [photo]);
  assert.deepEqual(seen, []);
  assert.equal(input.files.length, 0);
  assert.equal(page.elements.filter((node) => node.tag === "dialog").length, 1);
});

test("a change event without an input event is held too", () => {
  const page = load();
  assert.deepEqual(choose(page, [photo], { events: ["change"] }).seen, []);
  assert.equal(page.panel, true);
});

test("the photo is handed over once, and only after the user's choice", async () => {
  for (const [choice, name] of [
    [(page) => ({ action: "original" }), "a.jpg"],
    [(page) => ({ action: "protected", file: new page.File("protected-photo.jpg") }), "protected-photo.jpg"],
  ]) {
    const page = load();
    const { seen } = choose(page, [photo]);
    page.port.onmessage({ data: { action: "ready" } });
    await settled();
    assert.deepEqual(seen, []);
    page.port.onmessage({ data: choice(page) });
    await settled();
    assert.deepEqual(seen, [`input:${name}`, `change:${name}`]);
  }
});

test("cancel, Escape and an automatic clean message attach nothing", async () => {
  for (const act of [
    (page) => page.port.onmessage({ data: { action: "cancel" } }),
    (page) => page.elements.find((node) => node.tag === "dialog").fire("cancel"),
    (page) => page.port.onmessage({ data: { action: "clean" } }),
  ]) {
    const page = load();
    const { seen } = choose(page, [photo]);
    act(page);
    await settled();
    assert.deepEqual(seen, []);
  }
});

test("a panel that doesn't open keeps the photo back until the user decides", async () => {
  const page = load();
  const { seen } = choose(page, [photo]);
  page.timers.find(({ ms }) => ms === 5000).run();
  await settled();
  assert.deepEqual(seen, []);
  assert.match(page.text(), /NOT checked/);
  page.button("Attach without checking").press();
  assert.deepEqual(seen, ["input:a.jpg", "change:a.jpg"]);
});

test("an updated extension also asks before it attaches anything", () => {
  const page = load(null);
  const { seen } = choose(page, [photo]);
  assert.deepEqual(seen, []);
  assert.equal(page.panel, null);
  assert.match(page.text(), /Refresh this page/);
  page.button("Cancel").press();
  assert.deepEqual(seen, []);
});

test("the same input can be used again", async () => {
  const page = load();
  choose(page, [photo]);
  page.port.onmessage({ data: { action: "cancel" } });
  await settled();
  assert.deepEqual(choose(page, [photo]).seen, []);
  assert.equal(page.elements.filter((node) => node.tag === "dialog").length, 2);
});

test("documents, text fields and several files are left to WhatsApp", () => {
  const page = load();
  assert.equal(choose(page, [{ name: "a.pdf", type: "application/pdf" }]).seen.length, 2);
  assert.equal(choose(page, undefined, { type: "text" }).seen.length, 2);
  assert.equal(choose(page, [photo, photo]).seen.length, 2);
  assert.equal(page.panel, null);
  assert.match(page.text(), /NOT checked/);
});

test("the integration runs only on WhatsApp Web and needs no extra API permissions", () => {
  assert.deepEqual(manifest.host_permissions, ["http://localhost:5000/*"]);
  assert.equal(manifest.permissions, undefined);
  for (const entry of [...manifest.content_scripts, ...manifest.web_accessible_resources]) {
    assert.deepEqual(entry.matches, ["https://web.whatsapp.com/*"]);
  }
});

test("the page scripts never read chats, storage or the network, and never press a button", () => {
  for (const source of [content, read("whatsapp/pageHook.js")]) {
    assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|WebSocket|localStorage|indexedDB|cookie|innerText|innerHTML|webpack|\.click\(\)/);
  }
});

test("the page scripts use the colours of the shared theme", () => {
  const theme = readFileSync(new URL("../src/theme.css", import.meta.url), "utf8");
  const tokens = {
    accent: "purple", onAccent: "on-accent", page: "page", surface: "surface", text: "text", border: "popover-border",
  };
  for (const [name, token] of Object.entries(tokens)) {
    const colour = theme.match(new RegExp(`--${token}: (#[0-9a-f]{6});`))[1];
    assert.match(content, new RegExp(`${name}: "${colour}"`));
  }
});
