"use client";

import { useActionState, useState } from "react";
import {
  adjustStockAction,
  createReturnAction,
  processReturnAction,
  receiveStockAction,
  saveStockSettingsAction,
} from "@/lib/inventory-actions";
import type { FormState } from "@/lib/auth-actions";
import type { PickerModel } from "@/lib/data/inventory";
import { FormMessage } from "@/components/ui/FormMessage";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { button, input, label } from "@/components/ui/styles";
import { VariantPicker } from "./VariantPicker";

/** Stock arrived from the workshop / supplier. */
export function ReceiveForm({ models, defaultVariantId }: Readonly<{ models: PickerModel[]; defaultVariantId?: string | null }>) {
  const [state, action] = useActionState<FormState, FormData>(receiveStockAction, null);
  return (
    <form action={action} className="space-y-6">
      <VariantPicker models={models} defaultVariantId={defaultVariantId} />
      <div className="grid gap-5 sm:grid-cols-[10rem_1fr]">
        <div>
          <label htmlFor="quantity" className={label}>
            Pieces received
          </label>
          <input id="quantity" name="quantity" type="number" inputMode="numeric" min={1} max={100000} step={1} required className={input} />
        </div>
        <div>
          <label htmlFor="deliveryNote" className={label}>
            Delivery note / supplier ref.
          </label>
          <input id="deliveryNote" name="deliveryNote" required minLength={2} maxLength={200} placeholder="e.g. DN-0142, Kanpur workshop" className={input} />
        </div>
      </div>
      <div>
        <label htmlFor="reason" className={label}>
          Note (optional)
        </label>
        <input id="reason" name="reason" maxLength={500} className={input} />
      </div>
      <FormMessage error={state?.error} success={state?.success} />
      <SubmitButton className={`${button.primary} w-full sm:w-auto`} pendingText="Saving…">
        Add to stock
      </SubmitButton>
    </form>
  );
}

type Mode = "adjust" | "count" | "damaged";
const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: "count", label: "Weekly count", hint: "Enter what is on the shelf. The difference is recorded as an adjustment." },
  { value: "adjust", label: "Add / remove", hint: "Correct the stock by a number of pieces. A reason is required." },
  { value: "damaged", label: "Damaged in storage", hint: "Write off pieces that can no longer be sold." },
];

