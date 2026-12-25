import { istDayStart, istDayEnd } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { Card } from "@/components/ui/card";
import { InventoryLedgerTable, type LedgerRow } from "./inventory-ledger-table";
import { LedgerFilters, type ItemFilterOption } from "./ledger-filters";
import { PackedView } from "./packed-view";
import { StockCard } from "./stock-card";
import { TypeButtons } from "./type-buttons";
import { enrichLedgerRows, type RawLedgerRow } from "@/lib/ledger-enrich";
import { reasonFiltersFor, stockCardTotals } from "@/lib/ledger-reasons";
import { filterText } from "@/lib/packaging-list";
import type { PackedIssue } from "@/lib/packed-groups";
import { categoriesOf, parseStockType, STOCK_TYPES, stockTypeOf, type StockType } from "@/lib/stock-types";
import { friendlyDbError } from "@/lib/db-errors";

const LEDGER_LIMIT = 1000;

function isValidDate(s: string | undefined): s is string {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Search = { type?: string; view?: string; item?: string; reason?: string; dept?: string; from?: string; to?: string };

// FB-0064 (picture approved 25 Dec 2026): the Ledger as stock registers, one per item type.
export default async function InventoryLedgerPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const from = isValidDate(params.from) ? params.from : "";
  const to = isValidDate(params.to) ? params.to : "";
  const supabase = await createClient();

  // ACC-08: paged — .limit(5000) was still cut to 1,000 by the server.
  const { data: allItems } = await fetchAllRows((a, b) =>
    supabase
      .from("items")
      .select("id, item_code, name, category")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(a, b)
      .returns<ItemFilterOption[]>()
  );
  const options = [...(allItems ?? [])];

  // A link may name an item without its type (Stock Statement), or an item that is now inactive.
  let item = params.item ? options.find((i) => i.id === params.item) : undefined;
  if (params.item && !item && /^[0-9a-f-]{36}$/i.test(params.item)) {
    const { data } = await supabase.from("items").select("id, item_code, name, category").eq("id", params.item).maybeSingle<ItemFilterOption>();
    if (data) {
      item = data;
      options.push(data);
    }
  }
  const packed = params.view === "packed" && (params.type === "finished" || !params.type);
  let type: StockType = parseStockType(params.type) ?? (packed ? "finished" : item ? stockTypeOf(item.category) : "raw");
  // Packs have no register of their own (their balance is always zero): their movements are under All.
  if (item?.category === "packaged_fp") type = "all";
  else if (item && type !== "all") type = stockTypeOf(item.category);
  const showPacked = packed && type === "finished";

  // Finished product here is the unpacked product; its packs have the Packed view.
  const categories = type === "finished" ? ["processed"] : categoriesOf(type);
  const typeItems = categories ? options.filter((i) => categories.includes(i.category ?? "")) : options;
  const typeInfo = STOCK_TYPES.find((t) => t.value === type)!;
  const reasons = reasonFiltersFor(categories);
  const reason = reasons.find((r) => r.value === params.reason);
  const dept = params.dept === "store" || params.dept === "rnd" ? params.dept : "";

  return (
    <Card>
      <TypeButtons path="/inventory" type={type} packed={showPacked} dates={{ from, to }} />
      <LedgerFilters
        type={type}
        packed={showPacked}
        items={typeItems}
        allItems={typeInfo.items}
        itemId={item?.id ?? ""}
        choice={
          showPacked
            ? {
                name: "dept",
                label: "Issued to",
                all: "Store and R&D",
                value: dept,
                options: [
                  { value: "store", label: "Store" },
                  { value: "rnd", label: "R&D" },
                ],
              }
            : { name: "reason", label: "Reason", all: "All reasons", value: reason?.value ?? "", options: reasons.map(({ value, label }) => ({ value, label })) }
        }
        from={from}
        to={to}
      />
      {showPacked ? (
        <Packed supabase={supabase} itemId={item?.id ?? ""} dept={dept} from={from} to={to} />
      ) : (
        <Register supabase={supabase} type={type} typeLabel={typeInfo.label} categories={categories} itemId={item?.id ?? ""} reason={reason} from={from} to={to} />
      )}
    </Card>
  );
}

