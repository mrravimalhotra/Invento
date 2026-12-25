"use client";

import { useFlashActionState } from "@/lib/use-flash-action";
import { useState } from "react";
import { createPackagingIssue, type ActionState } from "@/lib/actions/packaging";
import { Field, Select } from "@/components/ui/form";
import { LinkButton } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { DEPARTMENTS } from "@/lib/constants/units";
import { cn, todayIst } from "@/lib/utils";
import { packingDateErrors, type PackingDates } from "@/lib/packaging-list";
import type { PackagingItemOption } from "./packaging-materials-editor";
import { PackagingLinesEditor, type PackagingBatchOption } from "./packaging-lines-editor";
import { ProductionLinesEditor } from "./packaging-production-lines-editor";
import { DateInput } from "@/components/ui/date-input";

// Task F (claude/packaged-fp-redesign.md) — department Store/R&D transform
// bulk Finished Product into a Packaged Finished Product and immediately
// issue it out, computed from pack size (qty × unit) × unit count, with
// packaging materials (bottles, caps, …) pulled alongside.
function isStoreOrRnd(d: string) {
  return d === "store" || d === "rnd";
}

// A date box with its message under it, in place of the hint.
function DateField({
  id,
  label,
  hint,
  more,
  value,
  error,
  today,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  more?: string;
  value: string;
  error?: string;
  today: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <Field label={label} htmlFor={id} required hint={error ? undefined : hint} more={more}>
        <DateInput id={id} name={id} value={value} max={today} required invalid={!!error} onChange={(e) => onChange(e.target.value)} />
      </Field>
      <p className={error ? "mt-1.5 text-xs text-red" : "sr-only"} aria-live="polite">
        {error}
      </p>
    </div>
  );
}

export function PackagingForm({
  fpBatches,
  packagingItems,
}: {
  fpBatches: PackagingBatchOption[];
  packagingItems: PackagingItemOption[];
}) {
  const [state, formAction, pending] = useFlashActionState<ActionState, FormData>(createPackagingIssue, undefined);
  const [department, setDepartment] = useState("");
  const today = todayIst();
  const [dates, setDates] = useState<PackingDates>({ start: "", end: "", issue: today });
  const storeOrRnd = isStoreOrRnd(department);
  const production = department === "production";
  const multiLine = storeOrRnd || production;
  // Production has no packing, so only its issue date is checked.
  const wrong = packingDateErrors(storeOrRnd ? dates : { start: "", end: "", issue: dates.issue }, today);
  const datesWrong = Object.keys(wrong).length > 0;

  return (
    <form action={formAction} className={`flex flex-col gap-4 ${multiLine ? "max-w-6xl" : "max-w-xl"}`}>
      {/* A message tied to one line of the Store/R&D table is shown under that line (and as the short pop-up) —
          never repeated here at the top. */}
      {state?.error && !state.lineErrors && <p className="text-sm text-red">{state.error}</p>}

      <div className={cn("grid items-start gap-4", storeOrRnd ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2")}>
        <Field label={multiLine ? "Department (all lines)" : "Department"} htmlFor="department" required>
          <Select
            id="department"
            name="department"
            required
            defaultValue=""
            onChange={(e) => setDepartment(e.target.value)}
          >
            <option value="" disabled>
              Select…
            </option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d === "rnd" ? "R&D" : d.charAt(0).toUpperCase() + d.slice(1)}
              </option>
            ))}
          </Select>
        </Field>
        {/* FB-0066 (picture approved 25 Dec 2026): packing can take several days; the issue may be later. */}
        {storeOrRnd && (
          <>
            <DateField id="packing_start" label="Packing start" hint="The day packing began." value={dates.start} error={wrong.start} today={today} onChange={(start) => setDates((d) => ({ ...d, start }))} />
            <DateField id="packing_end" label="Packing end" hint="Same day is fine." value={dates.end} error={wrong.end} today={today} onChange={(end) => setDates((d) => ({ ...d, end }))} />
          </>
        )}
        <DateField
          id="issue_date"
          label="Issue date"
          hint="Today by default; not a future day."
          more="The day this issue was made. An earlier day is fine, but not before the batch was approved by QC."
          value={dates.issue}
          error={wrong.issue}
          today={today}
          onChange={(issue) => setDates((d) => ({ ...d, issue }))}
        />
        {/* Transaction type removed (Ravi, 29 Sept 2026): every packaging
            issue is a Pack — Repack/Unpack took stock out instead of putting
            it back (accuracy audit ACC-05). */}
      </div>

      {fpBatches.length === 0 && (
        <p className="text-xs text-muted">No Approved finished product batches available yet.</p>
      )}

      {storeOrRnd && (
        <>
          {/* FB-0052 (2 Oct 2026): several lines in one save — each with its own
              batch, pack size, unit count and materials. */}
          <PackagingLinesEditor
            fpBatches={fpBatches}
            packagingItems={packagingItems}
            lineErrors={state?.lineErrors}
            footerAction={(n, blocked) => (
              <div className="flex gap-2">
                <LinkButton href="/packaging" variant="secondary">
                  Cancel
                </LinkButton>
                <ConfirmSubmit
                  startLabel={n === 1 ? "Save 1 issue" : `Save ${n} issues`}
                  question={`Save ${n === 1 ? "this issue" : `these ${n} issues`}? The stock moves at once, and a saved issue can't be edited or undone.`}
                  yesLabel="Yes, save"
                  pending={pending}
                  disabled={blocked || datesWrong || fpBatches.length === 0}
                />
              </div>
            )}
          />

          <p className="text-xs text-muted">
            Each line will pull its computed Finished Product quantity and its packaging materials, create the paired
            Packaged Finished Product, and immediately record it as issued to {department === "rnd" ? "R&D" : "Store"}.
            Every line gets its own packaging issue code. All lines are saved together — if one cannot be saved, none
            are.
          </p>
        </>
      )}

      {production && (
        <>
          {/* FB-0052 (Production, 2 Oct 2026): several lines in one save — each its own Finished Product batch
              (a batch on ONE line only), quantity to convert and QC / Stability / R&D samples. */}
          <ProductionLinesEditor
            fpBatches={fpBatches}
            lineErrors={state?.lineErrors}
            footerAction={(n, blocked) => (
              <div className="flex gap-2">
                <LinkButton href="/packaging" variant="secondary">
                  Cancel
                </LinkButton>
                <ConfirmSubmit
                  startLabel={n === 1 ? "Save 1 issue" : `Save ${n} issues`}
                  question={`Save ${n === 1 ? "this issue" : `these ${n} issues`}? The stock moves at once, and a saved issue can't be edited or undone.`}
                  yesLabel="Yes, save"
                  pending={pending}
                  disabled={blocked || datesWrong || fpBatches.length === 0}
                />
              </div>
            )}
          />

          <p className="text-xs text-muted">
            Each line deducts its quantity from the Finished Product batch and adds it as new Raw Material stock (a Raw
            Material item paired to this Finished Product, created automatically on first use) with its own QC —
            available as an ingredient for another Finished Product&apos;s recipe, once QC-Approved. Every line gets its
            own packaging issue code. All lines are saved together — if one cannot be saved, none are. No packaging
            materials are used for a Production issue.
          </p>
        </>
      )}

      {department === "" && <p className="text-xs text-muted">Select a department to continue.</p>}
    </form>
  );
}
