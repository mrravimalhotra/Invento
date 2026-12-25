import { unitFamily } from "@/lib/constants/units";
import { formatDate, formatNumber } from "@/lib/utils";

// FB-0066 (25 Dec 2026): filters and wording of the Packaging list, kept apart from the
// screen so they can be unit tested.
export const DEPARTMENT_LABELS: Record<string, string> = { store: "Store", rnd: "R&D", production: "Production" };

export type PackagingFilters = { from: string; to: string; department: string };
export const NO_FILTERS: PackagingFilters = { from: "", to: "", department: "" };

// Dates are yyyy-mm-dd, so they compare as text. Both ends are included.
export function matchesFilters(r: { issue_date: string; department: string }, f: PackagingFilters): boolean {
  if (f.from && r.issue_date < f.from) return false;
  if (f.to && r.issue_date > f.to) return false;
  return !f.department || r.department === f.department;
}

export function activeFilterCount(f: PackagingFilters): number {
  return [f.from, f.to, f.department].filter(Boolean).length;
}

// One line for the "Filter" text of the Excel and PDF files; undefined when nothing is set.
export function filterText(f: PackagingFilters): string | undefined {
  const parts: string[] = [];
  if (f.from) parts.push(`Issued from ${formatDate(f.from)}`);
  if (f.to) parts.push(`${f.from ? "to" : "Issued up to"} ${formatDate(f.to)}`);
  const dates = parts.join(" ");
  return [dates, f.department && `Department: ${DEPARTMENT_LABELS[f.department]}`].filter(Boolean).join(" · ") || undefined;
}

// Production converts bulk into raw material: its pack size already is the whole quantity ("9 kg").
export function packedText(r: { department: string; unit_count: number | string; pack_size: string }): {
  count: string;
  word: string;
  detail: string;
} {
  if (r.department === "production") return { count: r.pack_size, word: "", detail: "bulk" };
  const n = Number(r.unit_count);
  return { count: formatNumber(n, 0), word: n === 1 ? "pack" : "packs", detail: `${r.pack_size} each` };
}

// How many more of a counted material (nos, bottle, pack) were used than packs made; 0 when
// not more, or when the material is weighed or measured and the two cannot be compared.
export function extraUsed(quantity: number | string, unit: string, unitCount: number | string): number {
  if (["weight", "volume"].includes(unitFamily(unit) ?? "")) return 0;
  const extra = Number(quantity) - Number(unitCount);
  return extra > 0 ? extra : 0;
}
