import React from "react";
import { Plus, Home, CalendarDays, Settings, X, Search, ChevronDown, Wallet, ListChecks, Bell } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { C } from "../theme";

export function Card({ eyebrow, children, style }) {
  return (
    <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 16, padding: 16, ...style }}>
      {eyebrow && (
        <div style={{ fontSize: 11, letterSpacing: "0.08em", color: C.muted, fontWeight: 600, marginBottom: 12 }} className="uppercase">
          {eyebrow}
        </div>
      )}
      {children}
    </div>
  );
}

export function SectionLabel({ color, children }) {
  return (
    <div className="flex items-center gap-2 mb-3 mt-6">
      <div style={{ width: 4, height: 16, borderRadius: 4, backgroundColor: color }} />
      <span className="font-semibold" style={{ color: C.text, fontSize: 15 }}>{children}</span>
    </div>
  );
}

export function PillTabs({ options, value, onChange }) {
  return (
    <div className="flex gap-2 mb-4" style={{ overflowX: "auto" }}>
      {options.map((o) => {
        const active = value === o.key;
        return (
          <button
            key={o.key}
            onClick={() => onChange(o.key)}
            className="font-medium"
            style={{
              padding: "7px 14px", borderRadius: 10, fontSize: 12, whiteSpace: "nowrap",
              backgroundColor: active ? (o.color || C.purple) : C.panel,
              color: active ? "#0a0b0f" : C.muted,
              border: `1px solid ${active ? (o.color || C.purple) : C.border}`,
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function BilancioRow({ persona, entrate, spese, color, maxVal }) {
  const entratePct = Math.max((entrate / maxVal) * 100, entrate > 0 ? 4 : 0);
  const spesePct = Math.max((spese / maxVal) * 100, spese > 0 ? 4 : 0);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 60px 1fr", alignItems: "center", gap: 8 }} className="mb-3">
      <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 6 }}>
        <span className="text-xs" style={{ color: C.red, fontFamily: "monospace", whiteSpace: "nowrap" }}>
          {Math.abs(spese).toLocaleString("it-IT", { minimumFractionDigits: 2 })} €
        </span>
        <div style={{ height: 7, width: `${spesePct}%`, backgroundColor: C.red, borderRadius: 4, minWidth: 3 }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ width: 20, height: 20, borderRadius: 9999, backgroundColor: color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#0a0b0f", marginBottom: 3 }}>
          {persona?.[0]?.toUpperCase()}
        </div>
        <span className="text-xs font-medium" style={{ color: C.text }}>{persona}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <div style={{ height: 7, width: `${entratePct}%`, backgroundColor: C.green, borderRadius: 4, minWidth: 3 }} />
        <span className="text-xs" style={{ color: C.green, fontFamily: "monospace", whiteSpace: "nowrap" }}>
          {Math.abs(entrate).toLocaleString("it-IT", { minimumFractionDigits: 2 })} €
        </span>
      </div>
    </div>
  );
}

// Intestazione: workspace, notifiche, ricerca. Il "+" sta solo nel pulsante rotondo in basso
// (raggiungibile col pollice) e le impostazioni solo nella barra di navigazione.
export function Header({ onSearch, onWorkspaceClick, onNotifications, unreadCount, workspaceName }) {
  return (
    <div className="flex items-center justify-between mb-5">
      <button onClick={onWorkspaceClick} className="flex items-center gap-1.5" style={{ minHeight: 40, backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 9999, paddingLeft: 5, paddingRight: 12 }}>
        <div style={{ width: 28, height: 28, borderRadius: 9999, background: "linear-gradient(135deg, #a78bfa, #7c3aed)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13 }}>🏠</div>
        <span style={{ fontSize: 13, color: C.text, maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{workspaceName || "Workspace"}</span>
        <ChevronDown size={14} style={{ color: C.muted }} />
      </button>
      <div className="flex items-center gap-2">
        <button onClick={onSearch} aria-label="Cerca transazioni" title="Cerca" style={iconBtnStyle}><Search size={17} style={{ color: C.muted }} /></button>
        <button onClick={onNotifications} aria-label="Notifiche" title="Notifiche" style={{ ...iconBtnStyle, position: "relative" }}>
          <Bell size={17} style={{ color: C.muted }} />
          {unreadCount > 0 && (
            <div style={{ position: "absolute", top: -3, right: -3, minWidth: 18, height: 18, borderRadius: 9999, backgroundColor: C.red, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#0a0b0f", padding: "0 4px" }}>
              {unreadCount > 9 ? "9+" : unreadCount}
            </div>
          )}
        </button>
      </div>
    </div>
  );
}
const iconBtnStyle = { width: 40, height: 40, borderRadius: 9999, backgroundColor: C.panel, border: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "center" };

const NAV_ITEMS = [
  { path: "/app/calendario", icon: CalendarDays, label: "Calendario", moduleKey: "calendario" },
  { path: "/app/finanza", icon: Wallet, label: "Finanza", moduleKey: "finanza" },
  { path: "/app", icon: Home, label: "Home", centrale: true },
  { path: "/app/attivita", icon: ListChecks, label: "Attività", moduleKey: "attivita" },
  { path: "/app/impostazioni", icon: Settings, label: "Impostazioni" },
];

export function BottomNav({ moduli }) {
  const navigate = useNavigate();
  const location = useLocation();
  const attivitaDisponibile = moduli && (moduli.figli || moduli.liste || moduli.luoghi || moduli.scadenzePagamenti || moduli.turni);

  const visibili = NAV_ITEMS.filter((item) => {
    if (item.moduleKey === "finanza") return moduli?.finanza !== false;
    if (item.moduleKey === "attivita") return attivitaDisponibile;
    return true;
  });

  return (
    <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, backgroundColor: "#0d0e13", borderTop: `1px solid ${C.border}`, zIndex: 30 }}>
      <div style={{ maxWidth: 384, margin: "0 auto" }} className="flex justify-around py-2">
        {visibili.map((item) => {
          const active = item.centrale ? location.pathname === "/app" : location.pathname.startsWith(item.path);
          if (item.centrale) {
            return (
              <button key={item.path} onClick={() => navigate(item.path)} className="flex flex-col items-center gap-1" style={{ padding: "2px 12px" }} aria-current={active}>
                <div style={{
                  width: 40, height: 40, borderRadius: 9999, display: "flex", alignItems: "center", justifyContent: "center",
                  backgroundColor: active ? C.purple : C.panel2, border: active ? "none" : `1px solid ${C.border}`,
                  boxShadow: active ? "0 4px 14px rgba(139,124,246,0.4)" : "none",
                }}>
                  <item.icon size={19} color={active ? "#0a0b0f" : C.muted} />
                </div>
                <span className="font-medium" style={{ fontSize: 11, color: active ? C.purple : C.muted }}>{item.label}</span>
              </button>
            );
          }
          return (
            <button key={item.path} onClick={() => navigate(item.path)} className="flex flex-col items-center justify-center gap-1" style={{ padding: "4px 8px", minWidth: 56, minHeight: 48 }} aria-current={active}>
              <item.icon size={20} color={active ? C.purple : C.muted} />
              <span className="font-medium" style={{ fontSize: 11, color: active ? C.purple : C.muted }}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Pulsante "+" fisso. Tocco: apre il menu "Cosa vuoi aggiungere?".
 * Pressione lunga (~0,45 s): apre direttamente la nuova spesa, se `onLongPress` è passato.
 */
export function FAB({ onClick, onLongPress }) {
  const timer = React.useRef(null);
  const lungo = React.useRef(false);

  const inizio = () => {
    if (!onLongPress) return;
    lungo.current = false;
    timer.current = setTimeout(() => {
      lungo.current = true;
      if (navigator.vibrate) navigator.vibrate(15);
      onLongPress();
    }, 450);
  };
  const fine = () => clearTimeout(timer.current);

  return (
    <button
      onClick={() => { if (lungo.current) { lungo.current = false; return; } onClick(); }}
      onPointerDown={inizio}
      onPointerUp={fine}
      onPointerLeave={fine}
      onPointerCancel={fine}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        WebkitTouchCallout: "none", userSelect: "none", touchAction: "manipulation",
        position: "fixed", right: "calc(50% - 192px + 16px)", bottom: 78,
        width: 56, height: 56, borderRadius: 9999, backgroundColor: C.purple,
        display: "flex", alignItems: "center", justifyContent: "center",
        boxShadow: "0 8px 24px rgba(139,124,246,0.45)", border: "none", zIndex: 40,
      }}
      aria-label="Nuova transazione"
      title="Nuova transazione"
    >
      <Plus size={24} color="#0a0b0f" />
    </button>
  );
}

export function Sheet({ onClose, children, title, right, zIndex }) {
  React.useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  return (
    <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.6)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: zIndex || 50 }} onClick={onClose}>
      <div
        style={{ width: "100%", maxWidth: 384, backgroundColor: C.panel2, borderTopLeftRadius: 24, borderTopRightRadius: 24, border: `1px solid ${C.border}`, borderBottom: "none", padding: 20, maxHeight: "88vh", overflowY: "auto" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <span className="font-semibold" style={{ fontSize: 16, color: C.text }}>{title}</span>
          <div className="flex items-center gap-2">
            {right}
            <button onClick={onClose} aria-label="Chiudi" title="Chiudi" style={{ width: 36, height: 36, borderRadius: 9999, backgroundColor: C.panel, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <X size={17} style={{ color: C.muted }} />
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
