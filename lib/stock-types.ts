// FB-0064 (25 Dec 2026): the item types the Inventory screens are split by. Unpacked finished
// product ("processed") and its packs ("packaged_fp") are one type here.
export type StockType = "raw" | "packaging" | "finished" | "all";

export const STOCK_TYPES: { value: StockType; label: string; items: string }[] = [
  { value: "raw", label: "Raw material", items: "All raw materials" },
  { value: "packaging", label: "Packaging", items: "All packaging materials" },
  { value: "finished", label: "Finished product", items: "All finished products" },
  { value: "all", label: "All", items: "All items" },
];

/** One name per item category, where several types are listed together. */
export const CATEGORY_NAMES: Record<string, string> = {
  raw: "Raw material",
  packaging: "Packaging",
  processed: "Unpacked finished product",
  packaged_fp: "Packed finished product",
};

export function parseStockType(value: string | undefined): StockType | null {
  return STOCK_TYPES.find((t) => t.value === value)?.value ?? null;
}

export function stockTypeOf(category: string | null | undefined): StockType {
  if (category === "raw" || category === "packaging") return category;
  return category === "processed" || category === "packaged_fp" ? "finished" : "all";
}

/** The item categories of a type; null = every category. */
export function categoriesOf(type: StockType): string[] | null {
  if (type === "all") return null;
  return type === "finished" ? ["processed", "packaged_fp"] : [type];
}
