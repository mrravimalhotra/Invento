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
  if (!isCounted(unit)) return 0;
  const extra = Number(quantity) - Number(unitCount);
  return extra > 0 ? extra : 0;
}

// FB-0066 c (25 Dec 2026), New issue form: a counted material (nos, bottle, pack) starts with the
// line's unit count and follows it (auto) until the person types their own quantity.
export type MaterialEntry = { itemId: string; quantity: string; unit: string; auto?: boolean };

const isCounted = (unit: string | null | undefined): unit is string =>
  !!unit && !["weight", "volume"].includes(unitFamily(unit) ?? "");

export function materialQuantity(m: MaterialEntry, unitCount: string): string {
  return m.auto ? unitCount : m.quantity;
}

// The row after another material is chosen in it. A quantity the person typed is kept.
export function chooseMaterial(m: MaterialEntry, itemId: string, itemUnit: string | null | undefined): MaterialEntry {
  const unit = itemUnit || m.unit || "";
  const typed = !m.auto && m.quantity !== "";
  if (typed) return { itemId, quantity: m.quantity, unit, auto: false };
  return { itemId, quantity: "", unit, auto: itemId !== "" && isCounted(itemUnit) };
}

// A typed quantity below the unit count is probably out of date: a reminder, not a block.
export function belowUnitCount(m: MaterialEntry, unitCount: string): boolean {
  const q = Number(m.quantity);
  return !m.auto && m.itemId !== "" && isCounted(m.unit) && q > 0 && q < Number(unitCount);
}

// FB-0066 (25 Dec 2026): packing can take several days and the issue may be later still, so the
// dates run start <= end <= issue date <= today. One message per date to correct; empty dates
// are left to the "required" check. The form and the server action share this rule.
export type PackingDates = { start: string; end: string; issue: string };

export function packingDateErrors({ start, end, issue }: PackingDates, today: string): Partial<PackingDates> {
  const errors: Partial<PackingDates> = {};
  if (start > today) errors.start = "Packing start cannot be in the future.";
  if (end > today) errors.end = "Packing end cannot be in the future.";
  else if (start && end && end < start) errors.end = "Packing end is before packing start.";
  if (issue > today) errors.issue = "Issue date cannot be in the future.";
  else if (issue && end && issue < end) errors.issue = "Issue date is before packing end.";
  else if (issue && start && issue < start) errors.issue = "Issue date is before packing start.";
  return errors;
}

// The "Packing dates" text of the list: one date when packing took a single day.
export function packingDatesText(r: { department: string; packing_start: string | null; packing_end: string | null }): string {
  if (r.department === "production") return "—";
  if (!r.packing_start || !r.packing_end) return "Not recorded";
  const start = formatDate(r.packing_start);
  return r.packing_start === r.packing_end ? start : `${start} to ${formatDate(r.packing_end)}`;
}
