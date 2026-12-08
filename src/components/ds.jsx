import React, { useEffect, useId, useRef, useState } from "react";
import { vibra } from "../lib/vibra";
import { ChevronRight, Loader2 } from "lucide-react";
import { C, tint } from "../theme";
import { partiImporto, easeOutCubic } from "../lib/importo";
import { indiceDaPosizione } from "../lib/scrub";

// ============ Design system "Orbita" ============
// Mattoni comuni per tutte le schermate: usali invece di scrivere stili a mano, così
// campi, pulsanti, righe e numeri si comportano e si vedono allo stesso modo ovunque.
//
// Regole: aree di tocco ≥ 44px; testo dei campi a 16px (sotto, iPhone fa zoom quando li tocchi);
// un solo pulsante principale (arancio) per schermata; i colori di stato hanno sempre anche un testo.

const raggio = { campo: 16, bottone: 18, card: 22 };

// ---------- Importi ----------

const riduciMovimento = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Un numero che "scorre" fino al nuovo valore quando cambia (o da zero, con daZero). */
export function useNumeroAnimato(valore, { durata = 700, daZero = false } = {}) {
  const target = Number(valore) || 0;
  const [mostrato, setMostrato] = useState(daZero && !riduciMovimento() ? 0 : target);
  const attuale = useRef(mostrato);
  useEffect(() => {
    const da = attuale.current;
    if (da === target || riduciMovimento()) { attuale.current = target; setMostrato(target); return; }
    let raf;
    const inizio = performance.now();
    const passo = (ora) => {
      const t = Math.min(1, (ora - inizio) / durata);
      const v = da + (target - da) * easeOutCubic(t);
      attuale.current = t === 1 ? target : v;
      setMostrato(attuale.current);
      if (t < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [target, durata]);
  return mostrato;
}

/**
 * Importo con la parte intera in evidenza e centesimi ed euro più piccoli: 1.240,50 €.
 * size: grandezza della parte intera in px. segno: "auto" | "piu-meno" | "nessuno".
 * anima: scorre fino al nuovo valore quando cambia; daZero: la prima volta parte da 0.
 */
export function Importo({ valore, size = 30, color, segno = "auto", senzaZeri, anima = true, daZero, display = true, style }) {
  const animato = useNumeroAnimato(valore, { daZero });
  const v = anima ? animato : Number(valore) || 0;
  const p = partiImporto(v, { segno, senzaZeri });
  const piccolo = { fontSize: "0.55em", fontWeight: 600, opacity: 0.72, letterSpacing: 0 };
  return (
    <span className={display ? "display" : undefined} aria-label={`${p.segno === "−" ? "meno " : ""}${partiImporto(valore, { segno: "nessuno" }).intero}${partiImporto(valore).decimali} euro`}
      style={{ fontSize: size, fontWeight: 700, color, lineHeight: 1.05, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", letterSpacing: "-0.02em", ...style }}>
      <span aria-hidden="true">
        {p.segno && <span style={{ marginRight: "0.04em" }}>{p.segno}</span>}
        {p.intero}
        {p.decimali && <span style={piccolo}>{p.decimali}</span>}
        <span style={{ ...piccolo, marginLeft: "0.18em" }}>€</span>
      </span>
    </span>
  );
}

// ---------- Grafici da toccare ----------

/**
 * Seleziona l'elemento del grafico sotto il dito: tocco o trascinamento orizzontale.
 * Restituisce { sel, props } — props va messo sul contenitore del grafico.
 * Lo scorrimento verticale della pagina resta libero (touch-action: pan-y).
 */
export function useScrub(n, { modo = "barre", iniziale = null } = {}) {
  const [sel, setSel] = useState(iniziale);
  const premuto = useRef(false);
  const ultimo = useRef(iniziale);
  useEffect(() => { ultimo.current = iniziale; setSel(iniziale); }, [iniziale, n]);
  const aggiorna = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = indiceDaPosizione(e.clientX - r.left, r.width, n, modo);
    if (i == null || i === ultimo.current) return;
    ultimo.current = i;
    setSel(i);
    vibra(6);
  };
  const props = {
    onPointerDown: (e) => { premuto.current = true; aggiorna(e); },
    onPointerMove: (e) => { if (premuto.current || e.pointerType === "mouse") aggiorna(e); },
    onPointerUp: () => { premuto.current = false; },
    onPointerCancel: () => { premuto.current = false; },
    onPointerLeave: () => { premuto.current = false; },
    style: { touchAction: "pan-y", cursor: "crosshair", userSelect: "none", WebkitUserSelect: "none" },
  };
  return { sel, setSel, props };
}

// ---------- Testo ----------

export function Label({ children, hint, htmlFor, style }) {
  return (
    <label htmlFor={htmlFor} style={{ display: "block", fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 8, ...style }}>
      {children}
      {hint && <span style={{ fontWeight: 400, color: C.muted, marginLeft: 6 }}>{hint}</span>}
    </label>
  );
}

export function Hint({ children, tone, style }) {
  const color = tone === "danger" ? C.red : tone === "ok" ? C.green : tone === "warning" ? C.amber : C.muted;
  return <div style={{ fontSize: 13, color, lineHeight: 1.45, ...style }}>{children}</div>;
}

// ---------- Campi ----------

const campoBase = {
  width: "100%", minHeight: 50, padding: "12px 14px", borderRadius: raggio.campo,
  backgroundColor: C.panel2, border: `1px solid ${C.border}`, color: C.text,
  fontSize: 16, outline: "none", boxSizing: "border-box",
};

export function Field({ label, hint, error, children, style }) {
  return (
    <div style={{ marginBottom: 18, ...style }}>
      {label && <Label hint={hint}>{label}</Label>}
      {children}
      {error && <Hint tone="danger" style={{ marginTop: 6 }}>{error}</Hint>}
    </div>
  );
}

export const TextInput = React.forwardRef(function TextInput({ icon: Icon, style, ...props }, ref) {
  if (!Icon) return <input ref={ref} {...props} style={{ ...campoBase, ...style }} />;
  return (
    <div style={{ position: "relative" }}>
      <Icon size={18} style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: C.muted, pointerEvents: "none" }} />
      <input ref={ref} {...props} style={{ ...campoBase, paddingLeft: 42, ...style }} />
    </div>
  );
});

export function TextArea({ style, ...props }) {
  return <textarea {...props} style={{ ...campoBase, minHeight: 90, resize: "vertical", lineHeight: 1.45, ...style }} />;
}

export function Select({ children, style, ...props }) {
  return (
    <select {...props} style={{ ...campoBase, appearance: "none", backgroundImage: `linear-gradient(45deg, transparent 50%, ${C.muted} 50%), linear-gradient(135deg, ${C.muted} 50%, transparent 50%)`, backgroundPosition: "calc(100% - 20px) 50%, calc(100% - 14px) 50%", backgroundSize: "6px 6px", backgroundRepeat: "no-repeat", paddingRight: 36, ...style }}>
      {children}
    </select>
  );
}

/** Importo grande, con tastiera decimale e virgola. `tono` colora il numero (rosso uscita, verde entrata). */
export function AmountInput({ value, onChange, tono, autoFocus, placeholder = "0,00", label = "Importo" }) {
  const colore = tono === "uscita" ? C.red : tono === "entrata" ? C.green : C.text;
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 8, padding: "14px 18px", borderRadius: raggio.card, backgroundColor: C.panel2, border: `1px solid ${C.border}`, marginBottom: 18 }}>
      <span className="display" style={{ fontSize: 26, color: C.muted, fontWeight: 600 }}>€</span>
      <input
        type="text" inputMode="decimal" autoFocus={autoFocus} aria-label={label}
        value={value} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ""))}
        className="display"
        style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", outline: "none", fontSize: 38, fontWeight: 700, color: colore, padding: 0 }}
      />
    </div>
  );
}

