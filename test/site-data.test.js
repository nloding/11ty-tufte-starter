// The user's site.js keeps every field of the shipped one, which the templates
// read. After a theme update, this names the fields to add.
import assert from "node:assert/strict";
import { test } from "node:test";
import site from "../src/_data/site.js";
import { site as shippedSite } from "./helpers/site.js";

/** The dotted names of the fields in `shipped` that `data` lacks. */
function missingFields(data, shipped, prefix = "") {
  return Object.entries(shipped).flatMap(([key, value]) => {
    if (data?.[key] === undefined) return [prefix + key];
    // An object with `other` is a count string, which may also be a string.
    const nested = value && typeof value === "object" && !Array.isArray(value) && !("other" in value);
    return nested ? missingFields(data[key], value, `${prefix}${key}.`) : [];
  });
}

test("src/_data/site.js has every field the theme reads", () => {
  assert.deepEqual(missingFields(site, shippedSite), []);
});

test("the field check descends into objects, and allows extra fields and both count string forms", () => {
  const shipped = { title: "", nav: [], author: { name: "", email: "" }, text: { count: { one: "", other: "" } } };
  assert.deepEqual(missingFields({ title: "", extra: 1, author: { name: "" }, text: { count: "{count}" } }, shipped), ["nav", "author.email"]);
});
