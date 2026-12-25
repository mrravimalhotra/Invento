"use client";

import { useCallback, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { LegacyTag } from "@/components/ui/legacy-tag";
import { Button, LinkButton } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { DateInput } from "@/components/ui/date-input";
import { PageHeader } from "@/components/ui/page-header";
import { cn, formatDate, formatNumber, formatQty, isLegacyCode, fpBatchBoth, fpBatchShort } from "@/lib/utils";
import { VoidIssueBox } from "./void-issue-box";
import type { TableExport } from "@/lib/table-export";
import {
  activeFilterCount,
  DEPARTMENT_LABELS,
  extraUsed,
  filterText,
  matchesFilters,
  NO_FILTERS,
  packedText,
  packingDatesText,
} from "@/lib/packaging-list";
import {
  materialsSummary,
  rmFpBatchesText,
  rmFpItemCodes,
  rmFpItemCodesText,
  type PackagingMaterialRow,
  type ProductionIssueBatchRow,
} from "@/lib/packaging-materials";

export type { PackagingMaterialRow };

export type PackagingRow = {
  id: string;
  code: string;
  pack_size: string;
  unit_count: number | string;
  department: string;
  created_at: string;
  issue_date: string;
  // FB-0066: empty for Production and for issues saved before 25 Dec 2026.
  packing_start: string | null;
  packing_end: string | null;
  finished_product_batches: {
    batch_number: string;
    short_batch_no: string | null;
    is_legacy: boolean;
    mfr_definitions: { items: { item_code: string; name: string; unit: string | null } | null } | null;
  } | null;
  // P6-01: bulk used (in the product's unit), and the void, if any.
  fp_qty_consumed: number | string | null;
  voided_fp_qty: number | string | null;
  voided_at: string | null;
  void_reason: string | null;
  voided_by_name?: string | null;
  packaging_issue_items: PackagingMaterialRow[] | null;
  production_issue_batches: ProductionIssueBatchRow[] | null;
};

// P6-01: what a void puts back, listed in the confirmation box.
function goesBack(r: PackagingRow): string[] {
  const fp = r.finished_product_batches;
  const item = fp?.mfr_definitions?.items;
  const out: string[] = [];
  if (r.fp_qty_consumed != null && fp) {
    out.push(
      `${formatQty(r.fp_qty_consumed)} ${item?.unit ?? ""} of bulk to batch ${fpBatchShort(fp.batch_number, fp.short_batch_no)}${item ? ` (${item.item_code} · ${item.name})` : ""}`
    );
  }
  for (const m of r.packaging_issue_items ?? []) {
    out.push(`${formatQty(m.quantity)} ${m.unit} × ${m.items?.name ?? "material"} to the batches it came from`);
  }
  if (r.department === "production") {
    out.push("its RM-FP batch leaves stock and its QC record is marked Void (refused if that batch has been used)");
  } else {
    out.push(`the ${formatNumber(r.unit_count, 0)} packs are taken off Packaged Finished Product stock`);
  }
  return out;
}

const productName = (r: PackagingRow) => r.finished_product_batches?.mfr_definitions?.items?.name ?? "";
const batchText = (r: PackagingRow) =>
  r.finished_product_batches ? fpBatchBoth(r.finished_product_batches.batch_number, r.finished_product_batches.short_batch_no) : "";

// FB-0066 redesign (picture approved 25 Dec 2026): the parts below are shared by the table and the phone cards.
function Product({ r }: { r: PackagingRow }) {
  return (
    <div className="min-w-0">
      <p className="text-[15px]">{productName(r) || "—"}</p>
      <p className="whitespace-nowrap text-[13px] text-muted">
        {batchText(r)}
        <LegacyTag show={!!r.finished_product_batches?.is_legacy} />
      </p>
    </div>
  );
}

function Packed({ r }: { r: PackagingRow }) {
  const p = packedText(r);
  return (
    <div className="whitespace-nowrap">
      <p>
        <span className="text-[15px] font-medium">{p.count}</span> {p.word}
      </p>
      <p className="text-[13px] text-muted">{p.detail}</p>
    </div>
  );
}

function PackingDates({ r }: { r: PackagingRow }) {
  return <span className={cn("text-[13px]", !r.packing_start && "text-muted")}>{packingDatesText(r)}</span>;
}

function Department({ r }: { r: PackagingRow }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        r.department === "store" ? "bg-brand-light text-brand-dark" : "bg-black/5 text-foreground"
      )}
    >
      {DEPARTMENT_LABELS[r.department] ?? r.department}
    </span>
  );
}

