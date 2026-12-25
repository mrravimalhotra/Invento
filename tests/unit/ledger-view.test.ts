import { test } from "node:test";
import assert from "node:assert/strict";
import { movementReason, reasonFiltersFor, stockCardTotals } from "../../lib/ledger-reasons";
import { groupPacked, type PackedIssue } from "../../lib/packed-groups";
import { categoriesOf, parseStockType, stockTypeOf } from "../../lib/stock-types";

const m = (event_type: string, reference_type: string | null, extra = {}) => movementReason({ event_type, reference_type, ...extra });

test("a movement that undoes another one says so", () => {
  assert.equal(m("push", "purchase").label, "Purchase");
  assert.equal(m("pull", "purchase").label, "Purchase reopened \u2013 removed");
  assert.deepEqual(m("push", "qc_sample"), { label: "Purchase reopened \u2013 returned", detail: "QC sample" });
  assert.deepEqual(m("push", "packaging", { reason: "Void of PKG-0025: xyz" }), { label: "Void \u2013 returned", detail: "PKG-0025: xyz" });
  assert.equal(m("pull", "packaged_fp_yield", { reason: "Void of PKG-0025: xyz" }).label, "Void \u2013 removed");
});

test("plain reasons", () => {
  assert.equal(m("pull", "fp_packaging_pull", { department: "store" }).label, "Used for packing");
  assert.equal(m("pull", "fp_packaging_pull", { department: "production" }).label, "Issued to Production");
  assert.deepEqual(m("wastage", "purchase", { reason: "damage" }), { label: "Wastage", detail: "damage" });
  assert.equal(m("pull", "some_new_type").label, "Some new type");
  assert.equal(m("push", null).label, "Stock in");
});

const row = (day: string, event_type: string, reference_type: string, quantity: number) => ({ event_at: `${day}T10:00:00+05:30`, event_type, reference_type, quantity });

test("a purchase that was reopened and saved again is counted once", () => {
  const rows = [row("2026-11-19", "push", "purchase", 3000), row("2026-11-19", "pull", "purchase", 3000), row("2026-11-19", "push", "purchase", 3000)];
  assert.deepEqual(stockCardTotals(rows, null), { opening: 0, received: 3000, issued: 0, closing: 3000 });
});

test("opening, wastage, samples put back and a void", () => {
  const rows = [
    row("2026-10-01", "push", "purchase", 100),
    row("2026-10-01", "pull", "qc_sample", 1),
    row("2026-10-05", "push", "qc_sample", 1),
    row("2026-10-06", "wastage", "purchase", 4),
    row("2026-10-07", "pull", "packaging", 10),
    row("2026-10-08", "push", "packaging", 10),
    row("2026-10-09", "pull", "packaging", 0.3),
  ];
  assert.deepEqual(stockCardTotals(rows, null), { opening: 0, received: 100, issued: 4.3, closing: 95.7 });
  assert.deepEqual(stockCardTotals(rows, "2026-10-06T00:00:00+05:30"), { opening: 100, received: 0, issued: 4.3, closing: 95.7 });
});

test("item types and their reasons", () => {
  assert.equal(stockTypeOf("packaged_fp"), "finished");
  assert.equal(parseStockType("nonsense"), null);
  assert.equal(categoriesOf("all"), null);
  const values = (c: string[] | null) => reasonFiltersFor(c).map((f) => f.value);
  assert.ok(values(["packaging"]).includes("packing") && !values(["packaging"]).includes("qc_sample"));
  assert.ok(values(["processed"]).includes("production"));
  assert.ok(values(null).includes("packaged_fp_issue"));
});

test("packs are totalled by product and pack size, without void issues", () => {
  const issue = (code: string, packSize: string, packSizeQty: number, packs: number, voided = false) =>
    ({ id: code, code, itemCode: "FP-00002", product: "Vati", packSize, packSizeQty, packs, voided }) as PackedIssue;
  const groups = groupPacked([issue("PKG-3", "100 nos", 100, 14), issue("PKG-2", "60 nos", 60, 10, true), issue("PKG-1", "60 nos", 60, 200)]);
  assert.deepEqual(
    groups.map((g) => [g.packSize, g.packs, g.issues.length]),
    [
      ["60 nos", 200, 2],
      ["100 nos", 14, 1],
    ]
  );
});
