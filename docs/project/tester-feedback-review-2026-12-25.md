# Tester feedback review, 25 Dec 2026

**Analysis and proposal; decisions and builds since then are in section 2a.** Read from the live database with read-only queries: 60 tickets in all (40 Implemented, 4 Rejected, 16 Awaiting review; after the closures in section 2: 43, 4 and 13). Nine are new (FB-0062 to FB-0070, all from Namrata Gaikwad, 22 Dec 2026).

"Checked" means compared with the code on `main` (`c9324b1`) and the live records (migrations 0001 to 0128).

## 1. New tickets

| Ticket | Request (short) | What the app does today (checked) | Finding | Size |
|---|---|---|---|---|
| FB-0062 | Item Master: only Raw material and Packing material; remove Finished product and Packaged finished product | Five tabs: All, Raw material, Packaging, Finished product, Packaged finished product. 24 raw, 57 packaging, 10 finished, 10 packaged finished items. Finished items are created by the MFR, not here | Valid. Hide them from this screen only: the records carry stock, batches and packing history and must not be deleted | Small, no migration |
| FB-0063 | Show all raw and packing stock with price; start and end date filter | Raw: the RM Report shows price and value, as of today only. Packaging: no price on any stock screen. Stock Statement has From / To and category, but no price. All 55 purchase lines have a price | Partly exists. Gap: packaging value, and value over a period. Overlaps SCAN-P7-05 (no stock value report; who may see prices?) | Medium |
| FB-0064 | Inventory Ledger: separate tabs for raw, packing, finished; "all are mixed" (written on Rejected Materials) | Only Stock Statement has a category filter. Ledger, Stock Position, Rejected Materials, Ageing and Retained Samples mix the types; most show a Type or Category column | Valid | Small to medium, no migration |
| FB-0065 | Asks to meet about the ledger and stock statement; "difficult to explain" | – | Not a change request. Hold the meeting before building FB-0063 and FB-0064 | – |
| FB-0066 (a) | Packaging: Start Date and Issue Date options | The list shows Issue date but has no date filter | Valid. Unclear whether "Start Date and Issue Date" means a from/to filter or a second date on each issue | Small |
| FB-0066 (b) | Show the product name, not only the code | The FP Batch column shows the batch numbers only; the product name is not on the list | Valid | Small, no migration |
| FB-0066 (c) | Fill the material quantity from the unit count | Every material quantity is typed by hand. In the latest 15 issues with materials, 33 of 51 material lines equal the unit count; the other 18 are all higher (spares or damage) | Valid. Pre-fill with the unit count but keep it editable | Small, no migration |
| FB-0067 | COA template for packing material | Templates exist for raw materials and MFRs only | Belongs with FB-0068: a template is of no use without a QC step | Large, with FB-0068 |
| FB-0068 | QC quantity for packing material (written on draft PO-0051, which has no lines) | Sample boxes are hidden for packaging lines; packaging is usable as soon as the order is submitted. No packaging item has ever had a QC record (30 records, all raw) | A workflow change, not a field. Related open item: B21 (Control Sample Qty for packaging) | Large, migration |
| FB-0069 | Wastage for packing material | Already works: Record wastage accepts packaging. Used on 10 Oct (D60, 10 nos, "demage cap") and 25 Nov (Amalaki Vati 2000 Labels, 100 nos) | Already exists, so she probably means something more: wastage entered during packing, or a wastage report. To be asked | Unknown |
| FB-0070 | "FP batch FP006-PR01/26, RM batch R023-RM01/26" | The same batches today: `FP-00006-01/26 (PR-01/26)` and `RM-023-01/26` | Reads as a request for a new batch number format. The present short number repeats: PR-01/26 is used by FP-00003, FP-00006, FP-00007 and FP-00009, so on its own it does not identify a batch. The requested format would | Medium, migration |

## 2. Older tickets still Awaiting review

