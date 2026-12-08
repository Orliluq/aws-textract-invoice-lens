"use client";

import { AlertTriangle, Check, RotateCcw, ShieldAlert } from "lucide-react";
import { computeReviewInsights } from "@/lib/validation";
import { InvoiceExtraction } from "@/types/invoice";
import { ConfidenceBadge } from "./ConfidenceBadge";
import { LineItemsTable } from "./LineItemsTable";
import { StatusPill } from "./StatusPill";

interface InvoiceReviewPanelProps {
  invoice: InvoiceExtraction;
  onChangeSummaryField: (fieldId: string, nextValue: string) => void;
  onConfirmSummaryField: (fieldId: string) => void;
  onRevertSummaryField: (fieldId: string) => void;
  onChangeCurrency: (nextCurrency: string) => void;
  onChangeLineItemCell: (
    itemId: string,
    cellKey: "description" | "quantity" | "price",
    nextValue: string
  ) => void;
  onConfirmLineItemRow: (itemId: string) => void;
  onRevertLineItemRow: (itemId: string) => void;
  onAddLineItem: () => void;
  onRemoveLineItem: (itemId: string) => void;
  onConfirmAllPending: () => void;
}

export function InvoiceReviewPanel({
  invoice,
  onChangeSummaryField,
  onConfirmSummaryField,
  onRevertSummaryField,
  onChangeCurrency,
  onChangeLineItemCell,
  onConfirmLineItemRow,
  onRevertLineItemRow,
  onAddLineItem,
  onRemoveLineItem,
  onConfirmAllPending,
}: InvoiceReviewPanelProps) {
  const insights = computeReviewInsights(invoice);

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Mandatory Human-in-the-Loop Non-Negotiable Policy Banner */}
      <div className="flex items-start gap-2.5 border-b border-indigo-100 bg-indigo-50/80 px-4 py-3 text-xs text-indigo-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
        <div>
          <span className="font-semibold">Regla Human-in-the-Loop:</span> La IA extrae y
          prioriza; la persona revisa, corrige y decide. Esta aplicación{" "}
          <span className="font-semibold underline decoration-indigo-400">
            nunca aprueba pagos automáticamente
          </span>
          .
        </div>
      </div>

      {/* Review KPI strip */}
      <div className="grid grid-cols-2 gap-2.5 border-b border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
          <p className="text-[11px] font-medium text-slate-500">Revisados</p>
          <p className="font-mono text-sm font-bold text-slate-900">
            {insights.reviewedCount} / {insights.totalFields}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2.5 shadow-sm">
          <p className="text-[11px] font-medium text-amber-800">Por revisar</p>
          <p className="font-mono text-sm font-bold text-amber-900">
            {insights.needsReviewCount}
          </p>
        </div>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 px-3 py-2.5 shadow-sm">
          <p className="text-[11px] font-medium text-indigo-800">Editados</p>
          <p className="font-mono text-sm font-bold text-indigo-900">
            {insights.editedCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
          <p className="text-[11px] font-medium text-slate-500">
            Confianza &lt; {invoice.confidenceThreshold}%
          </p>
          <p className="font-mono text-sm font-bold text-slate-900">
            {insights.lowConfidenceCount}
          </p>
        </div>
      </div>

      <div className="flex-1 space-y-6 p-4 sm:p-5">
        {/* Operational or math warnings */}
        {(invoice.warnings.length > 0 || insights.mathWarnings.length > 0) && (
          <div className="space-y-2">
            {invoice.warnings.map((warning, i) => (
              <div
                key={`warn-${i}`}
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{warning}</span>
              </div>
            ))}
            {insights.mathWarnings.map((warning, i) => (
              <div
                key={`math-${i}`}
                className="flex items-start gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2.5 text-xs text-orange-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                <span>{warning}</span>
              </div>
            ))}
          </div>
        )}

        {/* SummaryFields section */}
        <div className="space-y-3.5">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Datos generales (SummaryFields)
              </h3>
              <p className="text-xs text-slate-500">
                La confianza guía la prioridad de revisión, pero no garantiza veracidad.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-600" htmlFor="currency-input">
                  Moneda:
                </label>
                <input
                  id="currency-input"
                  type="text"
                  maxLength={6}
                  placeholder="USD"
                  value={invoice.currency}
                  onChange={(e) => onChangeCurrency(e.target.value.toUpperCase())}
                  className="min-h-[38px] w-20 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-center font-mono text-xs font-semibold text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <button
                type="button"
                onClick={onConfirmAllPending}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 shadow-sm transition hover:bg-emerald-100 sm:flex-initial"
              >
                <Check className="h-3.5 w-3.5" />
                Confirmar visibles
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {invoice.summaryFields.map((field) => {
              const isLow =
                field.confidence !== null &&
                field.confidence < invoice.confidenceThreshold;
              const isEdited = field.status === "EDITED";

              return (
                <div
                  key={field.id}
                  className={`form-card-base ${
                    field.status === "NEEDS_REVIEW"
                      ? "border-amber-300 bg-amber-50/40"
                      : isEdited
                        ? "border-indigo-200 bg-indigo-50/30"
                        : "border-slate-200 bg-slate-50/40"
                  }`}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                    <label
                      htmlFor={`field-${field.id}`}
                      className="text-xs font-semibold text-slate-800"
                    >
                      {field.label}
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ConfidenceBadge
                        confidence={field.confidence}
                        threshold={invoice.confidenceThreshold}
                      />
                      <StatusPill status={field.status} />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      id={`field-${field.id}`}
                      type="text"
                      value={field.value}
                      placeholder={isLow ? "Verificar manualmente" : "Sin valor detectado"}
                      onChange={(e) => onChangeSummaryField(field.id, e.target.value)}
                      className={`form-input-base ${
                        ["subtotal", "tax", "total", "invoiceDate", "dueDate"].includes(
                          field.key
                        )
                          ? "font-mono"
                          : ""
                      } ${
                        field.status === "NEEDS_REVIEW"
                          ? "border-amber-300"
                          : "border-slate-300"
                      }`}
                    />

                    <button
                      type="button"
                      onClick={() => onConfirmSummaryField(field.id)}
                      className="inline-flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm transition hover:bg-emerald-100"
                      title="Marcar como CONFIRMED"
                      aria-label={`Confirmar ${field.label}`}
                    >
                      <Check className="h-4 w-4" />
                    </button>

                    {isEdited && (
                      <button
                        type="button"
                        onClick={() => onRevertSummaryField(field.id)}
                        className="inline-flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-100"
                        title={`Revertir a "${field.originalValue}"`}
                        aria-label={`Revertir ${field.label}`}
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {isEdited && (
                    <p className="mt-1.5 truncate font-mono text-[11px] text-slate-500">
                      Original Textract: {field.originalValue || "(vacío)"}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* LineItemGroups section */}
        <LineItemsTable
          items={invoice.lineItems}
          threshold={invoice.confidenceThreshold}
          onChangeCell={onChangeLineItemCell}
          onConfirmRow={onConfirmLineItemRow}
          onRevertRow={onRevertLineItemRow}
          onAddRow={onAddLineItem}
          onRemoveRow={onRemoveLineItem}
        />
      </div>
    </section>
  );
}
