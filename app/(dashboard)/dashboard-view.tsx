"use client";

import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { StatCard, Card, CardHeader, CardBody } from "@/components/ui/card";
import { LegacyTag } from "@/components/ui/legacy-tag";
import { HideLegacyToggle } from "@/components/ui/hide-legacy-toggle";
import { PageHeader } from "@/components/ui/page-header";
import { useHideLegacy } from "@/lib/hooks/use-hide-legacy";
import { formatDate, formatQty, fpBatchBoth, isLegacyCode, todayIst } from "@/lib/utils";
import type { AlertRow } from "./dashboard-alerts";
import type { FpInProgressRow } from "@/lib/fp-in-progress";
import type { CalibrationState } from "@/lib/calibration";
import { CalibrationBadge } from "./equipment/calibration-badge";
import dynamic from "next/dynamic";

// React review (1 Nov 2026): the chart library (about 0.4 MB) loads after the rest of the
// Dashboard, since the charts are the last block on the page.
const DashboardCharts = dynamic(() => import("./charts").then((m) => m.DashboardCharts), {
  ssr: false,
  loading: () => <p className="text-sm text-muted">Loading charts…</p>,
});

// ACC-26 (29 Sept 2026): the "Hide legacy data" switch lives in the browser,
// so the Dashboard can't decide server-side what to leave out. The server
// sends every count twice (all rows, and rows that are not legacy) and every
// chart row with a legacy flag; this component picks according to the switch.
// It uses the same test as every list: a LEG- code.

export type CountPair = { all: number; nonLegacy: number };
export type QcStatusCounts = Record<"submitted" | "checker_approved" | "approved" | "rejected", CountPair>;

export type DashboardData = {
  rawMaterials: CountPair;
  vendors: CountPair;
  mfrs: CountPair;
  finishedBatches: CountPair;
  pos30: CountPair;
  qc: QcStatusCounts;
  lowStock: { id: string; name: string; item_code: string; threshold: string | number; unit: string; onHand: number; usable: number | null; compared: number }[];
  retestSoon: AlertRow[];
  expirySoon: AlertRow[];
  fpInProgress: FpInProgressRow[];
  fpInProgressTotal: number;
  equipmentDue: { id: string; equipment_code: string; name: string; room_no: string | null; next_calibration_due: string | null; state: CalibrationState }[];
  ledger30: { event_type: string; event_at: string; quantity: number; unit: string; legacy: boolean }[];
  purchase30: { created_at: string; value: number; legacy: boolean }[];
  fp30: { created_at: string; legacy: boolean }[];
  days: string[];
};

const MAX_ALERTS = 8;

function daysUntil(date: string): number {
  const ms = Date.parse(`${date}T00:00:00Z`) - Date.parse(`${todayIst()}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

// B15: one alert — what it is (item, batch, Raw material / Finished product) and when.
// SCAN-P4-05 / SCAN-P7-08: a date that has already passed stays on the card,
// in red; every line opens Expiry and Retest Ageing, which lists the batch.
const AGEING_HREF = "/inventory/ageing";

function AlertLine({ row, verb }: { row: AlertRow; verb: "retest" | "expires" }) {
  const days = daysUntil(row.date);
  const overdue = row.overdue === true || days < 0;
  const href = overdue ? `${AGEING_HREF}?bucket=${verb === "expires" ? "expired" : "retest_overdue"}` : AGEING_HREF;
  const when = overdue
    ? `${verb === "expires" ? "expired" : "retest was due"} ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago`
    : days <= 0
      ? "today"
      : days === 1
        ? "in 1 day"
        : `in ${days} days`;
  return (
    <Link href={href} className="flex items-start gap-2 text-sm hover:underline">
      <TriangleAlert className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${overdue ? "text-red" : "text-amber"}`} />
      <span>
        <span className="font-medium">{row.title}</span> · {row.batch}
        <LegacyTag show={row.opening} />
        <span
          className={`ml-2 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold no-underline ${
            row.kind === "fp" ? "bg-blue-100 text-blue-800" : "bg-gray-100 text-gray-700"
          }`}
        >
          {row.kind === "fp" ? "Finished product" : "Raw material"}
        </span>
        <span className={`block text-xs ${overdue ? "font-medium text-red" : "text-muted"}`}>
          {row.ar ? `${row.ar} · ` : ""}
          {overdue ? when : `${verb} ${formatDate(row.date)} · ${when}`}
          {overdue ? ` (${formatDate(row.date)})` : ""}
        </span>
      </span>
    </Link>
  );
}

