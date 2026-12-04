import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { C } from "../theme";
import { vibra } from "../lib/vibra";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null); // { message, type, actionLabel, onAction }
  const timerRef = useRef(null);

  // showToast(messaggio, tipo, { actionLabel, onAction, duration })
  // Con actionLabel/onAction il toast mostra un pulsante (es. "Annulla") e resta visibile più a lungo.
  const showToast = useCallback((message, type = "success", options = {}) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const { actionLabel, onAction, duration } = options;
    setToast({ message, type, actionLabel, onAction });
    // Conferma anche al tatto: un tocco breve se va bene, due se qualcosa non va.
    vibra(type === "error" ? [30, 60, 30] : 12);
    const durata = duration || (actionLabel ? 6000 : type === "error" ? 4000 : 2400);
    timerRef.current = setTimeout(() => setToast(null), durata);
  }, []);

  const eseguiAzione = () => {
    const azione = toast?.onAction;
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast(null);
    azione?.();
  };

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {toast && (
        <div
          style={{
            position: "fixed", bottom: "calc(104px + env(safe-area-inset-bottom))", left: "50%", transform: "translateX(-50%)",
            backgroundColor: C.panel2, border: `1px solid ${toast.type === "error" ? C.red : C.border}`,
            borderRadius: 18, padding: toast.actionLabel ? "6px 6px 6px 16px" : "10px 16px", fontSize: 13, color: C.text, zIndex: 200,
            display: "flex", alignItems: "center", gap: 8, maxWidth: 340, width: toast.actionLabel ? "calc(100% - 32px)" : undefined, textAlign: "left",
            boxShadow: "0 12px 28px rgba(8,6,30,0.4)", fontWeight: 500,
          }}
        >
          <div style={{ width: 6, height: 6, borderRadius: 9999, backgroundColor: toast.type === "error" ? C.red : C.green, flexShrink: 0 }} />
          <span style={{ flex: 1 }}>{toast.message}</span>
          {toast.actionLabel && (
            <button onClick={eseguiAzione} className="font-semibold"
              style={{ minHeight: 40, padding: "0 14px", borderRadius: 9, border: "none", backgroundColor: C.purpleSoft, color: C.purple, fontSize: 13, flexShrink: 0 }}>
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast deve essere usato dentro ToastProvider");
  return ctx;
}
