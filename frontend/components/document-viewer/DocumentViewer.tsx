"use client";

import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  RefreshCw,
  Trash2,
  FileText,
} from "lucide-react";
import { useState } from "react";

interface DocumentViewerProps {
  filename: string;
  contentType: string;
  previewUrl?: string;
  documentId: string;
  onDeleteDocument: () => void;
  isDeleting: boolean;
}

export function DocumentViewer({
  filename,
  contentType,
  previewUrl,
  documentId,
  onDeleteDocument,
  isDeleting,
}: DocumentViewerProps) {
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);

  const isPdf = contentType === "application/pdf" || filename.toLowerCase().endsWith(".pdf");

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-2.5 border-b border-slate-200 bg-slate-50/80 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-slate-600" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900" title={filename}>
              {filename}
            </p>
            <p className="truncate font-mono text-[11px] text-slate-500">
              ID: {documentId} · Página 1 de 1
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!isPdf && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(50, z - 15))}
                className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-700 shadow-sm hover:bg-slate-100"
                title="Alejar"
                aria-label="Alejar documento"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="min-w-[44px] text-center font-mono text-xs font-medium text-slate-700">
                {zoom}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(200, z + 15))}
                className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-700 shadow-sm hover:bg-slate-100"
                title="Acercar"
                aria-label="Acercar documento"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-700 shadow-sm hover:bg-slate-100"
                title="Rotar 90°"
                aria-label="Rotar documento"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(100);
                  setRotation(0);
                }}
                className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-700 shadow-sm hover:bg-slate-100"
                title="Restablecer vista"
                aria-label="Restablecer vista"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onDeleteDocument}
            disabled={isDeleting}
            className="ml-auto inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 sm:ml-1"
            title="Eliminar documento temporal"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{isDeleting ? "Eliminando..." : "Eliminar"}</span>
          </button>
        </div>
      </div>

      <div className="doc-canvas-bg relative flex-1 overflow-auto p-3 min-h-[320px] sm:min-h-[420px] sm:p-4 lg:max-h-[calc(100vh-11rem)] lg:min-h-[580px]">
        {!previewUrl ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            Vista previa no disponible para este documento.
          </div>
        ) : isPdf ? (
          <object
            data={previewUrl}
            type="application/pdf"
            className="h-full min-h-[340px] w-full rounded-xl border border-slate-300 bg-white shadow-sm sm:min-h-[440px] lg:min-h-[540px]"
          >
            <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-slate-600">
              <p>Tu navegador no pudo incrustar la vista previa del PDF.</p>
              <a
                href={previewUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 font-medium text-indigo-700 underline"
              >
                Abrir PDF en una pestaña nueva
              </a>
            </div>
          </object>
        ) : (
          <div className="flex min-h-full items-start justify-center">
            <img
              src={previewUrl}
              alt={`Vista previa de ${filename}`}
              style={{
                width: `${zoom}%`,
                transform: `rotate(${rotation}deg)`,
                transformOrigin: "center center",
              }}
              className={`rounded-xl border border-slate-300 bg-white shadow-md transition-transform duration-150 ${
                zoom <= 100 && rotation % 180 === 0 ? "max-w-full" : "max-w-none"
              }`}
            />
          </div>
        )}
      </div>
    </section>
  );
}
