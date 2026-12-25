"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { isLegacyCode, formatQty } from "@/lib/utils";
import type { TableExport } from "@/lib/table-export";

// Inventory Ledger redesign, Phase 4 (claude/inventory-ledger-redesign.md,
// Option B) — Stock Balance becomes Stock Position: on top of the same
// on-hand figure the old table showed, every item now also carries the
// item_position breakdown (0031_stock_position.sql) that explains *how*
// that number was reached, and each row links to a full per-item detail
// page (Option C, same phase — see /inventory/items/[id]).
//
// One shared table across all three categories (Ravi's explicit choice —
// "all three get the full breakdown treatment," not RM only) rather than
// three separate tables, since Stock Position answering "what do I have"
// at a glance is more useful kept as one sortable/searchable list. The
// breakdown numbers differ by category (RM: received/QC/Stability/R&D/
// wastage/FP-consumed; FP: yielded/QC/Stability/R&D; Packaging:
// received/issued) — rather than exploding that into ~8 mostly-empty
// columns, it's rendered as a compact per-category subline, the same
// "primary figure + explanatory subline" convention already used for
// Purchase Lines' live-remaining figure and the Ledger's FP-batch
// context line.
const CATEGORY_LABELS: Record<string, string> = {
  processed: "Finished product",
  packaged_fp: "Packaged finished product",
};

const EXPORT_CATEGORY_LABELS: Record<string, string> = {
  raw: "Raw material",
  processed: "Finished product",
  packaging: "Packaging",
  packaged_fp: "Packaged finished product",
};

export type PositionRow = {
  id: string;
  item_code: string;
  name: string;
  unit: string | null;
  low_stock_threshold: string | number | null;
  category: string;
  onHand: number;
  low: boolean;
  received: number;
  yielded: number;
  heldQc: number;
  heldStability: number;
  heldRnd: number;
  consumedByFp: number;
  issuedPackaging: number;
  consumedByPackaging: number;
  packagedYield: number;
  issuedStore: number;
  issuedRnd: number;
  wastage: number;
  productionRmYield: number;
  rejected: number;
  // Raw material only (0105): On hand split by QC status.
  hasStatus: boolean;
  usable: number;
  awaitingQc: number;
  retestDue: number;
  expired: number;
  notInBatch: number;
};

function NotUsable({ r }: { r: PositionRow }) {
  if (!r.hasStatus) return <span className="text-muted">—</span>;
  const parts: string[] = [];
  if (r.awaitingQc > 0) parts.push(`${formatQty(r.awaitingQc)} awaiting QC`);
  if (r.retestDue > 0) parts.push(`${formatQty(r.retestDue)} retest due`);
  if (r.expired > 0) parts.push(`${formatQty(r.expired)} expired`);
  if (r.notInBatch > 0) parts.push(`${formatQty(r.notInBatch)} not in a batch`);
  if (parts.length === 0) return <span className="text-muted">None</span>;
  return <span className="text-xs text-amber">{parts.join(" · ")}</span>;
}

function Breakdown({ r }: { r: PositionRow }) {
  const parts: string[] = [];
  if (r.category === "processed") {
    parts.push(`Yield ${formatQty(r.yielded)}`);
    if (r.heldQc > 0) parts.push(`QC ${formatQty(r.heldQc)}`);
    if (r.heldStability > 0) parts.push(`Stability ${formatQty(r.heldStability)}`);
    if (r.heldRnd > 0) parts.push(`R&D ${formatQty(r.heldRnd)}`);
    if (r.consumedByPackaging > 0) parts.push(`Packaged ${formatQty(r.consumedByPackaging)}`);
  } else if (r.category === "packaged_fp") {
    // Task F (claude/packaged-fp-redesign.md) — always fully issued,
    // one-shot: on-hand nets to zero once yield and issue both land, so
    // the breakdown is the only place this item's history is visible at
    // a glance.
    parts.push(`Packaged ${formatQty(r.packagedYield)}`);
    if (r.issuedStore > 0) parts.push(`Store ${formatQty(r.issuedStore)}`);
    if (r.issuedRnd > 0) parts.push(`R&D ${formatQty(r.issuedRnd)}`);
  } else if (r.category === "packaging") {
    parts.push(`Received ${formatQty(r.received)}`);
    if (r.issuedPackaging > 0) parts.push(`Issued ${formatQty(r.issuedPackaging)}`);
    // ACC-21: wastage also reduces On hand, so it belongs in the breakdown.
    if (r.wastage > 0) parts.push(`Wastage ${formatQty(r.wastage)}`);
  } else {
    // raw material. ACC-21: material made from production issues is never
    // purchased, so it shows "Produced" instead of "Received 0"; the figures
    // are net of reversals (a reopened PO, returned samples, cancelled FP
    // drafts), so they add up to On hand.
    if (r.received > 0 || r.productionRmYield <= 0) parts.push(`Received ${formatQty(r.received)}`);
    if (r.productionRmYield > 0) parts.push(`Produced ${formatQty(r.productionRmYield)}`);
    if (r.heldQc > 0) parts.push(`QC ${formatQty(r.heldQc)}`);
    if (r.heldStability > 0) parts.push(`Stability ${formatQty(r.heldStability)}`);
    if (r.heldRnd > 0) parts.push(`R&D ${formatQty(r.heldRnd)}`);
    if (r.consumedByFp > 0) parts.push(`FP use ${formatQty(r.consumedByFp)}`);
    if (r.wastage > 0) parts.push(`Wastage ${formatQty(r.wastage)}`);
    // 0104: rejected batches are taken out of On hand and listed under Rejected Materials.
    if (r.rejected > 0) parts.push(`Rejected ${formatQty(r.rejected)}`);
  }
  return <span className="text-xs text-muted">{parts.join(" · ")}</span>;
}

