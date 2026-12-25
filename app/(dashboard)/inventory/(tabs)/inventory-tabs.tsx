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

const TYPED = new Set(["/inventory", "/inventory/balance"]);

export function InventoryTabs() {
  const pathname = usePathname();
  // FB-0064: the chosen item type follows from the Ledger to Stock Position and back.
  const type = parseStockType(useSearchParams().get("type") ?? undefined);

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