| Ticket | Position |
|---|---|
| FB-0049, FB-0056 | Built 10 Oct 2026. Marked Implemented 25 Dec 2026 |
| FB-0057 | Built 5 Oct 2026. Live record confirms it: the 4.85 kg left of Kulith RM-00009-02/26 was taken out of stock on 6 Oct. Marked Implemented 25 Dec 2026 |
| FB-0048 | Not built (B33). Decision: single label as a choice, or instead of the sheet of six |
| FB-0060 | Not built (B44). Decision: reminder only, or a recorded and signed result |
| FB-0036, FB-0038 | On hold (Ravi). Not reviewed |

**How they were closed:** Ravi approved a one-time write to the live database for these three tickets only (status, category, note, closing date). It was made with the Supabase access token at 13:22 IST on 25 Dec 2026, not through the app, so it is not recorded under a user's name. All other live access stays read-only.

## 2a. Decisions

- **FB-0062 (25 Dec 2026):** keep every tab; open on Raw material and move All to the end. Built the same day (known-issues Pass 134). Marked Implemented the same day by a second one-time write that Ravi approved, for this ticket only. This replaces the "hide the two tabs" suggestion below.
- **FB-0066 a and b (25 Dec 2026):** Packaging list redesigned to Ravi's approved picture (version 3), with the product name and a From / To filter on issue date. Built the same day (Pass 135).
- **FB-0066 c (25 Dec 2026):** the quantity fills in from the unit count and stays editable, with a reminder when a typed figure is lower. Built the same day (Pass 136). FB-0066 was then marked Implemented by a one-time write that Ravi approved, for this ticket only.
- **FB-0066, packing dates (25 Dec 2026):** Ravi explained that packing has a start and an end date, and the issue date can be later. Choice A, dates only, built the same day (Pass 137, migration 0129). Choice B, pack first and issue later, is on hold. The ticket note was then corrected by a one-time write that Ravi approved, for this ticket only.
- **FB-0064, step 1 (25 Dec 2026):** type buttons on the Ledger and Stock Position, a stock card for one item, and Unpacked / Packed views for finished product. Built the same day to approved pictures (Pass 138). Step 2 (Stock Statement, Ageing, Rejected Materials) was built the same day (Pass 139). FB-0064 was then marked Implemented by a one-time write that Ravi approved, for this ticket only.

## 3. Proposal

Each group is separate. Any layout change gets a picture mockup first.

1. **Quick fixes:** FB-0062 (hide the two tabs and leave those items out of All), FB-0066 b (product name), FB-0066 c (pre-filled, editable quantity).
2. **Meeting with Namrata (FB-0065):** settle FB-0063, FB-0064, FB-0066 a, FB-0069 and FB-0070 in one sitting, using section 4.
3. **Inventory screens:** FB-0064 (the same type filter on every Inventory tab that mixes types), then FB-0063 (stock value for raw and packaging, with dates).
4. **Batch number format (FB-0070):** new batches only. Existing numbers stay, because labels, certificates and history carry them.
5. **Packing material QC (FB-0067 with FB-0068):** last and on its own. It would stop packaging being used until QC approves it, so it needs a decision on scope, and existing packaging stock would have to be treated as approved.

## 4. Open questions

| # | Ticket | Question | Suggested answer |
|---|---|---|---|
| 1 | FB-0068 / 0067 | Must packing material pass QC before use, or is a sample quantity only recorded? | Full QC only for chosen items (for example bottles and printed labels) |
| 2 | FB-0070 | Is this a new format? Where should it show? | Yes, for new batches, on screens and printed documents |
| 3 | FB-0063 | Who may see prices, and are they with or without GST? | System Admin and Inventory Manager; without GST |
| 4 | FB-0069 | What is missing: wastage during packing, or a report? | Ask Namrata |
| 5 | FB-0066 a | A from/to filter on Issue date, or a second date on each issue? | From/to filter |
| 6 | FB-0048 | Single label as a choice beside the sheet of six? | Yes, a choice |
| 7 | FB-0060 | Stability check: reminder only, or a recorded result with sign-off? | Reminder first |