export function StockPositionTable({ rows, title = "Stock Position" }: { rows: PositionRow[]; title?: string }) {
  const columns: Column<PositionRow>[] = [
    {
      header: "Item",
      accessor: (r) => (
        <Link href={`/inventory/items/${r.id}`} className="block hover:underline">
          <div className="font-medium">{r.name}</div>
          <div className="text-xs text-muted">{r.item_code}</div>
        </Link>
      ),
      searchValue: (r) => `${r.name} ${r.item_code}`,
    },
    {
      header: "Category",
      accessor: (r) => <span className="capitalize">{CATEGORY_LABELS[r.category] ?? r.category}</span>,
      searchValue: (r) => r.category,
    },
    {
      header: "On hand",
      accessor: (r) => (
        <span className={r.low ? "font-semibold text-red" : "font-medium"}>
          {formatQty(r.onHand)} {r.unit}
        </span>
      ),
      sortValue: (r) => r.onHand,
    },
    {
      header: "Usable",
      accessor: (r) =>
        r.hasStatus ? (
          <span className="whitespace-nowrap font-medium">
            {formatQty(r.usable)} {r.unit}
          </span>
        ) : (
          <span className="text-muted">—</span>
        ),
      sortValue: (r) => (r.hasStatus ? r.usable : -1),
    },
    {
      header: "Not usable",
      accessor: (r) => <NotUsable r={r} />,
      sortValue: (r) => (r.hasStatus ? r.awaitingQc + r.retestDue + r.expired + r.notInBatch : -1),
    },
    {
      header: "Breakdown",
      accessor: (r) => <Breakdown r={r} />,
    },
    {
      header: "Low-stock threshold",
      accessor: (r) => (r.low_stock_threshold === null ? "—" : `${formatQty(r.low_stock_threshold)} ${r.unit ?? ""}`),
    },
    {
      header: "Status",
      accessor: (r) =>
        r.low_stock_threshold === null ? (
          <span className="text-xs text-muted">No threshold set</span>
        ) : r.low ? (
          <Badge status="rejected">Low stock</Badge>
        ) : (
          <Badge status="approved">OK</Badge>
        ),
    },
  ];

  // Export decision (c), 29 Sept 2026: Excel with every breakdown figure in
  // its own column (the screen shows them as one line of text), so the parts
  // can be summed and checked against On hand.
  const exportConfig: TableExport<PositionRow> = {
    title,
    filename: title.toLowerCase().replace(/[^a-z]+/g, "-"),
    formats: ["excel"],
    columns: [
      { header: "Item code", value: (r) => r.item_code },
      { header: "Item", value: (r) => r.name },
      { header: "Category", value: (r) => EXPORT_CATEGORY_LABELS[r.category] ?? r.category },
      { header: "Unit", value: (r) => r.unit ?? "" },
      { header: "On hand", type: "number", decimals: 3, value: (r) => r.onHand },
      { header: "Usable", type: "number", decimals: 3, value: (r) => (r.hasStatus ? r.usable : null) },
      { header: "Awaiting QC", type: "number", decimals: 3, value: (r) => (r.hasStatus ? r.awaitingQc : null) },
      { header: "Retest due", type: "number", decimals: 3, value: (r) => (r.hasStatus ? r.retestDue : null) },
      { header: "Expired", type: "number", decimals: 3, value: (r) => (r.hasStatus ? r.expired : null) },
      { header: "Not in a batch", type: "number", decimals: 3, value: (r) => (r.hasStatus ? r.notInBatch : null) },
      { header: "Rejected (not in On hand)", type: "number", decimals: 3, value: (r) => r.rejected },
      { header: "Received", type: "number", decimals: 3, value: (r) => r.received },
      { header: "Produced (RM)", type: "number", decimals: 3, value: (r) => r.productionRmYield },
      { header: "Yielded (FP)", type: "number", decimals: 3, value: (r) => r.yielded },
      { header: "Packaged yield", type: "number", decimals: 3, value: (r) => r.packagedYield },
      { header: "QC held", type: "number", decimals: 3, value: (r) => r.heldQc },
      { header: "Stability held", type: "number", decimals: 3, value: (r) => r.heldStability },
      { header: "R&D held", type: "number", decimals: 3, value: (r) => r.heldRnd },
      { header: "Used in FP", type: "number", decimals: 3, value: (r) => r.consumedByFp },
      { header: "Packaged (FP)", type: "number", decimals: 3, value: (r) => r.consumedByPackaging },
      { header: "Issued (packaging)", type: "number", decimals: 3, value: (r) => r.issuedPackaging },
      { header: "Issued to Store", type: "number", decimals: 3, value: (r) => r.issuedStore },
      { header: "Issued to R&D", type: "number", decimals: 3, value: (r) => r.issuedRnd },
      { header: "Wastage", type: "number", decimals: 3, value: (r) => r.wastage },
      {
        header: "Low-stock threshold",
        type: "number",
        decimals: 3,
        value: (r) => (r.low_stock_threshold === null ? null : Number(r.low_stock_threshold)),
      },
      { header: "Status", value: (r) => (r.low_stock_threshold === null ? "No threshold set" : r.low ? "Low stock" : "OK") },
    ],
  };

  return (
    <DataTable
      columns={columns}
      rows={rows}
      exportConfig={exportConfig}
      searchPlaceholder="Search item name or code…"
      emptyLabel="No active items yet." emptyHint="Items added in Item Master appear here."
      pageSize={20}
      isLegacy={(r) => isLegacyCode(r.item_code)}
    />
  );
}