export function DashboardView({ data, tasks }: { data: DashboardData; tasks?: React.ReactNode }) {
  const [hideLegacy] = useHideLegacy();
  const pick = (c: CountPair) => (hideLegacy ? c.nonLegacy : c.all);
  const keep = <T extends { legacy: boolean }>(rows: T[]) => (hideLegacy ? rows.filter((r) => !r.legacy) : rows);

  const qc = {
    submitted: pick(data.qc.submitted),
    checker_approved: pick(data.qc.checker_approved),
    approved: pick(data.qc.approved),
    rejected: pick(data.qc.rejected),
  };
  const pendingQc = qc.submitted + qc.checker_approved;

  const lowStock = hideLegacy ? data.lowStock.filter((it) => !isLegacyCode(it.item_code)) : data.lowStock;
  const retestAll = keep(data.retestSoon);
  const expiryAll = keep(data.expirySoon);
  const retestSoon = retestAll.slice(0, MAX_ALERTS);
  const expirySoon = expiryAll.slice(0, MAX_ALERTS);
  const inProgressAll = hideLegacy ? data.fpInProgress.filter((r) => !r.is_legacy) : data.fpInProgress;
  const inProgress = inProgressAll.slice(0, MAX_ALERTS);
  const equipmentDue = data.equipmentDue.slice(0, MAX_ALERTS);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="What needs attention today, current totals, and the last 30 days of activity."
        action={<HideLegacyToggle />}
      />
      {tasks}

      {/* UX-03 (Ravi, 25 Oct 2026): what needs attention comes before the counts. */}
      {(lowStock.length > 0 || retestSoon.length > 0 || expirySoon.length > 0 || inProgress.length > 0 || equipmentDue.length > 0) && (
        <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {lowStock.length > 0 && (
            <Card className="border-amber/40">
              <CardHeader title={`Low stock (${lowStock.length})`} />
              <CardBody className="flex flex-col gap-2">
                {lowStock.slice(0, 8).map((it) => (
                  <Link key={it.id} href="/items?category=all" className="flex items-center gap-2 text-sm hover:underline">
                    <TriangleAlert className="h-3.5 w-3.5 text-amber shrink-0" />
                    {it.name} ({it.item_code}) —{" "}
                    {it.usable !== null
                      ? `${formatQty(it.usable)} ${it.unit} usable now (${formatQty(it.onHand)} on hand), threshold ${it.threshold}`
                      : `${formatQty(it.onHand)} ${it.unit} on hand, threshold ${it.threshold}`}
                  </Link>
                ))}
                {lowStock.length > 8 && (
                  <Link href="/inventory/balance?type=all" className="text-xs font-medium text-brand hover:underline">
                    + {lowStock.length - 8} more in Stock Position
                  </Link>
                )}
              </CardBody>
            </Card>
          )}
          {equipmentDue.length > 0 && (
            <Card className="border-amber/40">
              <CardHeader title="Equipment calibration overdue or due in the next 30 days" />
              <CardBody className="flex flex-col gap-3">
                {equipmentDue.map((e) => (
                  <Link key={e.id} href={`/equipment/${e.id}`} className="flex items-start gap-2 text-sm hover:underline">
                    <TriangleAlert className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${e.state.tone === "overdue" ? "text-red" : "text-amber"}`} />
                    <span className="flex-1">
                      <span className="font-mono text-xs">{e.equipment_code}</span> <span className="font-medium">{e.name}</span>
                      {e.room_no && <span className="text-muted"> · {e.room_no}</span>}
                      <span className="block text-xs text-muted">Next due {formatDate(e.next_calibration_due)}</span>
                    </span>
                    <CalibrationBadge state={e.state} />
                  </Link>
                ))}
                {data.equipmentDue.length > equipmentDue.length && (
                  <Link href="/equipment" className="text-xs font-medium text-brand hover:underline">
                    + {data.equipmentDue.length - equipmentDue.length} more on the Equipment page
                  </Link>
                )}
              </CardBody>
            </Card>
          )}
          {inProgress.length > 0 && (
            <Card className="border-amber/40">
              <CardHeader title="Finished product batches in progress" />
              <CardBody className="flex flex-col gap-3">
                {inProgress.map((r) => (
                  <Link key={r.id} href="/qc" className="flex items-start gap-2 text-sm hover:underline">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 text-amber shrink-0" />
                    <span>
                      <span className="font-medium">{r.mfr_definitions?.name ?? "—"}</span> · {fpBatchBoth(r.batch_number, r.short_batch_no)}
                      <LegacyTag show={r.is_legacy} />
                      <span className="block text-xs text-muted">Started {formatDate(r.batch_start_date ?? r.created_at)}</span>
                    </span>
                  </Link>
                ))}
                {(inProgressAll.length > inProgress.length || (!hideLegacy && data.fpInProgressTotal > data.fpInProgress.length)) && (
                  <Link href="/qc" className="text-xs font-medium text-brand hover:underline">
                    + more on the QC page
                  </Link>
                )}
              </CardBody>
            </Card>
          )}
          {retestSoon.length > 0 && (
            <Card className="border-amber/40">
              <CardHeader title="Retest overdue or due in the next 90 days" />
              <CardBody className="flex flex-col gap-3">
                {retestSoon.map((q) => (
                  <AlertLine key={q.key} row={q} verb="retest" />
                ))}
                {retestAll.length > retestSoon.length && (
                  <Link href={AGEING_HREF} className="text-xs font-medium text-brand hover:underline">
                    + {retestAll.length - retestSoon.length} more in Expiry and Retest Ageing
                  </Link>
                )}
              </CardBody>
            </Card>
          )}
          {expirySoon.length > 0 && (
            <Card className="border-amber/40">
              <CardHeader title="Expired or expiring in the next 90 days" />
              <CardBody className="flex flex-col gap-3">
                {expirySoon.map((q) => (
                  <AlertLine key={q.key} row={q} verb="expires" />
                ))}
                {expiryAll.length > expirySoon.length && (
                  <Link href={AGEING_HREF} className="text-xs font-medium text-brand hover:underline">
                    + {expiryAll.length - expirySoon.length} more in Expiry and Retest Ageing
                  </Link>
                )}
              </CardBody>
            </Card>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Raw materials" value={pick(data.rawMaterials)} href="/items" />
        <StatCard label="Vendors" value={pick(data.vendors)} href="/vendors" />
        <StatCard label="MFR definitions" value={pick(data.mfrs)} href="/mfr" />
        <StatCard label="Finished batches" value={pick(data.finishedBatches)} href="/finished-product" />
        <StatCard label="POs (30d)" value={pick(data.pos30)} href="/purchase" />
        <StatCard label="Pending QC" value={pendingQc} href="/qc" />
      </div>

      <div className="mt-6">
        <DashboardCharts
          qcCounts={qc}
          ledger30={keep(data.ledger30)}
          purchase30={keep(data.purchase30)}
          fp30={keep(data.fp30)}
          days={data.days}
        />
      </div>
    </div>
  );
}
