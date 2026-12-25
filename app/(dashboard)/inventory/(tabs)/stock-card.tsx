import { formatQty } from "@/lib/utils";
import type { stockCardTotals } from "@/lib/ledger-reasons";

// FB-0064: the totals of one item, above its movements.
export function StockCard({ totals, unit, closed }: { totals: ReturnType<typeof stockCardTotals>; unit: string; closed: boolean }) {
  const boxes = [
    { label: "Opening", value: totals.opening },
    { label: "Received", value: totals.received, tone: "text-brand-dark" },
    { label: "Issued", value: totals.issued, tone: "text-amber" },
    { label: closed ? "Closing" : "Balance now", value: totals.closing },
  ];
  return (
    <div className="border-b border-border p-4">
      <dl className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {boxes.map((b) => (
          <div key={b.label} className="rounded-md border border-border bg-black/[0.02] px-3 py-2">
            <dt className="text-xs text-muted">{b.label}</dt>
            <dd className={`text-base font-semibold ${b.tone ?? ""}`}>
              {formatQty(b.value)} {unit}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted">Totals leave out corrections (reopened purchases and voids). The Reason filter does not change them.</p>
    </div>
  );
}
