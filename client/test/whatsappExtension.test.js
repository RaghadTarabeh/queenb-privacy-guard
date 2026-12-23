import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const read = (path) => readFileSync(new URL(`../public/${path}`, import.meta.url), "utf8");
const manifest = JSON.parse(read("manifest.json"));
const content = read("whatsapp/content.js");

const photo = { name: "a.jpg", type: "image/jpeg" };

// Loads content.js with a small fake page and returns its change listener.
function load(id = "extension") {
  let listener;
  const opened = [];
  const element = (tag) => ({
    tag, style: {}, isConnected: true, append() {}, remove() {}, setAttribute() {}, addEventListener() {},
    showModal() { opened.push("panel"); },
    attachShadow: () => element("shadow"),
  });
  class MessageChannel { port1 = { close() {} }; port2 = {}; }
  vm.runInNewContext(content, {
    window: { addEventListener: (type, handler, capture) => { listener = { type, handler, capture }; } },
    document: { createElement: element, documentElement: { lang: "en", append() {} } },
    chrome: { runtime: { id, getURL: (path) => `chrome-extension://id/${path}` } },
    MessageChannel, URL, setTimeout: () => 0, clearTimeout() {},
  });
  return { listener, opened };
}

function choose(listener, files, type = "file") {
  const input = { type, files, value: "chosen", isConnected: true };
  let stopped = false;
  listener.handler({ composedPath: () => [input], stopImmediatePropagation: () => { stopped = true; } });
  return { stopped, input };
}

test("one photo is held back from WhatsApp and the panel opens", () => {
  const { listener, opened } = load();
  assert.equal(listener.type, "change");
  assert.equal(listener.capture, true);
  const { stopped, input } = choose(listener, [photo]);
  assert.equal(stopped, true);
  assert.equal(input.value, "");
  assert.deepEqual(opened, ["panel"]);
});

test("an updated extension never blocks a photo on a page that wasn't refreshed", () => {
  const { listener, opened } = load(null);
  assert.equal(choose(listener, [photo]).stopped, false);
  assert.deepEqual(opened, []);
});

test("documents, text fields and several files are left to WhatsApp", () => {
  const { listener, opened } = load();
  assert.equal(choose(listener, [{ name: "a.pdf", type: "application/pdf" }]).stopped, false);
  assert.equal(choose(listener, undefined, "text").stopped, false);
  assert.equal(choose(listener, [photo, photo]).stopped, false);
  assert.deepEqual(opened, []);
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