/** Adjustments: weekly count, +/- with a reason, or a damaged write-off. */
export function AdjustForm({
  models,
  defaultVariantId,
  staffLimit,
  isAdmin,
}: Readonly<{ models: PickerModel[]; defaultVariantId?: string | null; staffLimit: number; isAdmin: boolean }>) {
  const [state, action] = useActionState<FormState, FormData>(adjustStockAction, null);
  const [mode, setMode] = useState<Mode>("count");
  const current = MODES.find((m) => m.value === mode)!;

  return (
    <form action={action} className="space-y-6">
      <fieldset>
        <legend className={label}>What are you doing?</legend>
        <div className="mt-1 grid gap-2 sm:grid-cols-3">
          {MODES.map((m) => (
            <label
              key={m.value}
              className={`flex min-h-12 cursor-pointer items-center gap-3 border px-4 text-sm ${
                mode === m.value ? "border-forest bg-forest/5 text-espresso" : "border-line text-muted hover:border-espresso/40"
              }`}
            >
              <input
                type="radio"
                name="mode"
                value={m.value}
                checked={mode === m.value}
                onChange={() => setMode(m.value)}
                className="h-4 w-4 accent-forest"
              />
              {m.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted">{current.hint}</p>
      </fieldset>

      <VariantPicker models={models} defaultVariantId={defaultVariantId} />

      {mode === "count" && (
        <div className="max-w-xs">
          <label htmlFor="counted" className={label}>
            Pieces counted
          </label>
          <input id="counted" name="counted" type="number" inputMode="numeric" min={0} max={100000} step={1} required className={input} />
        </div>
      )}
      {mode === "adjust" && (
        <div className="grid gap-5 sm:grid-cols-[auto_10rem]">
          <fieldset>
            <legend className={label}>Direction</legend>
            <div className="flex gap-2">
              {[
                { v: "add", t: "Add (+)" },
                { v: "remove", t: "Remove (−)" },
              ].map((d, i) => (
                <label key={d.v} className="flex min-h-12 cursor-pointer items-center gap-2 border border-line px-4 text-sm text-espresso">
                  <input type="radio" name="direction" value={d.v} defaultChecked={i === 1} className="h-4 w-4 accent-forest" />
                  {d.t}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="quantity" className={label}>
              Pieces
            </label>
            <input id="quantity" name="quantity" type="number" inputMode="numeric" min={1} max={100000} step={1} required className={input} />
          </div>
        </div>
      )}
      {mode === "damaged" && (
        <div className="max-w-xs">
          <label htmlFor="quantity" className={label}>
            Pieces damaged
          </label>
          <input id="quantity" name="quantity" type="number" inputMode="numeric" min={1} max={100000} step={1} required className={input} />
        </div>
      )}

      <div>
        <label htmlFor="reason" className={label}>
          {mode === "count" ? "Note (optional)" : "Reason (required)"}
        </label>
        <input
          id="reason"
          name="reason"
          required={mode !== "count"}
          minLength={mode === "count" ? undefined : 3}
          maxLength={mode === "count" ? 400 : 500}
          placeholder={mode === "count" ? "Weekly stock count" : mode === "damaged" ? "e.g. water damage in the store room" : "e.g. found 2 extra in the back room"}
          className={input}
        />
      </div>

      {!isAdmin && (
        <p className="text-sm text-muted">
          You can change up to {staffLimit} pieces at a time. Larger changes need an admin.
        </p>
      )}
      <FormMessage error={state?.error} success={state?.success} />
      <SubmitButton className={`${button.primary} w-full sm:w-auto`} pendingText="Saving…">
        {mode === "count" ? "Record count" : mode === "damaged" ? "Write off" : "Save adjustment"}
      </SubmitButton>
    </form>
  );
}

/** Restock / Damaged buttons for one pending return. */
export function ReturnDecision({ returnId }: Readonly<{ returnId: string }>) {
  const [state, action] = useActionState<FormState, FormData>(processReturnAction, null);
  if (state?.success) return <FormMessage success={state.success} />;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="returnId" value={returnId} />
      <label className="sr-only" htmlFor={`note-${returnId}`}>
        Inspection note
      </label>
      <input id={`note-${returnId}`} name="note" maxLength={500} placeholder="Inspection note (optional)" className={input} />
      <div className="grid grid-cols-2 gap-2">
        <button type="submit" name="decision" value="restock" className={`${button.primary} ${button.small}`}>
          Restock
        </button>
        <button type="submit" name="decision" value="damaged" className={`${button.danger} ${button.small}`}>
          Damaged
        </button>
      </div>
      <FormMessage error={state?.error} />
    </form>
  );
}

/** On an order page: record a parcel that came back. */
export function CreateReturnForm({
  orderId,
  items,
}: Readonly<{ orderId: string; items: { id: string; label: string; returnable: number }[] }>) {
  const [state, action] = useActionState<FormState, FormData>(createReturnAction, null);
  const open = items.filter((i) => i.returnable > 0);
  if (open.length === 0) return <p className="text-sm text-muted">Every piece on this order has been returned.</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      <label htmlFor="orderItemId" className={label}>
        Bag returned
      </label>
      <select id="orderItemId" name="orderItemId" required className={input} defaultValue={open.length === 1 ? open[0].id : ""}>
        {open.length > 1 && <option value="">Choose…</option>}
        {open.map((i) => (
          <option key={i.id} value={i.id}>
            {i.label} (up to {i.returnable})
          </option>
        ))}
      </select>
      <label htmlFor="returnQty" className={label}>
        Pieces
      </label>
      <input id="returnQty" name="quantity" type="number" inputMode="numeric" min={1} max={100} defaultValue={1} required className={input} />
      <label htmlFor="returnNote" className={label}>
        Note
      </label>
      <input id="returnNote" name="note" maxLength={500} placeholder="e.g. courier return (RTO), changed mind" className={input} />
      <FormMessage error={state?.error} success={state?.success} />
      <SubmitButton className={`${button.secondary} w-full`} pendingText="Saving…">
        Record return
      </SubmitButton>
    </form>
  );
}

/** Admin: low-stock threshold and staff adjustment limit. */
export function StockSettingsForm({ threshold, staffLimit }: Readonly<{ threshold: number; staffLimit: number }>) {
  const [state, action] = useActionState<FormState, FormData>(saveStockSettingsAction, null);
  return (
    <form action={action} className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
      <div>
        <label htmlFor="lowStockThreshold" className={label}>
          Low-stock alert at
        </label>
        <input id="lowStockThreshold" name="lowStockThreshold" type="number" min={0} max={10000} defaultValue={threshold} required className={input} />
      </div>
      <div>
        <label htmlFor="staffAdjustLimit" className={label}>
          Staff may adjust up to
        </label>
        <input id="staffAdjustLimit" name="staffAdjustLimit" type="number" min={0} max={100000} defaultValue={staffLimit} required className={input} />
      </div>
      <SubmitButton className={button.secondary} pendingText="Saving…">
        Save
      </SubmitButton>
      <div className="sm:col-span-3">
        <FormMessage error={state?.error} success={state?.success} />
      </div>
    </form>
  );
}
