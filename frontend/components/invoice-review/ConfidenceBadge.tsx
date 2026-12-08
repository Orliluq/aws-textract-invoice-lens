"use client";

import { AlertTriangle, CheckCircle2, HelpCircle } from "lucide-react";

interface ConfidenceBadgeProps {
  confidence: number | null;
  threshold: number;
}

export function ConfidenceBadge({ confidence, threshold }: ConfidenceBadgeProps) {
  if (confidence === null) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600"
        title="Campo no detectado por Textract; requiere ingreso o verificación manual."
      >
        <HelpCircle className="h-3 w-3" />
        N/D
      </span>
    );
  }

  const isLow = confidence < threshold;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
        isLow
          ? "border-amber-300 bg-amber-50 text-amber-900"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
      title={
        isLow
          ? `Confianza por debajo del umbral (${threshold}%). Priorizar revisión humana.`
          : `Confianza de detección Textract (${confidence.toFixed(1)}%). La confianza no garantiza exactitud; valida visualmente.`
      }
    >
      {isLow ? (
        <AlertTriangle className="h-3 w-3 text-amber-600" />
      ) : (
        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
      )}
      {confidence.toFixed(1)}%
    </span>
  );
}
