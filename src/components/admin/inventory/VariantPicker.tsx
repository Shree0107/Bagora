"use client";

import { useId, useState } from "react";
import { input, label } from "@/components/ui/styles";
import type { PickerModel } from "@/lib/data/inventory";

/**
 * Model → colour picker. Submits the colour as `variantId`. Shows the
 * current on-hand count for the chosen colour so nobody adjusts blind.
 */
export function VariantPicker({
  models,
  defaultVariantId,
}: Readonly<{ models: PickerModel[]; defaultVariantId?: string | null }>) {
  const id = useId();
  const initialModel = models.find((m) => m.colours.some((c) => c.id === defaultVariantId)) ?? null;
  const [modelId, setModelId] = useState(initialModel?.id ?? "");
  const [variantId, setVariantId] = useState(initialModel ? (defaultVariantId ?? "") : "");
  const model = models.find((m) => m.id === modelId);
  const colour = model?.colours.find((c) => c.id === variantId);

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div>
        <label htmlFor={`${id}-model`} className={label}>
          Model
        </label>
        <select
          id={`${id}-model`}
          value={modelId}
          onChange={(e) => {
            const next = models.find((m) => m.id === e.target.value);
            setModelId(e.target.value);
            setVariantId(next?.colours.length === 1 ? next.colours[0].id : "");
          }}
          required
          className={input}
        >
          <option value="">Choose a bag…</option>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-colour`} className={label}>
          Colour
        </label>
        <select
          id={`${id}-colour`}
          name="variantId"
          value={variantId}
          onChange={(e) => setVariantId(e.target.value)}
          required
          disabled={!model}
          className={input}
        >
          <option value="">{model ? "Choose a colour…" : "Choose a bag first"}</option>
          {model?.colours.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.sku}
            </option>
          ))}
        </select>
      </div>
      {colour && (
        <p className="tabular text-sm text-muted sm:col-span-2" aria-live="polite">
          {colour.sku}: <span className="text-espresso">{colour.onHand}</span> on hand ·{" "}
          <span className="text-espresso">{colour.available}</span> available
          {colour.onHand !== colour.available && ` (${colour.onHand - colour.available} held in checkouts)`}
        </p>
      )}
    </div>
  );
}
