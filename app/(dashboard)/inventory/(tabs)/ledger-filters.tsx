"use client";

import Link from "next/link";
import { Field, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { isLegacyCode, todayIst } from "@/lib/utils";
import { DateInput } from "@/components/ui/date-input";
import type { StockType } from "@/lib/stock-types";

// Real server-side filters (a GET form), not a re-filter of the rows on screen: the list is
// capped at the newest 1,000 movements, and older ones must stay reachable.
export type ItemFilterOption = { id: string; name: string; item_code: string; category?: string | null };

// UX-12 (25 Oct 2026): look-alike names (a finished product and its packaged item share
// a name) are told apart by the category after each option, where types are mixed.
const CATEGORY_LABELS: Record<string, string> = {
  raw: "Raw material",
  packaging: "Packaging",
  processed: "Finished product",
  packaged_fp: "Packaged finished product",
};

export function LedgerFilters({
  type,
  packed,
  items,
  allItems,
  itemId,
  choice,
  from,
  to,
}: {
  type: StockType;
  packed: boolean;
  items: ItemFilterOption[];
  /** The "no item chosen" text, such as "All raw materials". */
  allItems: string;
  itemId: string;
  /** The second box: Reason, or for packs the department they were issued to. */
  choice: { name: string; label: string; all: string; value: string; options: { value: string; label: string }[] };
  from: string;
  to: string;
}) {
  const hasFilters = !!(itemId || choice.value || from || to);

  return (
    // The key redraws the boxes when a link (a type button, Clear filters) changes the address.
    <form key={[type, packed, itemId, choice.value, from, to].join("|")} action="/inventory" className="flex flex-wrap items-end gap-3 border-b border-border p-4">
      <input type="hidden" name="type" value={type} />
      {packed && <input type="hidden" name="view" value="packed" />}
      <div className="min-w-52 flex-1 max-md:basis-full">
        <Field label={packed || type === "finished" ? "Product" : "Item"} htmlFor="item">
          <Select id="item" name="item" defaultValue={itemId} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
            <option value="">{allItems}</option>
            {items.map((it) => (
              <option key={it.id} value={it.id} data-legacy={isLegacyCode(it.item_code) ? "1" : undefined}>
                {it.item_code} — {it.name}
                {type === "all" && it.category && CATEGORY_LABELS[it.category] ? ` (${CATEGORY_LABELS[it.category]})` : ""}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="w-40 max-md:w-full">
        <Field label={choice.label} htmlFor={choice.name}>
          <Select id={choice.name} name={choice.name} defaultValue={choice.value} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
            <option value="">{choice.all}</option>
            {choice.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="w-36 max-md:w-full">
        <Field label={packed ? "Issued from" : "From"} htmlFor="from">
          <DateInput id="from" name="from" defaultValue={from} max={to || todayIst()} onChange={(e) => e.currentTarget.form?.requestSubmit()} />
        </Field>
      </div>
      <div className="w-36 max-md:w-full">
        <Field label="To" htmlFor="to">
          <DateInput id="to" name="to" defaultValue={to} min={from || undefined} max={todayIst()} onChange={(e) => e.currentTarget.form?.requestSubmit()} />
        </Field>
      </div>
      {from && to && from > to && <p className="basis-full text-sm text-red">From date cannot be after To date.</p>}
      <Button type="submit" variant="secondary" size="sm">
        Apply
      </Button>
      {hasFilters && (
        <Link href={`/inventory?type=${type}${packed ? "&view=packed" : ""}`} className="text-sm text-muted hover:text-foreground hover:underline">
          Clear filters
        </Link>
      )}
    </form>
  );
}
