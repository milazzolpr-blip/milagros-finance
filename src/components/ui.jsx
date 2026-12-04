import React from "react";
import { Plus, Home, CalendarDays, Settings, X, Search, ChevronDown, Wallet, ListChecks, Bell } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { C, tint } from "../theme";

// ============ Componenti base — tema Orbita ============
// Superfici morbide e ampie (raggio 22), titoli in Unbounded, un solo colore forte (l'arancio).

export function Card({ eyebrow, children, style }) {
  return (
    <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: 18, ...style }}>
      {eyebrow && (
        <div style={{ fontSize: 13, color: C.muted, fontWeight: 600, marginBottom: 12 }}>
          {eyebrow}
        </div>
      )}
      {children}
    </div>
  );
}

// Titolo di sezione: un piccolo "pianeta" del colore della sezione + titolo in Unbounded.
export function SectionLabel({ color, children }) {
  return (
    <div className="flex items-center gap-2.5" style={{ margin: "28px 0 12px" }}>
      <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 9999, backgroundColor: color, boxShadow: `0 0 0 4px ${tint(color, 0.18)}` }} />
      <h2 style={{ margin: 0, color: C.text, fontSize: 16, fontWeight: 600 }}>{children}</h2>
    </div>
  );
}

// Selettore a capsula: le opzioni stanno in un'unica "pista", quella attiva è piena.
export function PillTabs({ options, value, onChange }) {
  return (
    <div role="tablist" className="flex gap-1 mb-4" style={{ overflowX: "auto", backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 9999, padding: 4 }}>
      {options.map((o) => {
        const active = value === o.key;
        return (
          <button
            key={o.key}
            role="tab"
            aria-selected={active}
            onClick={(e) => { onChange(o.key); e.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" }); }}
            className="font-semibold"
            style={{
              flex: "1 0 auto", minHeight: 38, padding: "0 14px", borderRadius: 9999, fontSize: 13, whiteSpace: "nowrap", border: "none",
              backgroundColor: active ? (o.color || C.purple) : "transparent",
              color: active ? C.onFill : C.muted,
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
        <span className="text-xs" style={{ color: C.red, fontFamily: "var(--font-num)", whiteSpace: "nowrap" }}>
          {Math.abs(spese).toLocaleString("it-IT", { minimumFractionDigits: 2 })} €
        </span>
        <div style={{ height: 7, width: `${spesePct}%`, backgroundColor: C.red, borderRadius: 4, minWidth: 3 }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ width: 20, height: 20, borderRadius: 9999, backgroundColor: color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: C.onFill, marginBottom: 3 }}>
          {persona?.[0]?.toUpperCase()}
        </div>
        <span className="text-xs font-medium" style={{ color: C.text }}>{persona}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <div style={{ height: 7, width: `${entratePct}%`, backgroundColor: C.green, borderRadius: 4, minWidth: 3 }} />
        <span className="text-xs" style={{ color: C.green, fontFamily: "var(--font-num)", whiteSpace: "nowrap" }}>
          {Math.abs(entrate).toLocaleString("it-IT", { minimumFractionDigits: 2 })} €
        </span>
      </div>
    </div>
  );
}

// Intestazione: in alto a sinistra la casa (cambia workspace), a destra cerca, notifiche, impostazioni.
export function Header({ onSearch, onWorkspaceClick, onNotifications, unreadCount, workspaceName }) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center justify-between" style={{ marginBottom: 18 }}>
      <button onClick={onWorkspaceClick} className="flex items-center gap-2" aria-label="Cambia casa"
        style={{ minHeight: 44, background: "none", border: "none", padding: 0, textAlign: "left" }}>
        <img src="/icon-192.png" alt="" style={{ width: 36, height: 36, borderRadius: 12 }} />
        <span className="flex flex-col" style={{ lineHeight: 1.15 }}>
          <span style={{ fontSize: 12, color: C.muted }}>La vostra casa</span>
          <span className="flex items-center gap-1 font-semibold" style={{ fontSize: 15, color: C.text, maxWidth: 170 }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{workspaceName || "Workspace"}</span>
            <ChevronDown size={15} style={{ color: C.muted, flexShrink: 0 }} />
          </span>
        </span>
      </button>
      <div className="flex items-center gap-1.5">
        <button onClick={onSearch} aria-label="Cerca in tutta la casa" title="Cerca" style={iconBtnStyle}><Search size={19} style={{ color: C.text }} /></button>
        <button onClick={onNotifications} aria-label="Notifiche" title="Notifiche" style={{ ...iconBtnStyle, position: "relative" }}>
          <Bell size={19} style={{ color: C.text }} />
          {unreadCount > 0 && (
            <span style={{ position: "absolute", top: 4, right: 4, minWidth: 18, height: 18, borderRadius: 9999, backgroundColor: C.purple, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: C.onFill, padding: "0 4px", border: `2px solid ${C.bg}` }}>
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
        <button onClick={() => navigate("/app/impostazioni")} aria-label="Impostazioni" title="Impostazioni" style={iconBtnStyle}><Settings size={19} style={{ color: C.text }} /></button>
      </div>
    </div>
  );
}
const iconBtnStyle = { width: 44, height: 44, borderRadius: 9999, backgroundColor: "transparent", border: "none", display: "flex", alignItems: "center", justifyContent: "center" };

const NAV_ITEMS = [
  { path: "/app", icon: Home, label: "Home", esatto: true },
  { path: "/app/finanza", icon: Wallet, label: "Finanza", moduleKey: "finanza" },
  { add: true },
  { path: "/app/calendario", icon: CalendarDays, label: "Calendario", moduleKey: "calendario" },
  { path: "/app/attivita", icon: ListChecks, label: "Attività", moduleKey: "attivita" },
];

/**
 * Barra di navigazione "dock": una capsula sospesa in basso con le 4 sezioni e, al centro,
 * il "+" per aggiungere. Tocco sul "+": menu "Cosa vuoi aggiungere?".
 * Pressione lunga sul "+" (~0,45 s): nuova spesa diretta (se onAddLong è passato).
 */
export function BottomNav({ moduli, onAdd, onAddLong }) {
  const navigate = useNavigate();
  const location = useLocation();
  const attivitaDisponibile = moduli && (moduli.figli || moduli.liste || moduli.luoghi || moduli.scadenzePagamenti || moduli.turni);

  const visibili = NAV_ITEMS.filter((item) => {
    if (item.add) return !!onAdd;
    if (item.moduleKey === "finanza") return moduli?.finanza !== false;
    if (item.moduleKey === "attivita") return attivitaDisponibile;
    return true;
  });

  return (
    <nav aria-label="Navigazione principale" style={{ position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 40, padding: "0 12px calc(12px + env(safe-area-inset-bottom))", pointerEvents: "none" }}>
      <div className="flex items-center justify-around" style={{
        maxWidth: 400, margin: "0 auto", pointerEvents: "auto",
        backgroundColor: "var(--dock)", backdropFilter: "blur(18px)", WebkitBackdropFilter: "blur(18px)",
        border: `1px solid ${C.border}`, borderRadius: 30, padding: "6px 6px",
        boxShadow: "0 12px 32px rgba(8, 6, 30, 0.35)",
      }}>
        {visibili.map((item) => {
          if (item.add) return <AddButton key="add" onClick={onAdd} onLongPress={onAddLong} />;
          const active = item.esatto ? location.pathname === item.path : location.pathname.startsWith(item.path);
          return (
            <button key={item.path} onClick={() => navigate(item.path)} aria-current={active ? "page" : undefined}
              className="flex flex-col items-center justify-center gap-0.5"
              style={{ flex: 1, minHeight: 54, borderRadius: 22, border: "none", backgroundColor: active ? C.purpleSoft : "transparent" }}>
              <item.icon size={21} color={active ? C.purple : C.muted} strokeWidth={active ? 2.3 : 1.9} />
              <span style={{ fontSize: 11, fontWeight: active ? 700 : 500, color: active ? C.purple : C.muted }}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function AddButton({ onClick, onLongPress }) {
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
      aria-label="Aggiungi (tieni premuto per una nuova spesa)"
      title="Aggiungi"
      style={{
        WebkitTouchCallout: "none", userSelect: "none", touchAction: "manipulation",
        width: 58, height: 58, margin: "0 4px", borderRadius: 9999, backgroundColor: C.purple, border: "none", flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        boxShadow: `0 0 0 6px ${tint(C.purple, 0.16)}, 0 8px 20px ${tint(C.purple, 0.45)}`,
      }}
    >
      <Plus size={28} color={C.onFill} strokeWidth={2.6} />
    </button>
  );
}

// Compatibilità: il "+" ora vive dentro la barra in basso.
export function FAB() {
  return null;
}

export function Sheet({ onClose, children, title, right, zIndex }) {
  React.useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", esc); };
  }, [onClose]);

  return (
    <div className="fam-backdrop" style={{ position: "fixed", inset: 0, backgroundColor: "rgba(8, 6, 30, 0.62)", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: zIndex || 50 }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        className="fam-sheet"
        style={{ width: "100%", maxWidth: 420, backgroundColor: C.panel, borderTopLeftRadius: 30, borderTopRightRadius: 30, border: `1px solid ${C.border}`, borderBottom: "none", padding: "10px 20px calc(24px + env(safe-area-inset-bottom))", maxHeight: "90vh", overflowY: "auto", overflowX: "hidden" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div aria-hidden="true" style={{ width: 40, height: 5, borderRadius: 9999, backgroundColor: C.border, margin: "0 auto 12px" }} />
        <div className="flex items-center justify-between" style={{ marginBottom: 18, gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: C.text }}>{title}</h2>
          <div className="flex items-center gap-2">
            {right}
            <button onClick={onClose} aria-label="Chiudi" title="Chiudi" style={{ width: 40, height: 40, borderRadius: 9999, border: "none", backgroundColor: C.panel2, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <X size={18} style={{ color: C.text }} />
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
