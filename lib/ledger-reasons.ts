// The words the Inventory Ledger uses for each stock movement, and its Reason filter
// (ACC-32, reworded for FB-0064, 25 Dec 2026). A movement is stored as a direction
// (push, pull, wastage) and a reference type; people read one plain reason instead, and
// a movement that undoes an earlier one says so.
//
// Every reference type here is allowed by inventory_ledger's check constraint (0050).

const LABELS: Record<string, string> = {
  purchase: "Purchase",
  qc: "QC", // historical rows only: nothing writes it any more
  qc_sample: "QC sample",
  stability_sample: "Stability sample",
  rnd_sample: "R&D sample",
  finished_product: "Used in finished product",
  fp_yield: "Made",
  fp_draft_cancelled: "Draft cancelled \u2013 returned",
  packaging: "Used for packing",
  fp_packaging_pull: "Used for packing",
  packaged_fp_yield: "Packed",
  packaged_fp_issue: "Packs issued",
  production_rm_yield: "Made from finished product",
  qc_rejected: "Rejected by QC",
};

// A code without a label (a future reference type) is shown readable, not raw.
export function ledgerReasonLabel(referenceType: string): string {
  return LABELS[referenceType] ?? referenceType.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

// Reference types that bring stock in; every other one takes it out.
const RECEIPTS = new Set(["purchase", "fp_yield", "packaged_fp_yield", "production_rm_yield"]);

type Movement = { event_type: string; reference_type: string | null; department?: string | null; reason?: string | null };

/** The reason of one movement, and its small second line (a typed reason, or what was undone). */
export function movementReason(m: Movement): { label: string; detail: string | null } {
  const type = m.reference_type ?? "";
  const typed = m.reason?.trim() || null;
  const back = m.event_type === "push" ? "returned" : "removed";
  if (typed?.startsWith("Void of ")) return { label: `Void \u2013 ${back}`, detail: typed.slice("Void of ".length) };
  if (m.event_type === "wastage") return { label: "Wastage", detail: typed };
  if (type === "purchase" && m.event_type === "pull") return { label: "Purchase reopened \u2013 removed", detail: typed };
  // The only samples ever put back are those of a purchase order that was reopened.
  if (m.event_type === "push" && ["qc_sample", "stability_sample", "rnd_sample"].includes(type)) {
    return { label: "Purchase reopened \u2013 returned", detail: typed ?? ledgerReasonLabel(type) };
  }
  if (type === "qc_rejected" && m.event_type === "push") return { label: "Rejected stock \u2013 returned", detail: typed };
  if (type === "fp_packaging_pull" && m.department === "production") return { label: "Issued to Production", detail: typed };
  if (type) return { label: ledgerReasonLabel(type), detail: typed };
  return { label: m.event_type === "push" ? "Stock in" : "Stock out", detail: typed };
}

/**
 * Totals of a stock card. A movement that undoes an earlier one (a reopened purchase, a void)
 * is taken off the column it corrects, so a purchase saved twice is counted once.
 * opening + received - issued = closing, always.
 */
export function stockCardTotals(
  rows: { event_at: string; event_type: string; reference_type: string | null; quantity: string | number }[],
  fromInstant: string | null
): { opening: number; received: number; issued: number; closing: number } {
  let opening = 0;
  let received = 0;
  let issued = 0;
  const from = fromInstant ? new Date(fromInstant).getTime() : -Infinity;
  for (const r of rows) {
    const signed = (r.event_type === "push" ? 1 : -1) * Number(r.quantity);
    if (new Date(r.event_at).getTime() < from) opening += signed;
    else if (r.event_type !== "wastage" && (r.reference_type ? RECEIPTS.has(r.reference_type) : signed > 0)) received += signed;
    else issued -= signed;
  }
  const round = (n: number) => Math.round(n * 1e6) / 1e6 + 0;
  return { opening: round(opening), received: round(received), issued: round(issued), closing: round(opening + received - issued) };
}

// ---- The Reason filter: only the reasons the chosen items can have are offered.
export type ReasonFilter = {
  value: string;
  label: string;
  categories: string[];
  types?: string[];
  /** wastage is stored as its own direction, with the reference type "purchase". */
  wastage?: boolean;
  /** true: issued to Production only; false: everything else. */
  production?: boolean;
};

export const REASON_FILTERS: ReasonFilter[] = [
  { value: "purchase", label: "Purchase", categories: ["raw", "packaging"], types: ["purchase"], wastage: false },
  { value: "production_rm_yield", label: "Made from finished product", categories: ["raw"], types: ["production_rm_yield"] },
  { value: "fp_yield", label: "Made", categories: ["processed"], types: ["fp_yield"] },
  { value: "finished_product", label: "Used in finished product", categories: ["raw"], types: ["finished_product"] },
  { value: "fp_draft_cancelled", label: "Draft cancelled \u2013 returned", categories: ["raw"], types: ["fp_draft_cancelled"] },
  { value: "packing", label: "Used for packing", categories: ["packaging", "processed"], types: ["packaging", "fp_packaging_pull"], production: false },
  { value: "production", label: "Issued to Production", categories: ["processed"], types: ["fp_packaging_pull"], production: true },
  { value: "packaged_fp_yield", label: "Packed", categories: ["packaged_fp"], types: ["packaged_fp_yield"] },
  { value: "packaged_fp_issue", label: "Packs issued", categories: ["packaged_fp"], types: ["packaged_fp_issue"] },
  { value: "qc_sample", label: "QC sample", categories: ["raw", "processed"], types: ["qc_sample"] },
  { value: "stability_sample", label: "Stability sample", categories: ["raw", "processed"], types: ["stability_sample"] },
  { value: "rnd_sample", label: "R&D sample", categories: ["raw", "processed"], types: ["rnd_sample"] },
  { value: "qc_rejected", label: "Rejected by QC", categories: ["raw", "processed"], types: ["qc_rejected"] },
  { value: "wastage", label: "Wastage", categories: ["raw", "packaging"], wastage: true },
];

export function reasonFiltersFor(categories: string[] | null): ReasonFilter[] {
  return categories ? REASON_FILTERS.filter((f) => f.categories.some((c) => categories.includes(c))) : REASON_FILTERS;
}
