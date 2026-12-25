"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useHideLegacy } from "@/lib/hooks/use-hide-legacy";
import { groupPacked, type PackedIssue } from "@/lib/packed-groups";
import { DEPARTMENT_LABELS, packingDatesText } from "@/lib/packaging-list";
import { exportTable } from "@/lib/table-export";
import { cn, formatDate, formatNumber, fpBatchBoth, isLegacyCode } from "@/lib/utils";

const packs = (n: number) => `${formatNumber(n, 0)} ${n === 1 ? "pack" : "packs"}`;
const datesOf = (i: PackedIssue) => packingDatesText({ department: i.department, packing_start: i.packingStart, packing_end: i.packingEnd });

// FB-0064 (picture approved 25 Dec 2026): what was packed, by product and pack size, with where
// and when each issue went. No balance: packs are issued in the same save that makes them.
export function PackedView({ issues, note }: { issues: PackedIssue[]; note?: string }) {
  const [hideLegacy] = useHideLegacy();
  const [exporting, setExporting] = useState(false);
  const shown = useMemo(() => (hideLegacy ? issues.filter((i) => !isLegacyCode(i.batch)) : issues), [issues, hideLegacy]);
  const groups = useMemo(() => groupPacked(shown), [shown]);
  const voids = shown.filter((i) => i.voided).length;
  const counted = shown.length - voids;
  const hidden = issues.length - shown.length;

  async function excel() {
    setExporting(true);
    try {
      await exportTable<PackedIssue>(
        {
          title: "Packed Finished Product",
          filename: "packed-finished-product",
          formats: ["excel"],
          note,
          columns: [
            { header: "Item code", value: (r) => r.itemCode },
            { header: "Product", value: (r) => r.product },
            { header: "Pack size", value: (r) => r.packSize },
            { header: "Packing issue", value: (r) => r.code },
            { header: "Batch", value: (r) => fpBatchBoth(r.batch, r.shortBatch) },
            // A void issue adds nothing, so the column can be summed.
            { header: "Packs", type: "number", decimals: 0, value: (r) => (r.voided ? 0 : r.packs) },
            { header: "Issued to", value: (r) => (r.voided ? "Returned" : DEPARTMENT_LABELS[r.department] ?? r.department) },
            { header: "Issue date", type: "date", value: (r) => r.issueDate },
            { header: "Packing start", type: "date", value: (r) => r.packingStart },
            { header: "Packing end", type: "date", value: (r) => r.packingEnd },
            { header: "Status", value: (r) => (r.voided ? `Void: ${r.voidReason ?? ""}` : "") },
          ],
        },
        "excel",
        groups.flatMap((g) => g.issues),
        { search: "", hideLegacy }
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">
          {counted} {counted === 1 ? "issue" : "issues"}
          {voids > 0 && `, and ${voids} void that ${voids === 1 ? "is" : "are"} not counted in the totals`}
          {hidden > 0 && ` · ${hidden} legacy hidden`}
        </p>
        <Button size="sm" variant="secondary" disabled={exporting || shown.length === 0} onClick={excel}>
          <Download className="h-3.5 w-3.5" />
          {exporting ? "Preparing…" : "Excel"}
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b border-border bg-black/[0.02] text-left text-xs font-semibold uppercase tracking-wide text-muted">
              <th scope="col" className="px-4 py-2.5">Product and issue</th>
              <th scope="col" className="px-4 py-2.5">Batch</th>
              <th scope="col" className="px-4 py-2.5 text-right">Packs</th>
              <th scope="col" className="px-4 py-2.5">Issued to</th>
              <th scope="col" className="px-4 py-2.5">Issue date</th>
              <th scope="col" className="px-4 py-2.5">Packing dates</th>
            </tr>
          </thead>
          <tbody>
            {groups.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-muted">
                  No packing issues match.
                </td>
              </tr>
            )}
            {groups.map((g) => (
              <Fragment key={g.key}>
                <tr className="border-b border-border bg-brand-light/40 font-medium">
                  <th scope="colgroup" colSpan={2} className="px-4 py-2.5 text-left font-medium">
                    {g.product} · {g.packSize} <span className="text-xs font-normal text-muted">{g.itemCode}</span>
                  </th>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right">{packs(g.packs)}</td>
                  <td colSpan={3} />
                </tr>
                {g.issues.map((i) => (
                  <tr key={i.id} className={cn("border-b border-border last:border-0", i.voided && "text-muted")}>
                    <td className="py-2.5 pl-8 pr-4">
                      <Link href={`/packaging?issue=${i.code}`} className="text-brand hover:underline">
                        {i.code}
                      </Link>
                      {i.voided && (
                        <>
                          {" "}
                          <Badge status="voided">Void</Badge> <span className="text-xs">{i.voidReason}</span>
                        </>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">{fpBatchBoth(i.batch, i.shortBatch)}</td>
                    <td className="px-4 py-2.5 text-right">{formatNumber(i.packs, 0)}</td>
                    <td className="px-4 py-2.5">
                      {i.voided ? (
                        "Returned"
                      ) : (
                        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", i.department === "store" ? "bg-brand-light text-brand-dark" : "bg-black/5")}>
                          {DEPARTMENT_LABELS[i.department] ?? i.department}
                        </span>
                      )}
                    </td>
                    <td className={cn("whitespace-nowrap px-4 py-2.5", !i.voided && "font-medium")}>{formatDate(i.issueDate)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-muted">{datesOf(i)}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
