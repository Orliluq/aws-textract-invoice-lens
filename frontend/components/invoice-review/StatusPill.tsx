"use client";

import { FieldStatus } from "@/types/invoice";

const STATUS_STYLES: Record<FieldStatus, { label: string; classes: string }> = {
  EXTRACTED: {
    label: "EXTRACTED",
    classes: "border-sky-200 bg-sky-50 text-sky-800",
  },
  NEEDS_REVIEW: {
    label: "NEEDS_REVIEW",
    classes: "border-amber-300 bg-amber-100 text-amber-900",
  },
  CONFIRMED: {
    label: "CONFIRMED",
    classes: "border-emerald-300 bg-emerald-100 text-emerald-900",
  },
  EDITED: {
    label: "EDITED",
    classes: "border-indigo-300 bg-indigo-100 text-indigo-900",
  },
};

export function StatusPill({ status }: { status: FieldStatus }) {
  const cfg = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-tight ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}