// ---------- Scelte ----------

/** Selettore a segmenti grandi (2-4 opzioni), es. Uscita / Entrata. */
export function Segmented({ options, value, onChange, style }) {
  return (
    <div role="radiogroup" style={{ display: "flex", gap: 6, padding: 5, borderRadius: 9999, backgroundColor: C.panel2, border: `1px solid ${C.border}`, marginBottom: 18, ...style }}>
      {options.map((o) => {
        const active = value === o.key;
        const col = o.color || C.purple;
        return (
          <button key={o.key} type="button" role="radio" aria-checked={active} onClick={() => onChange(o.key)}
            className="flex items-center justify-center gap-1.5"
            style={{ flex: 1, minHeight: 44, borderRadius: 9999, border: "none", fontSize: 15, fontWeight: 700,
              backgroundColor: active ? col : "transparent", color: active ? C.onFill : C.muted }}>
            {o.icon && <o.icon size={17} />}{o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Gruppo di "chip" toccabili (es. persone, metodi). `multi` per selezione multipla (value = array). */
export function Chips({ options, value, onChange, multi, style }) {
  const isOn = (k) => (multi ? (value || []).includes(k) : value === k);
  const toggle = (k) => {
    if (!multi) return onChange(value === k ? null : k);
    const v = value || [];
    onChange(v.includes(k) ? v.filter((x) => x !== k) : [...v, k]);
  };
  return (
    <div className="flex flex-wrap" style={{ gap: 8, ...style }}>
      {options.map((o) => {
        const on = isOn(o.key);
        const col = o.color || C.purple;
        return (
          <button key={o.key} type="button" aria-pressed={on} onClick={() => toggle(o.key)}
            className="flex items-center gap-1.5"
            style={{ minHeight: 44, padding: "0 16px", borderRadius: 9999, fontSize: 15, fontWeight: on ? 700 : 500,
              backgroundColor: on ? tint(col, 0.18) : C.panel2, color: on ? col : C.text,
              border: `1.5px solid ${on ? col : C.border}` }}>
            {o.icon && <o.icon size={17} />}{o.dot && <span style={{ width: 10, height: 10, borderRadius: 9999, backgroundColor: col }} />}{o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Interruttore sì/no con testo. */
export function Toggle({ checked, onChange, label, hint }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className="w-full flex items-center gap-3 text-left"
      style={{ minHeight: 52, padding: "8px 0", background: "none", border: "none", color: C.text }}>
      <span style={{ flex: 1 }}>
        <span className="block" style={{ fontSize: 15, fontWeight: 600 }}>{label}</span>
        {hint && <span className="block" style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>{hint}</span>}
      </span>
      <span aria-hidden="true" style={{ width: 50, height: 30, borderRadius: 9999, padding: 3, backgroundColor: checked ? C.purple : C.border, transition: "background-color 0.18s", flexShrink: 0 }}>
        <span style={{ display: "block", width: 24, height: 24, borderRadius: 9999, backgroundColor: "#fff", transform: checked ? "translateX(20px)" : "none", transition: "transform 0.18s" }} />
      </span>
    </button>
  );
}

// ---------- Pulsanti ----------

/**
 * variant: primary (arancio, uno per schermata) | secondary | ghost | danger | danger-solid | success
 */
export function Button({ variant = "secondary", icon: Icon, children, full, loading, disabled, style, size = "lg", ...props }) {
  const v = {
    primary: { bg: C.purple, fg: C.onFill, bd: "transparent" },
    secondary: { bg: C.panel2, fg: C.text, bd: C.border },
    ghost: { bg: "transparent", fg: C.purple, bd: "transparent" },
    danger: { bg: "transparent", fg: C.red, bd: tint(C.red, 0.5) },
    "danger-solid": { bg: C.red, fg: C.onFill, bd: "transparent" },
    success: { bg: C.green, fg: C.onFill, bd: "transparent" },
  }[variant];
  const h = size === "sm" ? 40 : size === "md" ? 46 : 54;
  return (
    <button type="button" disabled={disabled || loading} {...props}
      className="flex items-center justify-center gap-2"
      style={{
        width: full ? "100%" : undefined, minHeight: h, padding: size === "sm" ? "0 14px" : "0 20px",
        borderRadius: size === "sm" ? 14 : raggio.bottone, fontSize: size === "sm" ? 14 : 16, fontWeight: 700,
        backgroundColor: v.bg, color: v.fg, border: `1.5px solid ${v.bd}`,
        opacity: disabled ? 0.45 : 1, ...style,
      }}>
      {loading ? <Loader2 size={18} className="animate-spin" /> : Icon && <Icon size={18} />}
      {children}
    </button>
  );
}

// ---------- Contenuti ----------

export function IconBubble({ icon: Icon, color = C.purple, size = 40, iconSize }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: 9999, backgroundColor: tint(color, 0.16), display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      {Icon && <Icon size={iconSize || Math.round(size * 0.45)} style={{ color }} />}
    </span>
  );
}

/** Riga di lista toccabile: icona, titolo, sottotitolo, valore a destra, freccia. */
export function ListRow({ icon, color, leading, title, subtitle, right, rightSub, rightColor, onClick, chevron = !!onClick, style }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} type={onClick ? "button" : undefined} className="w-full flex items-center text-left"
      style={{ gap: 12, minHeight: 60, padding: "10px 12px", borderRadius: 18, background: "none", border: "none", color: C.text, ...style }}>
      {leading}
      {icon && <IconBubble icon={icon} color={color} />}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="block truncate" style={{ fontSize: 15, fontWeight: 600 }}>{title}</span>
        {subtitle && <span className="block truncate" style={{ fontSize: 13, color: C.muted, marginTop: 1 }}>{subtitle}</span>}
      </span>
      {(right != null || rightSub) && (
        <span style={{ textAlign: "right", flexShrink: 0 }}>
          {right != null && <span className="block" style={{ fontSize: 15, fontWeight: 700, color: rightColor || C.text }}>{right}</span>}
          {rightSub && <span className="block" style={{ fontSize: 12, color: C.muted }}>{rightSub}</span>}
        </span>
      )}
      {chevron && <ChevronRight size={18} style={{ color: C.muted, flexShrink: 0 }} />}
    </Tag>
  );
}

// ---------- Riga scorrevole ----------
// Verso sinistra mostra le azioni (es. Modifica, Elimina); verso destra, se c'è, esegue
// l'azione principale (es. "Pagata") appena si supera la soglia. Un tocco normale apre la riga.
const EVENTO_SWIPE = "fam:swipe-aperta";
const LARGH_AZIONE = 78;

export function SwipeRow({ children, azioni = [], azioneDestra, disabled }) {
  const id = useId();
  const [dx, setDx] = useState(0);
  const [trascina, setTrascina] = useState(false);
  const start = useRef(null);
  const mosso = useRef(false);
  const oltre = useRef(false);
  const aperto = dx < 0 && !trascina;
  const maxSinistra = azioni.length * LARGH_AZIONE;
  const sogliaDestra = 96;

  // Una sola riga aperta alla volta.
  useEffect(() => {
    const chiudi = (e) => { if (e.detail !== id) setDx(0); };
    window.addEventListener(EVENTO_SWIPE, chiudi);
    return () => window.removeEventListener(EVENTO_SWIPE, chiudi);
  }, [id]);

  if (disabled || (!azioni.length && !azioneDestra)) return children;

  const onTouchStart = (e) => {
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY, base: dx, asse: null };
    mosso.current = false;
    oltre.current = false;
  };
  const onTouchMove = (e) => {
    const s = start.current;
    if (!s) return;
    const t = e.touches[0];
    const mx = t.clientX - s.x, my = t.clientY - s.y;
    if (!s.asse) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      s.asse = Math.abs(mx) > Math.abs(my) * 1.2 ? "x" : "y";
      if (s.asse === "x") { setTrascina(true); window.dispatchEvent(new CustomEvent(EVENTO_SWIPE, { detail: id })); }
    }
    if (s.asse !== "x") return;
    mosso.current = true;
    let v = s.base + mx;
    if (v > 0 && !azioneDestra) v = 0;
    if (v < 0 && !azioni.length) v = 0;
    if (v < -maxSinistra) v = -maxSinistra - (-maxSinistra - v) * 0.25; // resistenza oltre il fondo
    if (v > sogliaDestra * 1.4) v = sogliaDestra * 1.4 + (v - sogliaDestra * 1.4) * 0.25;
    const supera = v >= sogliaDestra;
    if (supera !== oltre.current) { oltre.current = supera; if (supera) vibra(10); }
    setDx(v);
  };
  const onTouchEnd = () => {
    const s = start.current;
    start.current = null;
    setTrascina(false);
    if (!s || s.asse !== "x") return;
    if (dx >= sogliaDestra && azioneDestra) { vibra(18); setDx(0); azioneDestra.onClick(); return; }
    setDx(dx < -maxSinistra / 2.5 ? -maxSinistra : 0);
  };
  // Dopo uno scorrimento il "click" che segue non deve aprire la riga; se è aperta, il tocco la chiude.
  const onClickCapture = (e) => {
    if (mosso.current || aperto) { e.stopPropagation(); e.preventDefault(); mosso.current = false; if (aperto) setDx(0); }
  };

  const destraPiena = dx >= sogliaDestra;
  return (
    <div style={{ position: "relative", overflow: "hidden", borderRadius: 18 }}>
      {dx > 0 && azioneDestra && (
        <div aria-hidden style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", gap: 8, paddingLeft: 18, borderRadius: 18,
          backgroundColor: destraPiena ? azioneDestra.color : tint(azioneDestra.color, 0.22), color: destraPiena ? C.onFill : azioneDestra.color, fontWeight: 700, fontSize: 14, transition: "background-color 0.15s" }}>
          {azioneDestra.icon && <azioneDestra.icon size={20} />}{azioneDestra.label}
        </div>
      )}
      {dx < 0 && (
        <div style={{ position: "absolute", top: 0, bottom: 0, right: 0, display: "flex" }}>
          {azioni.map((a) => (
            <button key={a.label} type="button" tabIndex={aperto ? 0 : -1}
              onClick={() => { setDx(0); vibra(); a.onClick(); }}
              style={{ width: LARGH_AZIONE, border: "none", backgroundColor: a.color, color: C.onFill, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, fontSize: 12, fontWeight: 700 }}>
              {a.icon && <a.icon size={19} />}{a.label}
            </button>
          ))}
        </div>
      )}
      <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd} onClickCapture={onClickCapture}
        style={{ position: "relative", transform: dx ? `translateX(${dx}px)` : undefined, transition: trascina ? "none" : "transform 0.22s cubic-bezier(0.2, 0.9, 0.3, 1)",
          backgroundColor: C.panel, borderRadius: 18, touchAction: "pan-y" }}>
        {children}
      </div>
    </div>
  );
}

// ---------- Scheletri di caricamento ----------

export function Skeleton({ width = "100%", height = 14, radius = 8, style }) {
  return <div className="fam-skeleton" aria-hidden style={{ width, height, borderRadius: radius, ...style }} />;
}

/** Righe finte con la stessa forma di ListRow, mentre i dati arrivano. */
export function SkeletonList({ righe = 4, style }) {
  return (
    <div role="status" aria-label="Caricamento" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: raggio.card, padding: 6, ...style }}>
      {Array.from({ length: righe }, (_, i) => (
        <div key={i} className="flex items-center" style={{ gap: 12, minHeight: 60, padding: "10px 12px" }}>
          <Skeleton width={40} height={40} radius={9999} />
          <div style={{ flex: 1 }}>
            <Skeleton width={`${55 + ((i * 17) % 30)}%`} height={14} />
            <Skeleton width={`${30 + ((i * 11) % 20)}%`} height={11} style={{ marginTop: 7 }} />
          </div>
          <Skeleton width={56} height={14} />
        </div>
      ))}
    </div>
  );
}

/** Blocco finto per numeri/grafici in alto nella pagina. */
export function SkeletonCard({ height = 120, style }) {
  return <Skeleton height={height} radius={raggio.card} style={style} />;
}

/** Pagina in arrivo: un blocco in alto (numeri/grafico) e qualche riga. */
export function SkeletonPage({ righe = 4, card = true }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 4 }}>
      {card && <SkeletonCard height={150} />}
      <SkeletonList righe={righe} />
    </div>
  );
}

