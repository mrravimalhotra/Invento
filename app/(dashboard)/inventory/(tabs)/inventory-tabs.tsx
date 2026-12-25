"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { parseStockType } from "@/lib/stock-types";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/inventory", label: "Ledger" },
  { href: "/inventory/balance", label: "Stock Position" },
  { href: "/inventory/stock-statement", label: "Stock Statement" },
  { href: "/inventory/rm-report", label: "RM Report" },
  { href: "/inventory/rejected", label: "Rejected Materials" },
  { href: "/inventory/batch-trace", label: "Batch Trace" },
  { href: "/inventory/ageing", label: "Expiry & Retest Ageing" },
  { href: "/inventory/samples", label: "Retained Samples" },
];

// Expiry & Retest Ageing and Rejected Materials always open on All, so they are not here.
const TYPED = new Set(["/inventory", "/inventory/balance", "/inventory/stock-statement"]);

export function InventoryTabs() {
  const pathname = usePathname();
  // FB-0064: the chosen item type follows between the Ledger, Stock Position and Stock Statement.
  const chosen = useSearchParams().get("type") ?? undefined;
  const type = TYPED.has(pathname) ? parseStockType(chosen) : null;

  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-border">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={type && TYPED.has(tab.href) ? `${tab.href}?type=${type}` : tab.href}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "border-brand text-brand-dark"
                : "border-transparent text-muted hover:text-foreground"
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
