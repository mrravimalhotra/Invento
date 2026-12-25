"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { LegacyTag } from "@/components/ui/legacy-tag";
import { DataTable, type Column } from "@/components/ui/data-table";
import { isLegacyCode, formatDate, formatQty } from "@/lib/utils";
import type { EnrichedLedgerRow } from "@/lib/ledger-enrich";
import { movementReason } from "@/lib/ledger-reasons";
import { CATEGORY_NAMES } from "@/lib/stock-types";
import type { TableExport } from "@/lib/table-export";

export type LedgerRow = EnrichedLedgerRow;

// Pinned to India time, so the server and the browser write the same text (React error #418).
const timeText = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" });

const batchOf = (r: LedgerRow) => r.purchase_lines?.batch_number ?? r.production_issue_batches?.batch_number ?? "";
const isIn = (r: LedgerRow) => r.event_type === "push";
const departmentText = (d: string | null) => (d === "rnd" ? "R&D" : d ? d.charAt(0).toUpperCase() + d.slice(1) : "");

// The batch the row's own item moved in: a receipt or production batch, or, for finished
// product, its batch. On any other row the finished product batch is where the stock went.
function Batch({ r }: { r: LedgerRow }) {
  if (batchOf(r)) {
    return (
      <>
        {batchOf(r)}
        <LegacyTag show={r.purchase_lines?.is_legacy} />
      </>
    );
  }
  if (r.items?.category !== "processed" || !r.fpBatchNumber) return null;
  return (
    <>
      {r.fpBatchNumber}
      <LegacyTag show={r.fpBatchIsLegacy} />
    </>
  );
}

function Reason({ r }: { r: LedgerRow }) {
  const { label, detail } = movementReason(r);
  const issue = r.packingIssueCode;
  const isVoid = label.startsWith("Void");
  return (
    <div className="min-w-36">
      {r.event_type === "wastage" ? <Badge status="wastage">{label}</Badge> : <p>{label}</p>}
      <div className="whitespace-nowrap text-xs text-muted">
        {issue && !isVoid && (
          <Link href={`/packaging?issue=${issue}`} className="text-brand hover:underline">
            {issue}
          </Link>
        )}
        {!issue && r.fpBatchId && r.items?.category !== "processed" && (
          <>
            Batch{" "}
            <Link href={`/finished-product/${r.fpBatchId}`} className="text-brand hover:underline">
              {r.fpBatchNumber}
            </Link>
            <LegacyTag show={r.fpBatchIsLegacy} />
          </>
        )}
        {detail && <p className="whitespace-pre-wrap">{detail}</p>}
      </div>
    </div>
  );
}

const quantity = (r: LedgerRow) => `${formatQty(r.quantity)} ${r.unit ?? ""}`;