/** Contenitore per righe: una sola superficie con le righe dentro (niente schede impilate). */
export function ListGroup({ children, style }) {
  return <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: raggio.card, padding: 6, ...style }}>{children}</div>;
}

/** Numero con etichetta, eventuale variazione e riga di contesto. */
export function Stat({ label, value, color, delta, deltaGood, sub, big, style }) {
  const deltaColor = delta == null ? null : (deltaGood ? C.green : C.red);
  return (
    <div style={{ flex: 1, minWidth: 0, padding: big ? "16px 18px" : "12px 14px", borderRadius: 18, backgroundColor: C.panel, border: `1px solid ${C.border}`, ...style }}>
      <div style={{ fontSize: 13, color: C.muted, fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: big ? 28 : String(value).length > 11 ? 16 : String(value).length > 9 ? 18 : 21, fontWeight: 800, letterSpacing: "-0.01em", color: color || C.text, marginTop: 4, lineHeight: 1.15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</div>
      {delta != null && <div style={{ fontSize: 12, fontWeight: 700, color: deltaColor, marginTop: 4 }}>{delta}</div>}
      {sub && <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

/** Barra di avanzamento con etichette. value/max numerici; colore automatico se `auto`. */
export function Progress({ value, max, color, auto, height = 10, label, right }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const col = auto ? (value > max ? C.red : pct >= 0.85 ? C.amber : C.green) : (color || C.purple);
  return (
    <div>
      {(label || right) && (
        <div className="flex justify-between" style={{ fontSize: 14, marginBottom: 6, gap: 8 }}>
          <span style={{ color: C.text, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
          <span style={{ color: auto ? col : C.muted, fontWeight: 600, flexShrink: 0 }}>{right}</span>
        </div>
      )}
      <div role="progressbar" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100}
        style={{ height, borderRadius: 9999, backgroundColor: "var(--ring-track)", overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct * 100}%`, borderRadius: 9999, backgroundColor: col, transition: "width 0.5s ease" }} />
      </div>
    </div>
  );
}

/** Stato vuoto: un invito ad agire, non una scusa. */
export function EmptyState({ icon, title, text, action, color = C.purple }) {
  return (
    <div style={{ textAlign: "center", padding: "28px 16px" }}>
      {icon && <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}><Orbita icon={icon} color={color} /></div>}
      {title && <div className="display" style={{ fontSize: 17, fontWeight: 600, color: C.text, marginBottom: 6 }}>{title}</div>}
      {text && <div style={{ fontSize: 14, color: C.muted, lineHeight: 1.5, maxWidth: 300, margin: "0 auto" }}>{text}</div>}
      {action && <div style={{ marginTop: 16, display: "flex", justifyContent: "center" }}>{action}</div>}
    </div>
  );
}

/**
 * Illustrazione degli stati vuoti, nello stile "Orbita": l'icona al centro come un pianeta,
 * due orbite inclinate e qualche piccolo satellite nei colori dell'app. Statica di proposito.
 */
function Orbita({ icon: Icon, color = C.purple }) {
  const satelliti = [
    { cx: 22, cy: 58, r: 5, c: "var(--c-sky)" },
    { cx: 132, cy: 40, r: 4, c: "var(--c-amber)" },
    { cx: 120, cy: 104, r: 6, c: "var(--c-green)" },
    { cx: 40, cy: 112, r: 3, c: "var(--c-fuchsia)" },
  ];
  return (
    <span aria-hidden="true" style={{ position: "relative", width: 154, height: 140, display: "inline-block" }}>
      <svg width="154" height="140" viewBox="0 0 154 140" style={{ position: "absolute", inset: 0 }}>
        <ellipse cx="77" cy="72" rx="68" ry="26" fill="none" stroke={color} strokeOpacity="0.28" strokeWidth="1.5" transform="rotate(-18 77 72)" />
        <ellipse cx="77" cy="72" rx="58" ry="20" fill="none" stroke="var(--border-c)" strokeWidth="1.2" strokeDasharray="3 5" transform="rotate(24 77 72)" />
        <circle cx="77" cy="72" r="40" fill={color} fillOpacity="0.07" />
        {satelliti.map((s, i) => <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill={s.c} fillOpacity="0.85" />)}
        <circle cx="77" cy="72" r="31" fill="var(--panel)" />
      </svg>
      <span style={{ position: "absolute", left: "50%", top: "51%", transform: "translate(-50%, -50%)" }}>
        <IconBubble icon={Icon} color={color} size={60} />
      </span>
    </span>
  );
}

/** Titolo di sezione con azione opzionale a destra (es. "Vedi tutte"). */
export function SectionHeader({ title, color = C.purple, action, onAction, style }) {
  return (
    <div className="flex items-center justify-between" style={{ margin: "28px 0 12px", gap: 12, ...style }}>
      <div className="flex items-center gap-2.5" style={{ minWidth: 0 }}>
        <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 9999, backgroundColor: color, boxShadow: `0 0 0 4px ${tint(color, 0.18)}`, flexShrink: 0 }} />
        <h2 className="truncate" style={{ margin: 0, color: C.text, fontSize: 16, fontWeight: 600 }}>{title}</h2>
      </div>
      {action && (
        <button type="button" onClick={onAction} style={{ minHeight: 40, padding: "0 4px", background: "none", border: "none", color: C.purple, fontSize: 14, fontWeight: 700, flexShrink: 0 }}>
          {action}
        </button>
      )}
    </div>
  );
}

/** Intestazione di pagina: titolo grande + sottotitolo + azione. */
export function PageTitle({ title, subtitle, action }) {
  return (
    <div className="flex items-end justify-between" style={{ gap: 12, marginBottom: 18 }}>
      <div style={{ minWidth: 0 }}>
        {subtitle && <div style={{ fontSize: 14, color: C.muted, fontWeight: 500 }}>{subtitle}</div>}
        <h1 style={{ fontSize: 26, fontWeight: 700, margin: "2px 0 0", lineHeight: 1.15 }}>{title}</h1>
      </div>
      {action}
    </div>
  );
}

/** Messaggio in evidenza dentro una schermata (avviso, conferma, info). */
export function Notice({ tone = "info", icon: Icon, children, action }) {
  const col = tone === "danger" ? C.red : tone === "warning" ? C.amber : tone === "ok" ? C.green : C.sky;
  return (
    <div className="flex items-center" style={{ gap: 12, padding: "12px 14px", borderRadius: 18, backgroundColor: tint(col, 0.12), border: `1px solid ${tint(col, 0.35)}`, marginBottom: 16 }}>
      {Icon && <Icon size={20} style={{ color: col, flexShrink: 0 }} />}
      <div style={{ flex: 1, fontSize: 14, color: C.text, lineHeight: 1.45 }}>{children}</div>
      {action}
    </div>
  );
}

/** Pallino con l'iniziale di una persona, nel suo colore. */
export function Avatar({ name, color = C.purple, size = 32 }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: 9999, backgroundColor: color, color: C.onFill, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: Math.round(size * 0.42), fontWeight: 800, flexShrink: 0 }}>
      {(name || "?").trim()[0]?.toUpperCase()}
    </span>
  );
}

/**
 * Carosello a scorrimento laterale (scroll-snap nativo, niente librerie).
 * Ogni figlio è una "scheda" larga quasi tutto lo schermo: si vede l'inizio della successiva,
 * così è chiaro che si può scorrere. Sotto, i puntini (toccabili) dicono dove sei.
 *
 * @param titoli  nomi delle schede, per i puntini e per i lettori di schermo
 */
export function Carousel({ children, titoli = [], label, style, larghezza = "88%", iniziale = 0, onCambio, nascondiPuntini }) {
  const ref = React.useRef(null);
  const slides = React.Children.toArray(children).filter(Boolean);
  const [attiva, setAttiva] = React.useState(iniziale);

  // Posizione iniziale (es. l'ultimo mese) senza animazione.
  React.useLayoutEffect(() => {
    const el = ref.current;
    const target = el?.children[iniziale];
    if (el && target && iniziale > 0) el.scrollLeft = target.offsetLeft - el.children[0].offsetLeft;
  }, []); // eslint-disable-line

  React.useEffect(() => { onCambio?.(attiva); }, [attiva]); // eslint-disable-line

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      const w = el.firstChild?.getBoundingClientRect().width || el.clientWidth;
      setAttiva(Math.max(0, Math.min(slides.length - 1, Math.round(el.scrollLeft / (w + 10)))));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [slides.length]);

  const vaiA = React.useCallback((i) => {
    const el = ref.current;
    const target = el?.children[i];
    if (target) el.scrollTo({ left: target.offsetLeft - el.children[0].offsetLeft, behavior: "smooth" });
  }, []);

  return (
    <section aria-roledescription="carosello" aria-label={label} style={{ marginBottom: 12, ...style }}>
      <div ref={ref} className="fam-carousel" tabIndex={0}
        onKeyDown={(e) => { if (e.key === "ArrowRight") vaiA(Math.min(attiva + 1, slides.length - 1)); if (e.key === "ArrowLeft") vaiA(Math.max(attiva - 1, 0)); }}
        style={{ display: "flex", gap: 10, overflowX: "auto", scrollSnapType: "x mandatory", scrollbarWidth: "none", margin: "0 -16px", padding: "0 16px", scrollPaddingLeft: 16, outline: "none" }}>
        {slides.map((s, i) => (
          <div key={i} role="group" aria-roledescription="scheda" aria-label={`${titoli[i] || `Scheda ${i + 1}`}, ${i + 1} di ${slides.length}`}
            style={{ flex: `0 0 ${slides.length === 1 ? "100%" : larghezza}`, scrollSnapAlign: "start", minWidth: 0, display: "flex" }}>
            <div style={{ flex: 1, minWidth: 0 }}>{s}</div>
          </div>
        ))}
      </div>
      {slides.length > 1 && !nascondiPuntini && (
        <div className="flex items-center justify-center" style={{ gap: 4, marginTop: 8 }}>
          {slides.map((_, i) => (
            <button key={i} type="button" onClick={() => vaiA(i)} aria-label={`Vai a: ${titoli[i] || `scheda ${i + 1}`}`} aria-current={i === attiva}
              style={{ minWidth: 24, height: 24, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
              <span style={{ width: i === attiva ? 18 : 6, height: 6, borderRadius: 9999, backgroundColor: i === attiva ? C.purple : C.border, transition: "width 0.2s" }} />
            </button>
          ))}
          {titoli[attiva] && <span style={{ fontSize: 12, color: C.muted, marginLeft: 6 }}>{titoli[attiva]}</span>}
        </div>
      )}
    </section>
  );
}

/** Scheda standard dentro un carosello: stessa altezza per tutte, titolo in alto. */
export function Slide({ titolo, azione, onAzione, children, accento, style }) {
  return (
    <div style={{ height: "100%", boxSizing: "border-box", borderRadius: 26, padding: 18, backgroundColor: C.panel, border: `1px solid ${C.border}`, boxShadow: "var(--shadow-card)",
      backgroundImage: accento ? `radial-gradient(130% 100% at 0% 0%, ${tint(accento, 0.16)}, transparent 60%)` : undefined, ...style }}>
      {(titolo || azione) && (
        <div className="flex items-center justify-between" style={{ gap: 8, marginBottom: 6 }}>
          <span style={{ fontSize: 14, color: C.muted, fontWeight: 700 }}>{titolo}</span>
          {azione && (
            <button type="button" onClick={onAzione} className="flex items-center gap-0.5" style={{ minHeight: 32, background: "none", border: "none", color: C.purple, fontSize: 13, fontWeight: 700, padding: 0 }}>
              {azione}<ChevronRight size={15} />
            </button>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

