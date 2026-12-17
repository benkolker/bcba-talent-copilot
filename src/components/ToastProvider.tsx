"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastVariant = "success" | "info" | "warning" | "error";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (opts: { title: string; description?: string; variant?: ToastVariant }) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({
      title,
      description,
      variant = "success",
    }: {
      title: string;
      description?: string;
      variant?: ToastVariant;
    }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setItems((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    },
    []
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="no-print pointer-events-none fixed bottom-5 right-5 z-[60] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        {items.map((item) => {
          const styles =
            item.variant === "success"
              ? "border-emerald-200 bg-white text-[#0F2942] ring-emerald-500/20"
              : item.variant === "warning"
                ? "border-amber-200 bg-white text-[#0F2942] ring-amber-500/20"
                : item.variant === "error"
                  ? "border-rose-200 bg-white text-[#0F2942] ring-rose-500/20"
                  : "border-sky-200 bg-white text-[#0F2942] ring-sky-500/20";

          const Icon =
            item.variant === "success"
              ? CheckCircle2
              : item.variant === "warning" || item.variant === "error"
                ? AlertCircle
                : Info;

          const iconColor =
            item.variant === "success"
              ? "text-emerald-600"
              : item.variant === "warning"
                ? "text-amber-500"
                : item.variant === "error"
                  ? "text-rose-600"
                  : "text-sky-600";

          return (
            <div
              key={item.id}
              className={`toast-enter pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg ring-1 ${styles}`}
            >
              <Icon className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${iconColor}`} />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#0F2942]">{item.title}</div>
                {item.description && (
                  <div className="mt-0.5 text-[11px] leading-snug text-slate-600">
                    {item.description}
                  </div>
                )}
              </div>
              <button
                onClick={() => dismiss(item.id)}
                className="rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
