import React from "react";
import { Plus, Home, CalendarDays, Settings, X, Search, ChevronDown, Wallet, ListChecks, Bell } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { C, tint } from "../theme";
import { vibra } from "../lib/vibra";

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
    <div className="flex items-center justify-between">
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
export function BottomNav({ moduli, onAdd, onAddLong, menuAperto }) {
  const navigate = useNavigate();
  const location = useLocation();
  const barra = React.useRef(null);
  const [indicatore, setIndicatore] = React.useState(null);
  const attivitaDisponibile = moduli && (moduli.figli || moduli.liste || moduli.luoghi || moduli.scadenzePagamenti || moduli.turni);

  const visibili = NAV_ITEMS.filter((item) => {
    if (item.add) return !!onAdd;
    if (item.moduleKey === "finanza") return moduli?.finanza !== false;
    if (item.moduleKey === "attivita") return attivitaDisponibile;
    return true;
  });

  const attivo = visibili.find((item) => !item.add && (item.esatto ? location.pathname === item.path : location.pathname.startsWith(item.path)));
  // La "pillola" sotto la sezione attiva scivola da una voce all'altra.
  React.useLayoutEffect(() => {
    const misura = () => {
      const el = attivo && barra.current?.querySelector(`[data-nav="${attivo.path}"]`);
      setIndicatore(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
    };
    misura();
    window.addEventListener("resize", misura);
    return () => window.removeEventListener("resize", misura);
  }, [attivo?.path, visibili.length]); // eslint-disable-line

  return (
    <nav aria-label="Navigazione principale" style={{ position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 40, padding: "0 12px calc(12px + env(safe-area-inset-bottom))", pointerEvents: "none" }}>
      <div ref={barra} className="flex items-center justify-around" style={{
        position: "relative", maxWidth: 400, margin: "0 auto", pointerEvents: "auto",
        backgroundColor: "var(--dock)", backdropFilter: "blur(18px)", WebkitBackdropFilter: "blur(18px)",
        border: `1px solid ${C.border}`, borderRadius: 30, padding: "6px 6px",
        boxShadow: "0 12px 32px rgba(8, 6, 30, 0.35)",
      }}>
        {indicatore && (
          <span aria-hidden="true" style={{
            position: "absolute", top: 6, bottom: 6, left: 0, width: indicatore.w, borderRadius: 22, backgroundColor: C.purpleSoft,
            transform: `translateX(${indicatore.x}px)`, transition: "transform 0.32s cubic-bezier(0.3, 1.2, 0.4, 1), width 0.32s ease",
          }} />
        )}
        {visibili.map((item) => {
          if (item.add) return <AddButton key="add" onClick={onAdd} onLongPress={onAddLong} aperto={menuAperto} />;
          const active = item.esatto ? location.pathname === item.path : location.pathname.startsWith(item.path);
          return (
            <button key={item.path} data-nav={item.path} onClick={() => navigate(item.path)} aria-current={active ? "page" : undefined}
              className="flex flex-col items-center justify-center gap-0.5"
              style={{ position: "relative", flex: 1, minHeight: 54, borderRadius: 22, border: "none", backgroundColor: "transparent" }}>
              <item.icon size={21} color={active ? C.purple : C.muted} strokeWidth={active ? 2.3 : 1.9} />
              <span style={{ fontSize: 11, fontWeight: active ? 700 : 500, color: active ? C.purple : C.muted }}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function AddButton({ onClick, onLongPress, aperto }) {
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
      aria-expanded={!!aperto}
      title="Aggiungi"
      style={{
        WebkitTouchCallout: "none", userSelect: "none", touchAction: "manipulation",
        width: 58, height: 58, margin: "0 4px", borderRadius: 9999, backgroundColor: C.purple, border: "none", flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        boxShadow: `0 0 0 6px ${tint(C.purple, 0.16)}, 0 8px 20px ${tint(C.purple, 0.45)}`,
      }}
    >
      <Plus size={28} color={C.onFill} strokeWidth={2.6} style={{ transform: aperto ? "rotate(135deg)" : "none", transition: "transform 0.3s cubic-bezier(0.3, 1.3, 0.4, 1)" }} />
    </button>
  );
}

// Compatibilità: il "+" ora vive dentro la barra in basso.
export function FAB() {
  return null;
}

/**
 * Foglio che sale dal basso. Si chiude con la X, toccando fuori, con Esc o trascinandolo
 * verso il basso (dalla maniglia in alto, oppure dal contenuto quando è già in cima).
 */
export function Sheet({ onClose, children, title, right, zIndex }) {
  const sheetRef = React.useRef(null);
  const backRef = React.useRef(null);
  const montato = React.useRef(true);
  const inChiusura = React.useRef(false);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  // Chiusura con il foglio che scende (da dove si trova, se lo si stava trascinando).
  const chiudi = React.useCallback(() => {
    const el = sheetRef.current;
    const back = backRef.current;
    if (inChiusura.current) return;
    if (!el || !back || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { onCloseRef.current?.(); return; }
    inChiusura.current = true;
    el.style.animation = "none";
    el.style.transition = "transform 0.22s cubic-bezier(0.4, 0, 1, 1)";
    el.style.transform = "translateY(105%)";
    back.style.transition = "opacity 0.22s ease";
    back.style.opacity = "0";
    setTimeout(() => {
      onCloseRef.current?.();
      // Se chi ci ha aperti non ci ha chiusi davvero (es. ha chiesto conferma), torniamo su.
      setTimeout(() => {
        if (!montato.current) return;
        inChiusura.current = false;
        el.style.transition = "transform 0.3s cubic-bezier(0.2, 0.9, 0.3, 1)";
        el.style.transform = "";
        back.style.opacity = "";
      }, 60);
    }, 200);
  }, []);

  React.useEffect(() => {
    montato.current = true;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e) => { if (e.key === "Escape") chiudi(); };
    window.addEventListener("keydown", esc);
    return () => { montato.current = false; document.body.style.overflow = prev; window.removeEventListener("keydown", esc); };
  }, [chiudi]);

  // Trascinamento verso il basso (solo tocco; il mouse usa la X o il clic fuori).
  React.useEffect(() => {
    const el = sheetRef.current;
    const back = backRef.current;
    if (!el || !back) return;
    let g = null;
    const start = (e) => {
      if (inChiusura.current || e.touches.length !== 1) { g = null; return; }
      const t = e.target;
      if (t.closest(".fam-sheet") !== el) { g = null; return; } // un foglio aperto sopra questo
      if (t.closest("input[type=range], textarea, [data-no-sheet-drag]")) { g = null; return; }
      const y = e.touches[0].clientY;
      g = { x0: e.touches[0].clientX, y0: y, dallaManiglia: !!t.closest("[data-sheet-maniglia]"), inCima: el.scrollTop <= 0, asse: null, attivo: false, yInizio: 0, off: 0, yPrec: y, tPrec: performance.now(), vel: 0, soglia: false };
    };
    const move = (e) => {
      if (!g) return;
      const x = e.touches[0].clientX;
      const y = e.touches[0].clientY;
      if (!g.asse) {
        const dx = Math.abs(x - g.x0), dy = Math.abs(y - g.y0);
        if (dx < 6 && dy < 6) return;
        g.asse = dy > dx ? "v" : "h";
      }
      if (g.asse !== "v") return;
      if (!g.attivo) {
        if (y <= g.y0 || !(g.dallaManiglia || (g.inCima && el.scrollTop <= 0))) { g = null; return; }
        g.attivo = true;
        g.yInizio = y;
        el.style.animation = "none";
        el.style.transition = "none";
        back.style.transition = "none";
      }
      e.preventDefault();
      const ora = performance.now();
      g.vel = (y - g.yPrec) / Math.max(1, ora - g.tPrec);
      g.yPrec = y;
      g.tPrec = ora;
      g.off = Math.max(0, y - g.yInizio);
      el.style.transform = `translateY(${g.off}px)`;
      back.style.opacity = String(Math.max(0.15, 1 - g.off / (el.offsetHeight * 1.1)));
      const oltre = g.off > Math.min(140, el.offsetHeight * 0.3);
      if (oltre !== g.soglia) { g.soglia = oltre; if (oltre) vibra(8); }
    };
    const end = () => {
      if (!g || !g.attivo) { g = null; return; }
      const { off, vel } = g;
      g = null;
      if (off > Math.min(140, el.offsetHeight * 0.3) || (vel > 0.6 && off > 24)) { chiudi(); return; }
      el.style.transition = "transform 0.38s cubic-bezier(0.2, 1.1, 0.3, 1)";
      el.style.transform = "";
      back.style.transition = "opacity 0.25s ease";
      back.style.opacity = "";
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [chiudi]);

  return (
    <div ref={backRef} className="fam-backdrop" style={{ position: "fixed", inset: 0, backgroundColor: "rgba(8, 6, 30, 0.62)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: zIndex || 50 }} onClick={chiudi}>
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        className="fam-sheet"
        style={{ width: "100%", maxWidth: 420, backgroundColor: C.panel, borderTopLeftRadius: 30, borderTopRightRadius: 30, border: `1px solid ${C.border}`, borderBottom: "none", boxShadow: "var(--shadow-sheet)", padding: "0 20px calc(24px + env(safe-area-inset-bottom))", maxHeight: "90vh", overflowY: "auto", overflowX: "hidden", overscrollBehavior: "contain" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div data-sheet-maniglia style={{ paddingTop: 10, touchAction: "none" }}>
          <div aria-hidden="true" style={{ width: 40, height: 5, borderRadius: 9999, backgroundColor: C.border, margin: "0 auto 12px" }} />
          <div className="flex items-center justify-between" style={{ marginBottom: 18, gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: C.text }}>{title}</h2>
            <div className="flex items-center gap-2">
              {right}
              <button onClick={chiudi} aria-label="Chiudi" title="Chiudi" style={{ width: 40, height: 40, borderRadius: 9999, border: "none", backgroundColor: C.panel2, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <X size={18} style={{ color: C.text }} />
              </button>
            </div>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
