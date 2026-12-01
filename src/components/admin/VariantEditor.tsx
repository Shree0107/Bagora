"use client";

import { useActionState } from "react";
import { deleteVariantAction, saveVariantAction } from "@/lib/admin-actions";
import type { FormState } from "@/lib/auth-actions";
import { ConfirmButton } from "./ConfirmButton";
import { FAMILIES } from "./ProductForm";
import { button, inputBase } from "@/components/ui/styles";
import Link from "next/link";
import type { ProductVariant } from "@/types/database";

type EditableVariant = Pick<
  ProductVariant,
  "id" | "colour_name" | "colour_hex" | "colour_family" | "sku" | "sort_order" | "is_active" | "price_inr_paise" | "stock_on_hand" | "available"
>;

/**
 * One row per colour (edit in place) plus an "add colour" row. Stock is not
 * edited here: it only changes through Inventory (receive, adjust, sales,
 * returns) so every piece is accounted for.
 */
export function VariantEditor({ productId, variants }: Readonly<{ productId: string; variants: EditableVariant[] }>) {
  return (
    <div className="space-y-3">
      {variants.map((v) => (
        <VariantRow key={v.id} productId={productId} variant={v} />
      ))}
      <VariantRow productId={productId} />
    </div>
  );
}

function VariantRow({ productId, variant }: Readonly<{ productId: string; variant?: EditableVariant }>) {
  const [state, action] = useActionState<FormState, FormData>(saveVariantAction, null);
  const cell = `${inputBase} w-full min-h-11! py-2!`;
  return (
    <div className={`border p-4 ${variant ? "border-line" : "border-dashed border-line"}`}>
      <form action={action} className="grid items-end gap-3 sm:grid-cols-[auto_1.4fr_1fr_0.7fr_1fr_0.5fr_auto_auto]">
        {variant && <input type="hidden" name="id" value={variant.id} />}
        <input type="hidden" name="productId" value={productId} />
        <label className="text-xs text-muted">
          Swatch
          <input name="colourHex" type="color" defaultValue={variant?.colour_hex ?? "#3b2a20"} className="mt-1 block h-11 w-14 border border-line bg-white" />
        </label>
        <label className="text-xs text-muted">
          Colour name
          <input name="colourName" required defaultValue={variant?.colour_name} placeholder={variant ? "" : "New colour, e.g. Cognac"} className={cell} />
        </label>
        <label className="text-xs text-muted">
          Filter colour
          <select name="colourFamily" defaultValue={variant?.colour_family ?? "brown"} className={cell}>
            {FAMILIES.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted">
          Colour price ₹
          <input
            name="priceInr"
            type="number"
            min={1}
            step="1"
            inputMode="numeric"
            defaultValue={variant?.price_inr_paise ? variant.price_inr_paise / 100 : ""}
            placeholder="Model price"
            className={cell}
          />
        </label>
        <label className="text-xs text-muted">
          SKU
          <input name="sku" defaultValue={variant?.sku ?? ""} placeholder={variant ? "" : "Automatic"} className={`${cell} uppercase`} />
        </label>
        <label className="text-xs text-muted">
          Order
          <input name="sortOrder" type="number" min={0} defaultValue={variant?.sort_order ?? 0} className={cell} />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm text-espresso">
          <input type="checkbox" name="isActive" defaultChecked={variant?.is_active ?? true} className="h-4 w-4 accent-forest" />
          Active
        </label>
        <button type="submit" className={`${button.secondary} ${button.small}`}>{variant ? "Save" : "Add colour"}</button>
      </form>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <p className={`text-sm ${state?.error ? "text-danger" : "text-success"}`} role="status">{state?.error ?? state?.success ?? ""}</p>
        {variant ? (
          <p className="tabular text-sm text-muted">
            {variant.stock_on_hand} on hand · {variant.available} available ·{" "}
            <Link href={`/admin/inventory/receive?variant=${variant.id}`} className="text-forest underline decoration-gilt underline-offset-4">
              Receive
            </Link>{" "}
            ·{" "}
            <Link href={`/admin/inventory/adjust?variant=${variant.id}`} className="text-forest underline decoration-gilt underline-offset-4">
              Adjust
            </Link>
          </p>
        ) : (
          <p className="text-sm text-muted">New colours start at 0 pieces; add stock with Receive.</p>
        )}
        {variant && (
          <form action={deleteVariantAction}>
            <input type="hidden" name="id" value={variant.id} />
            <input type="hidden" name="productId" value={productId} />
            <ConfirmButton message={`Delete the colour "${variant.colour_name}"?`} className="text-xs text-muted hover:text-danger">
              Delete colour
            </ConfirmButton>
          </form>
        )}
      </div>
    </div>
  );
}
