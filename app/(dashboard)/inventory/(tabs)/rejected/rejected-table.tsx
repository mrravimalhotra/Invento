"use client";

import { DataTable, type Column } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { formatQty, formatDate, isLegacyCode } from "@/lib/utils";
import type { TableExport } from "@/lib/table-export";
import { batchIdentityColumns } from "../batch-columns";

export type RejectedKind = "raw" | "production_raw" | "finished";

export const REJECTED_KIND_LABELS: Record<RejectedKind, string> = {
  raw: "Raw Material",
  production_raw: "Raw Material (from production)",
  finished: "Finished Product",
};

export type RejectedRow = {
  key: string;
  kind: RejectedKind;
  itemId: string | null;
  itemCode: string;
  itemName: string;
  batch: string;
  isLegacy: boolean;
  arNumber: string | null;
  rejectedAt: string | null;
  // Received quantity (raw material) or batch yield (finished product).
  totalQty: number;
  qcQty: number;
  stabilityQty: number;
  rndQty: number;
  // What is still held in the batch (the rejected quantity).
  heldQty: number;
  unit: string;
};

export function RejectedTable({ rows, typeName }: { rows: RejectedRow[]; typeName?: string }) {
  const columns: Column<RejectedRow>[] = [
    ...batchIdentityColumns<RejectedKind, RejectedRow>(REJECTED_KIND_LABELS),
    {
      header: "Rejected on",
      accessor: (r) => (r.rejectedAt ? <span className="whitespace-nowrap">{formatDate(r.rejectedAt)}</span> : "—"),
      sortValue: (r) => r.rejectedAt ?? "",
    },
    {
      header: "Batch quantity",
      accessor: (r) => <span className="whitespace-nowrap">{formatQty(r.totalQty)} {r.unit}</span>,
      sortValue: (r) => r.totalQty,
    },
    {
      header: "Samples",
      accessor: (r) => (
        <span className="whitespace-nowrap text-xs text-muted">
          QC {formatQty(r.qcQty)} · Stability {formatQty(r.stabilityQty)} · R&amp;D {formatQty(r.rndQty)}
        </span>
      ),
    },
    {
      header: "Rejected quantity",
      accessor: (r) => (
        <span className="whitespace-nowrap font-medium">
          {formatQty(r.heldQty)} {r.unit}
        </span>
      ),
      sortValue: (r) => r.heldQty,
    },
    {
      header: "Status",
      accessor: () => <Badge status="rejected">Rejected</Badge>,
    },
  ];

  const exportConfig: TableExport<RejectedRow> = {
    title: typeName ? `Rejected Materials, ${typeName}` : "Rejected Materials",
    filename: typeName ? `rejected-materials-${typeName.toLowerCase().replace(" ", "-")}` : "rejected-materials",
    formats: ["excel", "pdf"],
    columns: [
      { header: "Type", value: (r) => REJECTED_KIND_LABELS[r.kind] },
      { header: "Item code", value: (r) => r.itemCode },
      { header: "Item", value: (r) => r.itemName },
      { header: "Batch", value: (r) => r.batch },
      { header: "AR No.", value: (r) => r.arNumber ?? "" },
      { header: "Rejected on", type: "date", value: (r) => r.rejectedAt },
      { header: "Batch quantity", type: "number", decimals: 3, value: (r) => r.totalQty },
      { header: "QC sample", type: "number", decimals: 3, value: (r) => r.qcQty },
      { header: "Stability sample", type: "number", decimals: 3, value: (r) => r.stabilityQty },
      { header: "R&D sample", type: "number", decimals: 3, value: (r) => r.rndQty },
      { header: "Rejected quantity", type: "number", decimals: 3, value: (r) => r.heldQty },
      { header: "Unit", value: (r) => r.unit },
      { header: "Source", value: (r) => (r.isLegacy ? "Legacy" : "New") },
    ],
  };

  return (
    <DataTable
      compact
      columns={columns}
      rows={rows}
      searchPlaceholder="Search item, batch, AR number, type…"
      emptyLabel="No rejected batches." emptyHint="A batch appears here when QC rejects it."
      pageSize={20}
      isOpeningStock={(r) => r.isLegacy}
      isLegacy={(r) => isLegacyCode(r.itemCode) || isLegacyCode(r.batch)}
      exportConfig={exportConfig}
    />
  );
}
