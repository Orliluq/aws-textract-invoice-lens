"use client";

import { FileText, Upload, Sparkles, AlertCircle, Download } from "lucide-react";
import { useRef, useState } from "react";
import { validateSelectedFile } from "@/lib/validation";

interface UploadDropzoneProps {
  isProcessing: boolean;
  onFileSelected: (file: File) => void;
  onSelectSample: (sampleId: string) => void;
  errorMessage: string | null;
}

const SAMPLE_CARDS = [
  {
    id: "demo-acme-2026-0018",
    label: "ACME Solutions (USD)",
    svgPath: "/samples/factura-acme-2026-0018.png",
    pngName: "factura-acme-2026-0018.png",
    tone: "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800",
  },
  {
    id: "demo-andina-scan-042",
    label: "Escaneo baja confianza (EUR)",
    svgPath: "/samples/factura-logistica-andina.png",
    pngName: "factura-logistica-andina.png",
    tone: "border-amber-200 bg-amber-50/70 text-amber-900 hover:border-amber-300 hover:bg-amber-100/70",
  },
  {
    id: "demo-taller-norte-mismatch",
    label: "Descuadre OCR (USD)",
    svgPath: "/samples/factura-taller-norte.png",
    pngName: "factura-taller-norte.png",
    tone: "border-rose-200 bg-rose-50/70 text-rose-900 hover:border-rose-300 hover:bg-rose-100/70",
  },
];

async function downloadSvgAsPng(svgPath: string, pngFilename: string): Promise<void> {
  const response = await fetch(svgPath);
  const svgText = await response.text();
  const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("No se pudo renderizar la factura de muestra."));
      image.src = svgUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 2080;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png")
    );
    if (!pngBlob) return;

    const pngUrl = URL.createObjectURL(pngBlob);
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = pngFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(pngUrl);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export function UploadDropzone({
  isProcessing,
  onFileSelected,
  onSelectSample,
  errorMessage,
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const validationErr = validateSelectedFile(file);
    if (validationErr) {
      setLocalError(validationErr);
      return;
    }
    setLocalError(null);
    onFileSelected(file);
  };

  const displayError = localError || errorMessage;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        onClick={() => !isProcessing && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !isProcessing) {
            inputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition sm:px-6 sm:py-8 ${isDragging
          ? "border-indigo-500 bg-indigo-50/70"
          : "border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-slate-50"
          } ${isProcessing ? "pointer-events-none opacity-60" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
          <Upload className="h-5 w-5" />
        </div>
        <p className="text-sm font-semibold text-slate-900">
          {isProcessing
            ? "Procesando factura con AnalyzeExpense..."
            : "Arrastra una factura aquí o haz clic para seleccionarla"}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Etapa 1 (síncrona): PDF de 1 página, PNG o JPEG · Máximo 10 MB · Sin PDFs con contraseña
        </p>
      </div>

      {displayError && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{displayError}</span>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3 lg:flex-row lg:items-center lg:justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
          Facturas de ejemplo (cargar en el visor o descargar como PNG real para Textract):
        </span>
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          {SAMPLE_CARDS.map((sample) => (
            <div key={sample.id} className="inline-flex w-full items-stretch sm:w-auto">
              <button
                type="button"
                onClick={() => onSelectSample(sample.id)}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-l-xl border px-3 py-2 text-xs font-medium transition sm:flex-initial sm:py-1.5 ${sample.tone}`}
              >
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{sample.label}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadSvgAsPng(sample.svgPath, sample.pngName)}
                title={`Descargar ${sample.pngName} para subirlo como PNG real`}
                aria-label={`Descargar ${sample.pngName}`}
                className={`inline-flex items-center justify-center rounded-r-xl border border-l-0 px-2.5 py-2 text-xs font-medium transition sm:py-1.5 ${sample.tone}`}
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