function Materials({ r }: { r: PackagingRow }) {
  if (r.department === "production") {
    const codes = rmFpItemCodes(r.production_issue_batches);
    if (codes.length === 0) return <>—</>;
    return (
      <div className="text-[13px]">
        <p>Became raw material</p>
        <p className="text-muted">
          {codes.join(", ")} · batch {rmFpBatchesText(r.production_issue_batches)}
        </p>
      </div>
    );
  }
  if (!r.packaging_issue_items?.length) return <>—</>;
  return (
    <ul className="text-[13px] md:min-w-52">
      {r.packaging_issue_items.map((m, i) => {
        const extra = extraUsed(m.quantity, m.unit, r.unit_count);
        return (
          <li key={i} className="flex justify-between gap-4 py-px">
            <span>{m.items?.name ?? "—"}</span>
            <span className="whitespace-nowrap">
              {formatQty(m.quantity)} {m.unit}
              {extra > 0 && (
                <span className="ml-1.5 rounded bg-amber-bg px-1 text-xs text-amber" title={`${formatQty(extra)} more than the number of packs`}>
                  +{formatQty(extra)}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// When, who, why and what came back; the red Void badge is drawn beside it.
function VoidDetails({ r }: { r: PackagingRow }) {
  return (
    <div className="text-[13px]">
      <p className="text-red">
        {formatDate(r.voided_at)}
        {r.voided_by_name ? ` · ${r.voided_by_name}` : ""}: {r.void_reason}
      </p>
      {r.voided_fp_qty != null && (
        <p className="text-muted">
          {formatQty(r.voided_fp_qty)} {r.finished_product_batches?.mfr_definitions?.items?.unit ?? ""} bulk returned
        </p>
      )}
    </div>
  );
}

const DEPARTMENT_CHOICES = ["", "store", "rnd", "production"];

export function PackagingTable({
  rows,
  canVoid = false,
  canCreate = false,
  notice,
  initialQuery,
}: {
  rows: PackagingRow[];
  canVoid?: boolean;
  canCreate?: boolean;
  /** Messages shown under the page title. */
  notice?: React.ReactNode;
  initialQuery?: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const close = useCallback(() => setOpenId(null), []);
  const [filters, setFilters] = useState(NO_FILTERS);
  // The date boxes are redrawn on Clear, so the same date can be typed again afterwards.
  const [clears, setClears] = useState(0);
  const rowFilter = useCallback((r: PackagingRow) => matchesFilters(r, filters), [filters]);

  const voidButton = (r: PackagingRow) =>
    canVoid && !r.voided_at ? (
      <Button size="sm" variant="secondary" aria-label={`Void ${r.code}`} onClick={() => setOpenId((id) => (id === r.id ? null : r.id))}>
        Void
      </Button>
    ) : null;

  const columns: Column<PackagingRow>[] = [
    {
      header: "Issue",
      accessor: (r) => (
        <div className="whitespace-nowrap">
          <p className="text-[15px] font-medium">{r.code}</p>
          <p className="text-[13px] text-muted">Issued {formatDate(r.issue_date)}</p>
        </div>
      ),
      searchValue: (r) => r.code,
    },
    { header: "Product", accessor: (r) => <Product r={r} />, searchValue: (r) => `${productName(r)} ${batchText(r)}` },
    {
      header: "Packed",
      accessor: (r) => <Packed r={r} />,
      sortValue: (r) => Number(r.unit_count),
      searchValue: (r) => r.pack_size,
    },
    {
      header: "Packing dates",
      accessor: (r) => <PackingDates r={r} />,
      sortValue: (r) => r.packing_start ?? "",
    },
    { header: "For", accessor: (r) => <Department r={r} />, sortValue: (r) => DEPARTMENT_LABELS[r.department] ?? r.department },
    {
      header: "Materials used",
      accessor: (r) => <Materials r={r} />,
      searchValue: (r) =>
        [
          ...(r.packaging_issue_items ?? []).map((m) => m.items?.name ?? ""),
          ...(r.production_issue_batches?.length ? [rmFpItemCodesText(r.production_issue_batches), rmFpBatchesText(r.production_issue_batches)] : []),
        ].join(" "),
    },
    {
      header: "Status",
      hideHeader: true,
      accessor: (r) =>
        r.voided_at ? (
          <div className="ml-auto max-w-52 text-right">
            <Badge status="voided">Void</Badge>
            <VoidDetails r={r} />
          </div>
        ) : (
          <div className="text-right">{voidButton(r)}</div>
        ),
      searchValue: (r) => (r.voided_at ? `void ${r.void_reason ?? ""}` : ""),
    },
  ];

  // Excel and PDF of the register: the rows that match the search and filters (FB-0066).
  const exportConfig: TableExport<PackagingRow> = {
    title: "Packing Register",
    filename: "packing-register",
    formats: ["excel", "pdf"],
    note: filterText(filters),
    columns: [
      { header: "Code", value: (r) => r.code },
      {
        header: "FP Batch",
        value: (r) =>
          r.finished_product_batches
            ? fpBatchShort(r.finished_product_batches.batch_number, r.finished_product_batches.short_batch_no)
            : "",
      },
      { header: "Product", value: productName },
      { header: "Pack size", value: (r) => r.pack_size },
      { header: "Unit count", type: "number", decimals: 0, value: (r) => Number(r.unit_count) },
      { header: "Department", value: (r) => DEPARTMENT_LABELS[r.department] ?? r.department },
      { header: "Packaging materials", value: (r) => (r.packaging_issue_items?.length ? materialsSummary(r.packaging_issue_items) : "") },
      { header: "RM-FP item code", value: (r) => (r.production_issue_batches?.length ? rmFpItemCodesText(r.production_issue_batches) : "") },
      { header: "RM-FP batch", value: (r) => (r.production_issue_batches?.length ? rmFpBatchesText(r.production_issue_batches) : "") },
      { header: "Packing start", type: "date", value: (r) => r.packing_start },
      { header: "Packing end", type: "date", value: (r) => r.packing_end },
      { header: "Issue date", type: "date", value: (r) => r.issue_date },
      { header: "Status", value: (r) => (r.voided_at ? `Void (${formatDate(r.voided_at)}): ${r.void_reason ?? ""}` : "") },
    ],
  };

  const hasExtra = useMemo(
    () => rows.some((r) => r.department !== "production" && r.packaging_issue_items?.some((m) => extraUsed(m.quantity, m.unit, r.unit_count) > 0)),
    [rows]
  );

  return (
    <DataTable
      columns={columns}
      rows={rows}
      searchPlaceholder="Code, product, batch or material"
      initialQuery={initialQuery}
      emptyLabel="No packaging issues yet."
      emptyHint="Issues appear here once saved with New issue."
      isLegacy={(r) => isLegacyCode(r.finished_product_batches?.batch_number)}
      isOpeningStock={(r) => !!r.finished_product_batches?.is_legacy}
      exportConfig={exportConfig}
      rowClassName={(r) => (r.voided_at ? "bg-black/[0.02] text-muted" : undefined)}
      rowAfter={(r) =>
        openId === r.id && !r.voided_at ? (
          <VoidIssueBox id={r.id} code={r.code} goesBack={goesBack(r)} onClose={close} />
        ) : null
      }
      rowFilter={rowFilter}
      filterCount={activeFilterCount(filters)}
      onClearFilters={() => {
        setFilters(NO_FILTERS);
        setClears((n) => n + 1);
      }}
      filters={
        <>
          {(["from", "to"] as const).map((end) => (
            <label key={`${end}-${clears}`} className="flex items-center gap-1.5 text-sm text-muted max-md:w-full">
              <span className="max-md:w-10">{end === "from" ? "From" : "To"}</span>
              <DateInput
                className="w-36 text-foreground max-md:flex-1"
                value={filters[end]}
                min={end === "to" ? filters.from : undefined}
                max={end === "from" ? filters.to : undefined}
                onChange={(e) => {
                  const value = e.target.value;
                  setFilters((f) => ({ ...f, [end]: value }));
                }}
              />
            </label>
          ))}
          <div role="group" aria-label="Department" className="flex overflow-hidden rounded-md border border-border bg-white text-sm font-medium">
            {DEPARTMENT_CHOICES.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={filters.department === d}
                onClick={() => setFilters((f) => ({ ...f, department: d }))}
                className={cn(
                  "px-3 py-2 max-md:min-h-11",
                  filters.department === d ? "bg-brand text-white" : "text-muted hover:bg-black/5"
                )}
              >
                {d ? DEPARTMENT_LABELS[d] : "All"}
              </button>
            ))}
          </div>
        </>
      }
      header={(exportButtons) => (
        <>
          <PageHeader
            title="Packaging"
            description="What was packed, from which batch, and where it went."
            action={
              <>
                {exportButtons}
                {canCreate && <LinkButton href="/packaging/new">New issue</LinkButton>}
              </>
            }
          />
          {notice}
        </>
      )}
      summary={(matching, total) => {
        const voids = matching.filter((r) => r.voided_at).length;
        return (
          <>
            {matching.length < total ? `${matching.length} of ${total}` : total} {total === 1 ? "issue" : "issues"}
            {voids > 0 && `, ${voids} void`}
            {hasExtra && <span className="max-md:hidden"> · amber = more used than the number of packs</span>}
            {filters.from && filters.to && filters.from > filters.to && (
              <span className="text-red"> · the From date is after the To date</span>
            )}
          </>
        );
      }}
      card={(r) => (
        <div>
          <div className="flex items-start justify-between gap-3">
            <p className="text-[15px] font-medium">{r.code}</p>
            <p className="text-[13px] text-muted">Issued {formatDate(r.issue_date)}</p>
          </div>
          <div className="mt-2 flex items-start justify-between gap-3">
            <Product r={r} />
            <div className="flex shrink-0 gap-1.5">
              {r.voided_at && <Badge status="voided">Void</Badge>}
              <Department r={r} />
            </div>
          </div>
          {r.voided_at && <VoidDetails r={r} />}
          <div className="my-2 flex items-end justify-between gap-3">
            <Packed r={r} />
            {voidButton(r)}
          </div>
          {r.department !== "production" && (
            <p className="mb-2 text-[13px] text-muted">
              Packing dates: <PackingDates r={r} />
            </p>
          )}
          <div className="border-t border-border pt-2">
            <Materials r={r} />
          </div>
        </div>
      )}
    />
  );
}
