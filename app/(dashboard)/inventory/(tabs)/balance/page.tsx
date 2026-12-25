import { lowStockCheck } from "@/lib/low-stock";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { StockPositionTable, type PositionRow } from "./stock-position-table";
import { TypeButtons } from "../type-buttons";
import { categoriesOf, parseStockType, STOCK_TYPES } from "@/lib/stock-types";

type ItemRow = {
  id: string;
  item_code: string;
  name: string;
  unit: string | null;
  low_stock_threshold: string | number | null;
  category: string;
};

// item_position (0031_stock_position.sql) — one row per item (including
// items with zero ledger activity), generic breakdown columns the page
// picks from per category. `on_hand` is computed with the exact same
// expression stock_balance already used, so it can be relied on the same
// way — this replaces the separate stock_balance query the old Stock
// Balance page made, not just adds to it.
type PositionQueryRow = {
  item_id: string;
  received: string | number;
  yielded: string | number;
  held_qc: string | number;
  held_stability: string | number;
  held_rnd: string | number;
  consumed_by_fp: string | number;
  issued_packaging: string | number;
  consumed_by_packaging: string | number;
  packaged_yield: string | number;
  issued_store: string | number;
  issued_rnd: string | number;
  wastage: string | number;
  production_rm_yield: string | number;
  rejected: string | number;
  on_hand: string | number;
};

// item_stock_status (0105): raw material split by QC status.
type StatusQueryRow = {
  item_id: string;
  usable: string | number;
  awaiting_qc: string | number;
  retest_due: string | number;
  expired: string | number;
};

// FB-0064 (25 Dec 2026): one item type at a time; opens on Raw material, like the Ledger.
export default async function StockPositionPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const type = parseStockType((await searchParams).type) ?? "raw";
  const categories = categoriesOf(type);
  const supabase = await createClient();
  // SCAN-P5-07: give back the raw material of a draft that has sat for more than
  // 30 minutes (the cancel is lazy), so the figures below do not hide it.
  await supabase.rpc("expire_stale_fp_drafts");

  // known-issues.md ("Row-cap truncation") — Supabase/PostgREST enforces
  // its max-rows cap (this project's is 1,000) server-side; a client
  // `.limit()` above that number is silently capped back down to it, not
  // honored — confirmed live: `.limit(5000)` alone still truncated at
  // exactly 1,000 rows post-deploy. With ~2,200 active items on file, and
  // this page joining two separate queries client-side by item_id, that
  // truncation doesn't just drop items past the cap — item_position (a
  // plain `group by` over a view, no inherent order) gets capped in a
  // different row order than `items`, so an item well inside the items
  // page can still fall outside item_position's page and silently render
  // as all-zero rather than missing outright (exactly what happened to
  // "A. Jatamansi Tail" / FP-00001 in live verification). Real fix:
  // fetchAllRows pages both queries in max-rows-sized windows via
  // `.range()` until each is exhausted, so neither ever truncates
  // regardless of how large the table grows. Both queries need a
  // deterministic `.order()` for `.range()` pagination to be valid.
  const [{ data: items, error: itemsError }, { data: positions, error: positionError }, { data: statuses, error: statusError }] = await Promise.all([
    fetchAllRows<ItemRow>((from, to) =>
      supabase
        .from("items")
        .select("id, item_code, name, unit, low_stock_threshold, category")
        .eq("active", true)
        .order("created_at", { ascending: false })
        .order("id", { ascending: true }) // ACC-07: unique tiebreaker so pages never overlap or skip
        .range(from, to)
        .returns<ItemRow[]>()
    ),
    fetchAllRows<PositionQueryRow>((from, to) =>
      supabase
        .from("item_position")
        .select(
          "item_id, received, yielded, held_qc, held_stability, held_rnd, consumed_by_fp, issued_packaging, consumed_by_packaging, packaged_yield, issued_store, issued_rnd, wastage, production_rm_yield, rejected, on_hand"
        )
        .order("item_id", { ascending: true })
        .range(from, to)
        .returns<PositionQueryRow[]>()
    ),
    fetchAllRows<StatusQueryRow>((from, to) =>
      supabase
        .from("item_stock_status")
        .select("item_id, usable, awaiting_qc, retest_due, expired")
        .order("item_id", { ascending: true })
        .range(from, to)
        .returns<StatusQueryRow[]>()
    ),
  ]);

  const positionMap = new Map((positions ?? []).map((p) => [p.item_id, p]));
  const statusMap = new Map((statuses ?? []).map((x) => [x.item_id, x]));

  const shown = categories ? (items ?? []).filter((it) => categories.includes(it.category)) : (items ?? []);
  const rows: PositionRow[] = shown.map((it) => {
    const p = positionMap.get(it.id);
    const onHand = p ? Number(p.on_hand) : 0;
    const threshold = it.low_stock_threshold === null ? null : Number(it.low_stock_threshold);
    // QC status split exists for raw material only (0105).
    const st = statusMap.get(it.id);
    const hasStatus = it.category === "raw";
    const usable = st ? Number(st.usable) : 0;
    const awaitingQc = st ? Number(st.awaiting_qc) : 0;
    const retestDue = st ? Number(st.retest_due) : 0;
    const expired = st ? Number(st.expired) : 0;
    return {
      ...it,
      onHand,
      // SCAN-P3-10: raw material is flagged on usable stock (lib/low-stock.ts).
      low: lowStockCheck({ category: it.category, threshold, onHand, usable }).low,
      received: p ? Number(p.received) : 0,
      yielded: p ? Number(p.yielded) : 0,
      heldQc: p ? Number(p.held_qc) : 0,
      heldStability: p ? Number(p.held_stability) : 0,
      heldRnd: p ? Number(p.held_rnd) : 0,
      consumedByFp: p ? Number(p.consumed_by_fp) : 0,
      issuedPackaging: p ? Number(p.issued_packaging) : 0,
      consumedByPackaging: p ? Number(p.consumed_by_packaging) : 0,
      packagedYield: p ? Number(p.packaged_yield) : 0,
      issuedStore: p ? Number(p.issued_store) : 0,
      issuedRnd: p ? Number(p.issued_rnd) : 0,
      wastage: p ? Number(p.wastage) : 0,
      productionRmYield: p ? Number(p.production_rm_yield) : 0,
      rejected: p ? Number(p.rejected) : 0,
      hasStatus,
      usable,
      awaitingQc,
      retestDue,
      expired,
      // On hand that is not in any batch (old imported ledger rows); anything
      // beyond rounding shows up here instead of being lost.
      notInBatch: hasStatus ? Math.max(Math.round((onHand - usable - awaitingQc - retestDue - expired) * 1000) / 1000, 0) : 0,
    };
  });

  return (
    <Card>
      <div className="border-b border-border pb-4">
        <TypeButtons path="/inventory/balance" type={type} />
      </div>
      {(itemsError || positionError || statusError) && (
        <p className="p-4 text-sm text-red">{itemsError?.message ?? positionError?.message ?? statusError?.message}</p>
      )}
      <StockPositionTable key={type} rows={rows} title={type === "all" ? undefined : `Stock Position, ${STOCK_TYPES.find((t) => t.value === type)!.label}`} />
    </Card>
  );
}
