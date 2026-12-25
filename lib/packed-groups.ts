// FB-0064: the Ledger's Packed view. Packing issues grouped by product and pack size.
export type PackedIssue = {
  id: string;
  code: string;
  itemCode: string;
  product: string;
  packSize: string;
  packSizeQty: number | null;
  packs: number;
  department: string;
  issueDate: string;
  packingStart: string | null;
  packingEnd: string | null;
  batch: string;
  shortBatch: string | null;
  voided: boolean;
  voidReason: string | null;
};

export type PackedGroup = { key: string; product: string; itemCode: string; packSize: string; packs: number; issues: PackedIssue[] };

/** Groups in product, then pack size order; the issues keep their order. A void issue is listed but not counted. */
export function groupPacked(issues: PackedIssue[]): PackedGroup[] {
  const groups = new Map<string, PackedGroup & { size: number }>();
  for (const i of issues) {
    const key = `${i.itemCode}|${i.packSize}`;
    let g = groups.get(key);
    if (!g) {
      g = { key, product: i.product, itemCode: i.itemCode, packSize: i.packSize, packs: 0, issues: [], size: i.packSizeQty ?? 0 };
      groups.set(key, g);
    }
    g.issues.push(i);
    if (!i.voided) g.packs += i.packs;
  }
  return [...groups.values()].sort(
    (a, b) => a.product.localeCompare(b.product) || a.itemCode.localeCompare(b.itemCode) || a.size - b.size || a.packSize.localeCompare(b.packSize, undefined, { numeric: true })
  );
}
