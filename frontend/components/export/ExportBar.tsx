"use client";

import { Download, FileSpreadsheet, FileJson, AlertTriangle } from "lucide-react";
import { exportInvoiceAsCsv, exportInvoiceAsJson } from "@/lib/export";
import { computeReviewInsights } from "@/lib/validation";
import { InvoiceExtraction } from "@/types/invoice";

interface ExportBarProps {
  invoice: InvoiceExtraction;
}

export function ExportBar({ invoice }: ExportBarProps) {
  const insights = computeReviewInsights(invoice);

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex items-start gap-2 text-xs sm:items-center">
        {insights.needsReviewCount > 0 ? (
          <div className="flex items-start gap-2 text-amber-800 sm:items-center">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0" />
            <span>
              Quedan <strong>{insights.needsReviewCount}</strong> campos en estado{" "}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
                NEEDS_REVIEW
              </code>
              . Puedes revisarlos antes de exportar o exportar con marca parcial.
            </span>
          </div>
        ) : (
          <div className="flex items-start gap-2 text-emerald-800 sm:items-center">
            <Download className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 sm:mt-0" />
            <span>
              Todos los campos han sido validados o revisados por una persona. Listo para exportar (sin aprobación automática de pago).
            </span>
          </div>
        )}
      </div>

      <div className="flex w-full items-center gap-2 sm:w-auto">
        <button
          type="button"
          onClick={() => exportInvoiceAsJson(invoice)}
          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 sm:flex-initial"
        >
          <FileJson className="h-4 w-4 text-indigo-600" />
          Exportar JSON
        </button>
        <button
          type="button"
          onClick={() => exportInvoiceAsCsv(invoice)}
          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 sm:flex-initial"
        >
          <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
          Exportar CSV
        </button>
      </div>
    </div>
  );
}
