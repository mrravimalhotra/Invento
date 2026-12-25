"use client";

import { Field } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import type { StockType } from "@/lib/stock-types";

export function StatementFilter({
  from,
  to,
  type,
  packed,
  today,
}: {
  from: string;
  to: string;
  type: StockType;
  packed: boolean;
  today: string;
}) {
  return (
    <form action="/inventory/stock-statement" className="flex flex-wrap items-end gap-3 border-b border-border p-4">
      <input type="hidden" name="type" value={type} />
      {packed && <input type="hidden" name="view" value="packed" />}
      <Field label="From" htmlFor="from">
        <DateInput id="from" name="from" defaultValue={from} max={today} required />
      </Field>
      <Field label="To" htmlFor="to">
        <DateInput id="to" name="to" defaultValue={to} max={today} required />
      </Field>
      <Button type="submit" variant="secondary" size="sm">
        Apply
      </Button>
      <p className="basis-full text-xs text-muted">
        Opening is the stock at the start of the From day, closing the stock at the end of the To day (India time). Use From and To the same day for one day. Opening load is stock loaded through Opening Stock. Rejected is what QC rejected less what was handed back when it was written off. Items that are now inactive are included if they had stock or movement in the period (Stock Position hides them).
      </p>
    </form>
  );
}
