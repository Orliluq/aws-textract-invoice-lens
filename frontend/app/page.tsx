"use client";

import { Cloud, Cpu, LogOut, ScanSearch, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { CognitoAuthCard } from "@/components/auth/CognitoAuthCard";
import { DocumentViewer } from "@/components/document-viewer/DocumentViewer";
import { ExportBar } from "@/components/export/ExportBar";
import { InvoiceReviewPanel } from "@/components/invoice-review/InvoiceReviewPanel";
import { UploadDropzone } from "@/components/upload/UploadDropzone";
import {
  deleteRemoteDocument,
  isAwsApiConfigured,
  uploadAndAnalyzeInvoice,
} from "@/lib/api-client";
import {
  exchangeCognitoCodeIfPresent,
  getCognitoConfig,
  restoreCognitoSession,
  signOutCognito,
} from "@/lib/cognito";
import { SAMPLE_INVOICES, simulateLocalExtractionFromFile } from "@/lib/mock-invoices";
import { AppMode, InvoiceExtraction, LineItem } from "@/types/invoice";

function cloneInvoice(inv: InvoiceExtraction): InvoiceExtraction {
  return structuredClone(inv);
}

export default function InvoiceLensPage() {
  const [mode, setMode] = useState<AppMode>("demo");
  const [invoice, setInvoice] = useState<InvoiceExtraction | null>(() =>
    cloneInvoice(SAMPLE_INVOICES[0])
  );
  const [localObjectUrl, setLocalObjectUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [jwtToken, setJwtToken] = useState<string>("");
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const awsConfigured = isAwsApiConfigured();
  const cognitoConfig = getCognitoConfig();

  useEffect(() => {
    restoreCognitoSession().then((session) => {
      if (session?.idToken) {
        setJwtToken(session.idToken);
        setUserEmail(session.email);
      }
    });

    if (cognitoConfig?.domain) {
      exchangeCognitoCodeIfPresent(cognitoConfig)
        .then((token) => {
          if (token) {
            setJwtToken(token);
            setMode("aws");
          }
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : "Error de autenticación Cognito.";
          setErrorMessage(msg);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (localObjectUrl) {
        URL.revokeObjectURL(localObjectUrl);
      }
    };
  }, [localObjectUrl]);

  const handleSelectSample = (sampleId: string) => {
    const found = SAMPLE_INVOICES.find((s) => s.documentId === sampleId);
    if (!found) return;
    if (localObjectUrl) {
      URL.revokeObjectURL(localObjectUrl);
      setLocalObjectUrl(null);
    }
    setErrorMessage(null);
    setInvoice(cloneInvoice(found));
  };

  const handleFileSelected = async (file: File) => {
    setErrorMessage(null);
    setIsProcessing(true);

    try {
      if (mode === "aws") {
        const extracted = await uploadAndAnalyzeInvoice(file, jwtToken);
        if (localObjectUrl) {
          URL.revokeObjectURL(localObjectUrl);
          setLocalObjectUrl(null);
        }
        setInvoice(extracted);
      } else {
        const objUrl = URL.createObjectURL(file);
        if (localObjectUrl) {
          URL.revokeObjectURL(localObjectUrl);
        }
        setLocalObjectUrl(objUrl);
        setInvoice(simulateLocalExtractionFromFile(file, objUrl));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error al procesar la factura.";
      setErrorMessage(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeleteDocument = async () => {
    if (!invoice) return;
    setIsDeleting(true);
    setErrorMessage(null);

    try {
      if (mode === "aws" && !invoice.documentId.startsWith("demo-")) {
        await deleteRemoteDocument(invoice.documentId, jwtToken);
      }
      if (localObjectUrl) {
        URL.revokeObjectURL(localObjectUrl);
        setLocalObjectUrl(null);
      }
      setInvoice(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "No se pudo eliminar el documento.";
      setErrorMessage(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleChangeSummaryField = (fieldId: string, nextValue: string) => {
    setInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        summaryFields: prev.summaryFields.map((field) => {
          if (field.id !== fieldId) return field;
          const isModified = nextValue !== field.originalValue;
          return {
            ...field,
            value: nextValue,
            status: isModified
              ? "EDITED"
              : field.confidence !== null && field.confidence >= prev.confidenceThreshold
                ? "EXTRACTED"
                : "NEEDS_REVIEW",
          };
        }),
      };
    });
  };

  const handleConfirmSummaryField = (fieldId: string) => {
    setInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        summaryFields: prev.summaryFields.map((field) => {
          if (field.id !== fieldId) return field;
          const nextStatus = field.value !== field.originalValue ? "EDITED" : "CONFIRMED";
          return { ...field, status: nextStatus };
        }),
      };
    });
  };

  const handleRevertSummaryField = (fieldId: string) => {
    setInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        summaryFields: prev.summaryFields.map((field) => {
          if (field.id !== fieldId) return field;
          const restoredStatus =
            field.originalValue.trim() &&
            field.confidence !== null &&
            field.confidence >= prev.confidenceThreshold
              ? "EXTRACTED"
              : "NEEDS_REVIEW";
          return {
            ...field,
            value: field.originalValue,
            status: restoredStatus,
          };
        }),
      };
    });
  };

  const handleChangeLineItemCell = (
    itemId: string,
    cellKey: "description" | "quantity" | "price",
    nextValue: string
  ) => {
    setInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lineItems: prev.lineItems.map((item) => {
          if (item.id !== itemId) return item;
          const cell = item[cellKey];
          const isModified = nextValue !== cell.originalValue;
          return {
            ...item,
            [cellKey]: {
              ...cell,
              value: nextValue,
              status: isModified
                ? "EDITED"
                : cell.confidence !== null && cell.confidence >= prev.confidenceThreshold
                  ? "EXTRACTED"
                  : "NEEDS_REVIEW",
            },
          };
        }),
      };
    });
  };

  const handleConfirmLineItemRow = (itemId: string) => {
    setInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lineItems: prev.lineItems.map((item) => {
          if (item.id !== itemId) return item;
          const confirmCell = (cell: LineItem["description"]) => ({
            ...cell,
            status: cell.value !== cell.originalValue ? ("EDITED" as const) : ("CONFIRMED" as const),
          });
          return {
            ...item,
            description: confirmCell(item.description),
            quantity: confirmCell(item.quantity),
            price: confirmCell(item.price),
          };
        }),
      };
    });
  };

  const handleRevertLineItemRow = (itemId: string) => {
    setInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lineItems: prev.lineItems.map((item) => {
          if (item.id !== itemId) return item;
          const revertCell = (cell: LineItem["description"]) => ({
            ...cell,
            value: cell.originalValue,
            status:
              cell.originalValue.trim() &&
              cell.confidence !== null &&
              cell.confidence >= prev.confidenceThreshold
                ? ("EXTRACTED" as const)
                : ("NEEDS_REVIEW" as const),
          });
          return {
            ...item,
            description: revertCell(item.description),
            quantity: revertCell(item.quantity),
            price: revertCell(item.price),
          };
        }),
      };
    });
  };

  const handleAddLineItem = () => {
    setInvoice((prev) => {
      if (!prev) return prev;
      const newItem: LineItem = {
        id: `line-${Date.now()}`,
        description: { value: "", originalValue: "", confidence: null, status: "EDITED" },
        quantity: { value: "1", originalValue: "", confidence: null, status: "EDITED" },
        price: { value: "0.00", originalValue: "", confidence: null, status: "EDITED" },
        minConfidence: null,
      };
      return { ...prev, lineItems: [...prev.lineItems, newItem] };
    });
  };

  const handleRemoveLineItem = (itemId: string) => {
    setInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lineItems: prev.lineItems.filter((item) => item.id !== itemId),
      };
    });
  };

  const handleConfirmAllPending = () => {
    setInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        summaryFields: prev.summaryFields.map((field) =>
          field.status === "EXTRACTED" || field.status === "NEEDS_REVIEW"
            ? { ...field, status: "CONFIRMED" }
            : field
        ),
        lineItems: prev.lineItems.map((item) => ({
          ...item,
          description:
            item.description.status === "EXTRACTED" ||
            item.description.status === "NEEDS_REVIEW"
              ? { ...item.description, status: "CONFIRMED" }
              : item.description,
          quantity:
            item.quantity.status === "EXTRACTED" || item.quantity.status === "NEEDS_REVIEW"
              ? { ...item.quantity, status: "CONFIRMED" }
              : item.quantity,
          price:
            item.price.status === "EXTRACTED" || item.price.status === "NEEDS_REVIEW"
              ? { ...item.price, status: "CONFIRMED" }
              : item.price,
        })),
      };
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <ScanSearch className="h-5 w-5 text-indigo-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-900">
                  Invoice Lens
                </h1>
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  Amazon Textract · Etapa 1
                </span>
              </div>
              <p className="truncate text-xs text-slate-500">
                Document AI · OCR · Revisión humana (Human-in-the-Loop)
              </p>
            </div>
          </div>

          {/* Mode switcher + Cognito auth */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex w-full rounded-xl border border-slate-200 bg-slate-100 p-1 sm:w-auto">
              <button
                type="button"
                onClick={() => setMode("demo")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-initial ${
                  mode === "demo"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Cpu className="h-3.5 w-3.5 text-indigo-600" />
                Demo Local
              </button>
              <button
                type="button"
                onClick={() => setMode("aws")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-initial ${
                  mode === "aws"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Cloud className="h-3.5 w-3.5 text-emerald-600" />
                AWS Live
              </button>
            </div>

            {mode === "aws" && (
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                {jwtToken ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="max-w-[180px] truncate">
                        {userEmail || "Sesión Cognito activa"}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        signOutCognito();
                        setJwtToken("");
                        setUserEmail(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Cerrar sesión
                    </button>
                  </>
                ) : (
                  <span className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-800">
                    Autenticación requerida
                  </span>
                )}
                {!awsConfigured && (
                  <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                    Falta NEXT_PUBLIC_API_BASE_URL
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main
        suppressHydrationWarning
        className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6"
      >
        {mode === "aws" && !jwtToken ? (
          <CognitoAuthCard
            cognitoConfig={cognitoConfig}
            onAuthenticated={(token, email) => {
              setJwtToken(token);
              setUserEmail(email);
              setErrorMessage(null);
            }}
            onSwitchToDemo={() => setMode("demo")}
          />
        ) : (
          <>
            <UploadDropzone
              isProcessing={isProcessing}
              onFileSelected={handleFileSelected}
              onSelectSample={handleSelectSample}
              errorMessage={errorMessage}
            />

            {invoice ? (
              <>
                <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                  <div className="lg:sticky lg:top-5 lg:col-span-5">
                    <DocumentViewer
                      filename={invoice.filename}
                      contentType={invoice.contentType}
                      previewUrl={invoice.previewUrl}
                      documentId={invoice.documentId}
                      onDeleteDocument={handleDeleteDocument}
                      isDeleting={isDeleting}
                    />
                  </div>

                  <div className="lg:col-span-7">
                    <InvoiceReviewPanel
                      invoice={invoice}
                      onChangeSummaryField={handleChangeSummaryField}
                      onConfirmSummaryField={handleConfirmSummaryField}
                      onRevertSummaryField={handleRevertSummaryField}
                      onChangeCurrency={(currency) =>
                        setInvoice((prev) => (prev ? { ...prev, currency } : prev))
                      }
                      onChangeLineItemCell={handleChangeLineItemCell}
                      onConfirmLineItemRow={handleConfirmLineItemRow}
                      onRevertLineItemRow={handleRevertLineItemRow}
                      onAddLineItem={handleAddLineItem}
                      onRemoveLineItem={handleRemoveLineItem}
                      onConfirmAllPending={handleConfirmAllPending}
                    />
                  </div>
                </div>

                <ExportBar invoice={invoice} />
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                No hay ningún documento activo. Sube una factura (PDF, PNG o JPEG) o carga uno de los ejemplos arriba para iniciar la revisión humana.
              </div>
            )}
          </>
        )}

        <footer className="border-t border-slate-200 pt-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>
            Etapa 1: extracción síncrona de 1 página con{" "}
            <code className="font-mono text-slate-700">AnalyzeExpense</code>.
          </span>
          <span>
            Etapa 2 (hoja de ruta): documentos multipágina con{" "}
            <code className="font-mono text-slate-700">
              StartExpenseAnalysis / GetExpenseAnalysis
            </code>{" "}
            (cada página se analiza individualmente sin contexto entre páginas).
          </span>
        </footer>
      </main>
    </div>
  );
}
