import { test } from "node:test";
import assert from "node:assert/strict";
import { activeFilterCount, belowUnitCount, chooseMaterial, materialQuantity, extraUsed, filterText, matchesFilters, NO_FILTERS, packedText } from "../../lib/packaging-list";

const row = { issue_date: "2026-11-25", department: "store" };

test("the date filter includes both ends", () => {
  assert.equal(matchesFilters(row, NO_FILTERS), true);
  assert.equal(matchesFilters(row, { from: "2026-11-25", to: "2026-11-25", department: "" }), true);
  assert.equal(matchesFilters(row, { from: "2026-11-26", to: "", department: "" }), false);
  assert.equal(matchesFilters(row, { from: "", to: "2026-11-24", department: "" }), false);
});

test("the department filter", () => {
  assert.equal(matchesFilters(row, { ...NO_FILTERS, department: "store" }), true);
  assert.equal(matchesFilters(row, { ...NO_FILTERS, department: "production" }), false);
});

test("the filter line written on the downloads", () => {
  assert.equal(filterText(NO_FILTERS), undefined);
  const f = { from: "2026-11-19", to: "2026-12-17", department: "rnd" };
  assert.equal(filterText(f), "Issued from 19-11-2026 to 17-12-2026 · Department: R&D");
  assert.equal(filterText({ ...NO_FILTERS, to: "2026-12-17" }), "Issued up to 17-12-2026");
  assert.equal(activeFilterCount(f), 3);
});

test("packed quantity wording", () => {
  assert.deepEqual(packedText({ department: "store", unit_count: "25", pack_size: "100 ml" }), { count: "25", word: "packs", detail: "100 ml each" });
  assert.equal(packedText({ department: "rnd", unit_count: 1, pack_size: "500 nos" }).word, "pack");
  assert.deepEqual(packedText({ department: "production", unit_count: "9", pack_size: "9 kg" }), { count: "9 kg", word: "", detail: "bulk" });
});

test("extra material is counted only for counted units", () => {
  assert.equal(extraUsed("26", "nos", "25"), 1);
  assert.equal(extraUsed("25", "bottle", "25"), 0);
  assert.equal(extraUsed("24", "nos", "25"), 0);
  assert.equal(extraUsed("26", "ml", "25"), 0);
});

const blank = { itemId: "", quantity: "", unit: "" };

test("a counted material follows the unit count until a quantity is typed", () => {
  const m = chooseMaterial(blank, "a", "nos");
  assert.equal(materialQuantity(m, "25"), "25");
  assert.equal(materialQuantity(m, "30"), "30");
  const typed = { ...m, quantity: "26", auto: false };
  assert.equal(materialQuantity(typed, "30"), "26");
  assert.equal(materialQuantity(chooseMaterial(typed, "b", "bottle"), "30"), "26");
});

test("a weighed material, or one without a unit, is left blank", () => {
  assert.equal(materialQuantity(chooseMaterial(blank, "a", "kg"), "25"), "");
  assert.equal(materialQuantity(chooseMaterial(blank, "a", null), "25"), "");
  assert.equal(materialQuantity(chooseMaterial(chooseMaterial(blank, "a", "nos"), "b", "ml"), "25"), "");
  assert.equal(materialQuantity(chooseMaterial(chooseMaterial(blank, "a", "nos"), "", undefined), "25"), "");
});

test("the reminder for a typed quantity below the unit count", () => {
  const typed = { itemId: "a", quantity: "26", unit: "nos", auto: false };
  assert.equal(belowUnitCount(typed, "30"), true);
  assert.equal(belowUnitCount(typed, "26"), false);
  assert.equal(belowUnitCount({ ...typed, unit: "g" }, "30"), false);
  assert.equal(belowUnitCount({ ...typed, auto: true }, "30"), false);
  assert.equal(belowUnitCount(typed, ""), false);
});