async function Register({
  supabase,
  type,
  typeLabel,
  categories,
  itemId,
  reason,
  from,
  to,
}: {
  supabase: Supabase;
  type: StockType;
  typeLabel: string;
  categories: string[] | null;
  itemId: string;
  reason: ReturnType<typeof reasonFiltersFor>[number] | undefined;
  from: string;
  to: string;
}) {
  // inventory_ledger_with_balance (0031) adds each item's running balance. Filters run in the
  // database, because only the newest 1,000 movements are read.
  //
  // Ravi (14 Sept 2026), two rounds. First: "first entry should be of
  // Purchase(Push) and then samples should be pulled out in order of Q,
  // Stability & R&D to reflect correct running balance." Root cause:
  // submit_purchase_order() (0028_ledger_sample_pull_fix.sql) inserts the
  // push then the three sample pulls inside one function call, so they
  // all get the exact same event_at — Postgres's now() is constant for
  // the whole transaction, not per-statement. This query only ever
  // ordered by event_at, with no tiebreaker, so SQL left the display
  // order of same-instant rows unspecified. Second round, clarifying the
  // intent: the page's overall convention is newest-first, and same-
  // instant rows should follow that same convention — each new event
  // (Purchase, then QC, then Stability, then R&D, in the real order
  // submit_purchase_order() writes them) should land at the TOP of its
  // tied group as it's added, pushing earlier same-instant rows down —
  // "purchase first, then QC lands on top and purchase slides to 2nd,
  // then stability lands on top and QC goes 2nd/purchase 3rd, and so
  // on." That is `seq` DESCENDING (most-recently-written row first),
  // matching the primary event_at-descending direction, not ascending —
  // an ascending tiebreak (this file's prior fix) instead read same-
  // instant rows oldest-first, inconsistent with the rest of the page.
  // The view's own running_balance figures (0031_stock_position.sql) are
  // computed with `order by (event_at, seq)` ascending internally, which
  // is correct and untouched by this — that's the math (push happens
  // before its pulls, so the balance must add before it subtracts), not
  // the display order, and the two are allowed to differ: seq DESC here
  // only changes which row of a tied group is drawn first, never what
  // running_balance value is stored on any row.
  let query = supabase
    .from("inventory_ledger_with_balance")
    .select(
      "id, event_at, event_type, quantity, unit, department, reference_type, reference_id, event_by, reason, running_balance, items!inner(name, item_code, category), purchase_lines(batch_number, is_legacy), production_issue_batches(batch_number)"
    )
    .order("event_at", { ascending: false })
    .order("seq", { ascending: false })
    .limit(LEDGER_LIMIT);
  if (itemId) query = query.eq("item_id", itemId);
  else if (categories) query = query.in("items.category", categories);
  if (reason?.types) query = query.in("reference_type", reason.types);
  if (reason?.wastage !== undefined) query = reason.wastage ? query.eq("event_type", "wastage") : query.neq("event_type", "wastage");
  if (reason?.production !== undefined) {
    query = reason.production ? query.eq("department", "production") : query.or("department.is.null,department.neq.production");
  }
  if (from) query = query.gte("event_at", istDayStart(from));
  if (to) query = query.lte("event_at", istDayEnd(to));

  const [{ data, error }, card] = await Promise.all([query.returns<RawLedgerRow[]>(), itemId ? readStockCard(supabase, itemId, from, to) : null]);
  const rows: LedgerRow[] = await enrichLedgerRows(supabase, data ?? []);

  return (
    <>
      {error && <p className="p-4 text-sm text-red">{friendlyDbError(error, "Couldn't load this list.")}</p>}
      {card?.error && <p className="p-4 text-sm text-red">{friendlyDbError(card.error, "Couldn't load this item's totals.")}</p>}
      {card && !card.error && <StockCard totals={card.totals} unit={card.unit} closed={!!to} />}
      <InventoryLedgerTable
        rows={rows}
        ledgerLimit={LEDGER_LIMIT}
        oneItem={!!itemId}
        showType={type === "all" && !itemId}
        balanceLabel={type === "finished" ? "Unpacked balance" : undefined}
        title={type === "all" ? undefined : `Inventory Ledger, ${typeLabel}`}
      />
    </>
  );
}

// Every movement of the item up to the To date, so the opening stock is right.
async function readStockCard(supabase: Supabase, itemId: string, from: string, to: string) {
  type Row = { id: string; event_at: string; event_type: string; reference_type: string | null; quantity: string | number; unit: string | null };
  const { data, error } = await fetchAllRows((a, b) => {
    let q = supabase.from("inventory_ledger").select("id, event_at, event_type, reference_type, quantity, unit").eq("item_id", itemId);
    if (to) q = q.lte("event_at", istDayEnd(to));
    return q.order("id", { ascending: true }).range(a, b).returns<Row[]>();
  });
  return { error, unit: data?.[0]?.unit ?? "", totals: stockCardTotals(data ?? [], from ? istDayStart(from) : null) };
}

async function Packed({ supabase, itemId, dept, from, to }: { supabase: Supabase; itemId: string; dept: string; from: string; to: string }) {
  type Row = {
    id: string;
    code: string;
    pack_size: string;
    pack_size_qty: string | number | null;
    unit_count: string | number;
    department: string;
    issue_date: string;
    packing_start: string | null;
    packing_end: string | null;
    voided_at: string | null;
    void_reason: string | null;
    finished_product_batches: {
      batch_number: string;
      short_batch_no: string | null;
      mfr_definitions: { items: { id: string; item_code: string; name: string } | null } | null;
    } | null;
  };
  const { data, error } = await fetchAllRows((a, b) => {
    let q = supabase
      .from("packaging_issues")
      .select(
        "id, code, pack_size, pack_size_qty, unit_count, department, issue_date, packing_start, packing_end, voided_at, void_reason, finished_product_batches(batch_number, short_batch_no, mfr_definitions(items(id, item_code, name)))"
      )
      .in("department", dept ? [dept] : ["store", "rnd"]);
    if (from) q = q.gte("issue_date", from);
    if (to) q = q.lte("issue_date", to);
    return q
      .order("issue_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(a, b)
      .returns<Row[]>();
  });
  const issues: PackedIssue[] = (data ?? [])
    .filter((r) => !itemId || r.finished_product_batches?.mfr_definitions?.items?.id === itemId)
    .map((r) => {
      const batch = r.finished_product_batches;
      const product = batch?.mfr_definitions?.items;
      return {
        id: r.id,
        code: r.code,
        itemCode: product?.item_code ?? "",
        product: product?.name ?? "—",
        packSize: r.pack_size,
        packSizeQty: r.pack_size_qty === null ? null : Number(r.pack_size_qty),
        packs: Number(r.unit_count),
        department: r.department,
        issueDate: r.issue_date,
        packingStart: r.packing_start,
        packingEnd: r.packing_end,
        batch: batch?.batch_number ?? "",
        shortBatch: batch?.short_batch_no ?? null,
        voided: !!r.voided_at,
        voidReason: r.void_reason,
      };
    });
  return (
    <>
      {error && <p className="p-4 text-sm text-red">{friendlyDbError(error, "Couldn't load this list.")}</p>}
      <PackedView issues={issues} note={filterText({ from, to, department: dept })} />
    </>
  );
}
