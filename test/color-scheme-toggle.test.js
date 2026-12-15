import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { colorSchemeSource } from "./helpers/scripts.js";

// The color-scheme toggle's script, run against stand-ins for the few
// browser objects it uses.

/** An element with attributes, `hidden`, and event listeners. */
function element() {
  const attributes = new Map();
  const listeners = {};
  return {
    hidden: true,
    attributes,
    listeners,
    getAttribute: (name) => (attributes.has(name) ? attributes.get(name) : null),
    setAttribute: (name, value) => attributes.set(name, String(value)),
    removeAttribute: (name) => attributes.delete(name),
    addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
    dispatch: (type) => (listeners[type] ?? []).forEach((listener) => listener()),
  };
}

/**
 * Runs the script as the head of a page does, then fires DOMContentLoaded.
 *
 * @param {{ systemDark?: boolean, stored?: string, storage?: boolean, button?: boolean, loaded?: boolean }} options
 *   `storage: false` makes every localStorage call throw, as when storage is
 *   blocked. `loaded: false` stops before DOMContentLoaded.
 */
function page({ systemDark = false, stored, storage = true, button = true, loaded = true } = {}) {
  const items = new Map(stored === undefined ? [] : [["color-scheme", stored]]);
  const blocked = () => {
    throw new Error("SecurityError");
  };
  const localStorage = storage
    ? {
        getItem: (key) => (items.has(key) ? items.get(key) : null),
        setItem: (key, value) => items.set(key, String(value)),
        removeItem: (key) => items.delete(key),
      }
    : { getItem: blocked, setItem: blocked, removeItem: blocked };
  const system = { matches: systemDark, ...element() };
  const root = element();
  const toggle = button ? element() : null;
  const document = { documentElement: root, querySelector: () => toggle, ...element() };
  const window = { matchMedia: () => system };
  vm.runInNewContext(colorSchemeSource, { window, document, localStorage });
  if (loaded) document.dispatch("DOMContentLoaded");
  return {
    items,
    toggle,
    theme: () => root.getAttribute("data-theme"),
    pressed: () => toggle.getAttribute("aria-pressed"),
    click: () => toggle.dispatch("click"),
    setSystem(dark) {
      system.matches = dark;
      system.dispatch("change");
    },
  };
}

test("without a stored choice the page follows the system, and the button shows it", () => {
  for (const systemDark of [false, true]) {
    const p = page({ systemDark });
    assert.equal(p.theme(), null);
    assert.equal(p.toggle.hidden, false);
    assert.equal(p.pressed(), String(systemDark));
  }
});

test("a stored choice is applied before the page has loaded", () => {
  assert.equal(page({ stored: "dark", loaded: false }).theme(), "dark");
  assert.equal(page({ systemDark: true, stored: "light", loaded: false }).theme(), "light");
  const p = page({ stored: "dark" });
  assert.equal(p.pressed(), "true");
});

test("a stored value other than light or dark is ignored", () => {
  const p = page({ stored: "sepia" });
  assert.equal(p.theme(), null);
  assert.equal(p.pressed(), "false");
});

test("a click stores the other scheme, and a second click returns to the system", () => {
  const p = page();
  p.click();
  assert.equal(p.theme(), "dark");
  assert.equal(p.items.get("color-scheme"), "dark");
  assert.equal(p.pressed(), "true");
  p.click();
  assert.equal(p.theme(), null);
  assert.equal(p.items.has("color-scheme"), false);
  assert.equal(p.pressed(), "false");
});

test("on a dark system a click stores light", () => {
  const p = page({ systemDark: true });
  p.click();
  assert.equal(p.theme(), "light");
  assert.equal(p.items.get("color-scheme"), "light");
  assert.equal(p.pressed(), "false");
});

test("a change of the system preference updates the button", () => {
  const p = page();
  p.setSystem(true);
  assert.equal(p.pressed(), "true");
  // A stored choice still wins.
  p.click();
  assert.equal(p.theme(), "light");
  p.setSystem(false);
  assert.equal(p.theme(), "light");
  assert.equal(p.pressed(), "false");
});

test("without storage the toggle still works for the page", () => {
  const p = page({ storage: false });
  assert.equal(p.theme(), null);
  p.click();
  assert.equal(p.theme(), "dark");
  assert.equal(p.pressed(), "true");
});

test("a page without the button only applies the stored choice", () => {
  const p = page({ stored: "dark", button: false });
  assert.equal(p.theme(), "dark");
});
