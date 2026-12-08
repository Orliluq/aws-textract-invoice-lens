"use client";

import { Check, Plus, RotateCcw, Trash2 } from "lucide-react";
import { LineItem } from "@/types/invoice";
import { ConfidenceBadge } from "./ConfidenceBadge";
import { StatusPill } from "./StatusPill";

interface LineItemsTableProps {
  items: LineItem[];
  threshold: number;
  onChangeCell: (
    itemId: string,
    cellKey: "description" | "quantity" | "price",
    nextValue: string
  ) => void;
  onConfirmRow: (itemId: string) => void;
  onRevertRow: (itemId: string) => void;
  onAddRow: () => void;
  onRemoveRow: (itemId: string) => void;
}

export function LineItemsTable({
  items,
  threshold,
  onChangeCell,
  onConfirmRow,
  onRevertRow,
  onAddRow,
  onRemoveRow,
}: LineItemsTableProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Artículos detectados ({items.length})
          </h3>
          <p className="text-xs text-slate-500">
            LineItemGroups · Descripción, cantidad y precio por línea
          </p>
        </div>
        <button
          type="button"
          onClick={onAddRow}
          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 sm:w-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar línea
        </button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
          Textract no detectó líneas de artículos en este documento. Puedes agregar líneas manualmente si la factura las incluye.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => {
            const hasLow =
              (item.description.confidence !== null && item.description.confidence < threshold) ||
              (item.quantity.confidence !== null && item.quantity.confidence < threshold) ||
              (item.price.confidence !== null && item.price.confidence < threshold);
            const hasEdited =
              item.description.status === "EDITED" ||
              item.quantity.status === "EDITED" ||
              item.price.status === "EDITED";
            const rowNeedsReview =
              item.description.status === "NEEDS_REVIEW" ||
              item.quantity.status === "NEEDS_REVIEW" ||
              item.price.status === "NEEDS_REVIEW";

            const rowStatus = hasEdited
              ? "EDITED"
              : rowNeedsReview
                ? "NEEDS_REVIEW"
                : item.description.status;

            return (
              <div
                key={item.id}
                className={`form-card-base ${
                  hasLow && rowNeedsReview
                    ? "border-amber-300 bg-amber-50/40"
                    : hasEdited
                      ? "border-indigo-200 bg-indigo-50/25"
                      : "border-slate-200 bg-slate-50/40"
                }`}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      #{idx + 1}
                    </span>
                    <StatusPill status={rowStatus} />
                    <ConfidenceBadge confidence={item.minConfidence} threshold={threshold} />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onConfirmRow(item.id)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 shadow-sm transition hover:bg-emerald-100"
                      title="Confirmar línea completa"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Confirmar
                    </button>
                    {hasEdited && (
                      <button
                        type="button"
                        onClick={() => onRevertRow(item.id)}
                        className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-100"
                        title="Revertir al valor extraído por Textract"
                        aria-label={`Revertir línea ${idx + 1}`}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveRow(item.id)}
                      className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 shadow-sm transition hover:border-rose-200 hover:text-rose-600"
                      title="Eliminar línea"
                      aria-label={`Eliminar línea ${idx + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-12">
                  <div className="sm:col-span-2 xl:col-span-6">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                      <label className="text-xs font-semibold text-slate-800">
                        Descripción
                      </label>
                      <ConfidenceBadge
                        confidence={item.description.confidence}
                        threshold={threshold}
                      />
                    </div>
                    <input
                      type="text"
                      value={item.description.value}
                      onChange={(e) =>
                        onChangeCell(item.id, "description", e.target.value)
                      }
                      className="form-input-base"
                    />
                  </div>

                  <div className="xl:col-span-3">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                      <label className="text-xs font-semibold text-slate-800">
                        Cantidad
                      </label>
                      <ConfidenceBadge
                        confidence={item.quantity.confidence}
                        threshold={threshold}
                      />
                    </div>
                    <input
                      type="text"
                      value={item.quantity.value}
                      onChange={(e) => onChangeCell(item.id, "quantity", e.target.value)}
                      className="form-input-base font-mono"
                    />
                  </div>

                  <div className="xl:col-span-3">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                      <label className="text-xs font-semibold text-slate-800">
                        Precio
                      </label>
                      <ConfidenceBadge
                        confidence={item.price.confidence}
                        threshold={threshold}
                      />
                    </div>
                    <input
                      type="text"
                      value={item.price.value}
                      onChange={(e) => onChangeCell(item.id, "price", e.target.value)}
                      className="form-input-base font-mono"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
