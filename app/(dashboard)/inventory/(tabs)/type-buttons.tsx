import Link from "next/link";
import { STOCK_TYPES, type StockType } from "@/lib/stock-types";
import { cn } from "@/lib/utils";

// FB-0064 (picture approved 25 Dec 2026): the type buttons of the Inventory tabs.
function Buttons({ label, options, strong }: { label: string; options: { label: string; href: string; active: boolean }[]; strong?: boolean }) {
  return (
    <nav aria-label={label} className="flex max-w-full overflow-x-auto rounded-md border border-border bg-white text-sm font-medium">
      {options.map((o) => (
        <Link
          key={o.label}
          href={o.href}
          aria-current={o.active ? "page" : undefined}
          className={cn(
            "flex items-center whitespace-nowrap px-3.5 py-2 max-md:min-h-11 max-md:px-1.5 max-md:text-[13px]",
            o.active ? (strong ? "bg-brand text-white" : "bg-brand-light text-brand-dark") : "text-muted hover:bg-black/5"
          )}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}

/** `dates` keeps the chosen period when the type changes. `packed` adds the Unpacked / Packed pair
 *  (Ledger, Stock Statement). `without` leaves out a type the list can never hold. */
export function TypeButtons({
  path,
  type,
  packed,
  dates,
  without,
}: {
  path: string;
  type: StockType;
  packed?: boolean;
  dates?: { from: string; to: string };
  without?: StockType;
}) {
  const href = (t: StockType, view?: string) => {
    const q = new URLSearchParams({ type: t });
    if (view) q.set("view", view);
    if (dates?.from) q.set("from", dates.from);
    if (dates?.to) q.set("to", dates.to);
    return `${path}?${q}`;
  };
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 pt-4">
      <Buttons strong label="Item type" options={STOCK_TYPES.filter((t) => t.value !== without).map((t) => ({ label: t.label, href: href(t.value), active: t.value === type }))} />
      {type === "finished" && packed !== undefined && (
        <Buttons
          label="Unpacked or packed"
          options={[
            { label: "Unpacked", href: href("finished"), active: !packed },
            { label: "Packed", href: href("finished", "packed"), active: packed },
          ]}
        />
      )}
    </div>
  );
}