export function InventoryLedgerTable({
  rows,
  ledgerLimit,
  oneItem = false,
  showType = false,
  balanceLabel,
  title = "Inventory Ledger",
}: {
  rows: LedgerRow[];
  ledgerLimit: number;
  /** All rows are of one item: its batch takes the place of the item column. */
  oneItem?: boolean;
  /** Several types are listed together: each row says which. */
  showType?: boolean;
  balanceLabel?: string;
  title?: string;
}) {
  const columns: Column<LedgerRow>[] = [
    {
      header: "Date",
      accessor: (r) => (
        <div className="whitespace-nowrap">
          <p>{formatDate(r.event_at)}</p>
          <p className="text-xs text-muted">{timeText.format(new Date(r.event_at))}</p>
        </div>
      ),
      sortValue: (r) => new Date(r.event_at).getTime(),
    },
    {
      header: oneItem ? "Batch" : "Item",
      accessor: (r) =>
        oneItem ? (
          <span className="whitespace-nowrap">
            <Batch r={r} />
          </span>
        ) : (
          <div className="min-w-40">
            <p className="font-medium">{r.items?.name ?? "—"}</p>
            <p className="text-xs text-muted">
              <span className="whitespace-nowrap">
                {r.items?.item_code}
                {(batchOf(r) || (r.items?.category === "processed" && r.fpBatchNumber)) && " ·"}
              </span>{" "}
              <span className="whitespace-nowrap">
                <Batch r={r} />
              </span>
            </p>
            {showType && <p className="text-xs text-muted">{CATEGORY_NAMES[r.items?.category ?? ""]}</p>}
          </div>
        ),
      searchValue: (r) => [oneItem ? "" : `${r.items?.name ?? ""} ${r.items?.item_code ?? ""}`, showType ? CATEGORY_NAMES[r.items?.category ?? ""] : "", batchOf(r), r.fpBatchNumber, r.fpBatchShortNumber].filter(Boolean).join(" "),
    },
    {
      header: "Reason",
      accessor: (r) => <Reason r={r} />,
      searchValue: (r) => {
        const { label, detail } = movementReason(r);
        return `${label} ${detail ?? ""} ${r.packingIssueCode ?? ""}`;
      },
    },
    {
      header: "Received",
      alignRight: true,
      accessor: (r) => (isIn(r) ? <span className="whitespace-nowrap text-brand-dark">{quantity(r)}</span> : null),
      sortValue: (r) => (isIn(r) ? Number(r.quantity) : ""),
    },
    {
      header: "Issued",
      alignRight: true,
      accessor: (r) => (isIn(r) ? null : <span className="whitespace-nowrap text-amber">{quantity(r)}</span>),
      sortValue: (r) => (isIn(r) ? "" : Number(r.quantity)),
    },
    {
      // The item's stock right after this movement; blank, not 0, if it was not read.
      header: balanceLabel ?? (oneItem ? "Balance" : "Item balance"),
      alignRight: true,
      accessor: (r) =>
        r.running_balance === null || r.running_balance === undefined ? (
          "—"
        ) : (
          <span className="whitespace-nowrap font-medium">
            {formatQty(r.running_balance)} {r.unit}
          </span>
        ),
      sortValue: (r) => (r.running_balance === null || r.running_balance === undefined ? "" : Number(r.running_balance)),
    },
    { header: "Department", accessor: (r) => departmentText(r.department) || "—", searchValue: (r) => departmentText(r.department) },
    { header: "By", accessor: (r) => r.eventByName ?? "—", searchValue: (r) => r.eventByName ?? "" },
  ];

  // Export decision (c), 29 Sept 2026: Excel of the movements loaded on this page.
  const exportConfig: TableExport<LedgerRow> = {
    title,
    filename: title.toLowerCase().replace(/[^a-z]+/g, "-"),
    formats: ["excel"],
    note: rows.length === ledgerLimit ? `Most recent ${ledgerLimit.toLocaleString("en-IN")} entries only — narrow the filters to see others` : undefined,
    columns: [
      { header: "Date / time", type: "datetime", value: (r) => r.event_at },
      { header: "Item code", value: (r) => r.items?.item_code ?? "" },
      { header: "Item", value: (r) => r.items?.name ?? "" },
      ...(showType ? [{ header: "Type", value: (r: LedgerRow) => CATEGORY_NAMES[r.items?.category ?? ""] ?? "" }] : []),
      { header: "Batch", value: batchOf },
      { header: "FP batch", value: (r) => r.fpBatchShortNumber ?? r.fpBatchNumber ?? "" },
      { header: "Packing issue", value: (r) => r.packingIssueCode ?? "" },
      { header: "Reason", value: (r) => movementReason(r).label },
      { header: "Detail", value: (r) => movementReason(r).detail ?? "" },
      { header: "Received", type: "number", decimals: 3, value: (r) => (isIn(r) ? Number(r.quantity) : null) },
      { header: "Issued", type: "number", decimals: 3, value: (r) => (isIn(r) ? null : Number(r.quantity)) },
      { header: "Unit", value: (r) => r.unit ?? "" },
      {
        header: "Item balance",
        type: "number",
        decimals: 3,
        value: (r) => (r.running_balance === null || r.running_balance === undefined ? null : Number(r.running_balance)),
      },
      { header: "Department", value: (r) => departmentText(r.department) },
      { header: "By", value: (r) => r.eventByName ?? "" },
      { header: "Source", value: (r) => (r.purchase_lines?.is_legacy || r.fpBatchIsLegacy ? "Legacy" : "New") },
    ],
  };

  return (
    <>
      <DataTable
        compact
        columns={columns}
        rows={rows}
        searchPlaceholder="Search item, batch, reason, issue…"
        summary={(matching, total) => `${matching.length < total ? `${matching.length} of ${total}` : total} ${total === 1 ? "entry" : "entries"}`}
        emptyLabel="No entries match." emptyHint="Every stock movement (receipts, samples, production, packaging, wastage) is recorded here."
        pageSize={20}
        isOpeningStock={(r) => !!r.purchase_lines?.is_legacy || r.fpBatchIsLegacy}
        exportConfig={exportConfig}
        // FB-0019 ("when legacy rows are hidden, legacy stock should not be
        // visibile in the ledger") — a ledger event is legacy if the item
        // itself is a legacy code, or the batch it moved (raw-material or
        // Finished Product) is a legacy batch number. Same app-wide
        // "Hide legacy data" preference every other list already reads
        // (lib/hooks/use-hide-legacy.ts), not a separate toggle.
        isLegacy={(r) =>
          isLegacyCode(r.items?.item_code) ||
          isLegacyCode(r.purchase_lines?.batch_number) ||
          isLegacyCode(r.production_issue_batches?.batch_number) ||
          isLegacyCode(r.fpBatchNumber)
        }
      />
      {rows.length === ledgerLimit && (
        <p className="border-t border-border px-4 py-2 text-xs text-muted">
          Showing the most recent {ledgerLimit.toLocaleString("en-IN")} entries. Use the filters to see older ones.
        </p>
      )}
    </>
  );
}
