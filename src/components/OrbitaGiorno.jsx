import React from "react";
import { C, euroPlain, tint } from "../theme";

const MIN_GIORNO = 1440;
const toMin = (hhmm) => {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

/**
 * Il quadrante della giornata (tema Orbita).
 * - Anello esterno: le 24 ore. Ogni impegno con un orario è un arco colorato (turni dall'inizio alla fine,
 *   gli altri un'ora). Il puntino indica l'ora attuale. Mezzanotte in alto, mezzogiorno in basso.
 * - Anello interno: quanto del budget del mese è già stato speso.
 * - Al centro: quanto si può spendere al giorno fino a fine mese (tocco = apre Finanza).
 */
export default function OrbitaGiorno({ impegni = [], capacita, onCentro, adesso = new Date() }) {
  const size = 310; // margine attorno agli anelli per le etichette delle ore
  const cx = size / 2;
  // Gli archi partono vuoti e si "disegnano" una volta all'apertura (transizione su stroke-dasharray).
  const [disegnato, setDisegnato] = React.useState(false);
  React.useEffect(() => {
    const t = setTimeout(() => setDisegnato(true), 60);
    return () => clearTimeout(t);
  }, []);
  const rEst = 122;
  const rInt = 98;
  const minAdesso = adesso.getHours() * 60 + adesso.getMinutes();
  const angAdesso = (minAdesso / MIN_GIORNO) * 2 * Math.PI - Math.PI / 2;

  const archi = impegni
    .map((it) => {
      const inizio = toMin(it.ora);
      if (inizio == null) return null;
      let fine = toMin(it.oraFine);
      if (fine == null || fine <= inizio) fine = Math.min(inizio + 60, MIN_GIORNO);
      return { ...it, inizio, durata: Math.max(fine - inizio, 20) };
    })
    .filter(Boolean);

  const circInt = 2 * Math.PI * rInt;
  const pct = capacita ? capacita.pctSpeso : 0;
  const coloreBudget = !capacita ? C.muted : capacita.perGiornoDaQui < 0 ? C.red : pct > 0.85 ? C.amber : C.green;
  const centroCliccabile = capacita && onCentro;

  return (
    <div>
      <div style={{ position: "relative", width: size, maxWidth: "100%", aspectRatio: "1", margin: "0 auto 4px" }}>
      <svg viewBox={`0 0 ${size} ${size}`} width="100%" height="100%" role="img"
        aria-label={`Giornata: ${archi.length} impegni con orario${capacita ? `; puoi spendere ${euroPlain(Math.max(0, capacita.perGiornoDaQui))} al giorno` : ""}`}>
        {/* tacche delle ore: 0, 6, 12, 18 */}
        {[0, 6, 12, 18].map((h) => {
          const a = (h / 24) * 2 * Math.PI - Math.PI / 2;
          const x = cx + Math.cos(a) * (rEst + 21);
          const y = cx + Math.sin(a) * (rEst + 21);
          return <text key={h} x={x} y={y + 4} textAnchor="middle" style={{ fontSize: 11, fill: "var(--muted-c)", fontFamily: "var(--font-body)", fontWeight: 600 }}>{h}</text>;
        })}

        {/* anello delle 24 ore */}
        <circle cx={cx} cy={cx} r={rEst} fill="none" stroke="var(--ring-track)" strokeWidth={16} />
        {archi.map((a, i) => (
          <circle key={i} cx={cx} cy={cx} r={rEst} fill="none" stroke={a.colore} strokeWidth={16} strokeLinecap="round"
            pathLength={MIN_GIORNO}
            strokeDasharray={`${disegnato ? a.durata : 0} ${MIN_GIORNO}`}
            style={{ transition: `stroke-dasharray 0.8s cubic-bezier(0.3, 0.8, 0.3, 1) ${0.1 + i * 0.08}s` }}
            transform={`rotate(${(a.inizio / MIN_GIORNO) * 360 - 90} ${cx} ${cx})`} />
        ))}
        {/* adesso */}
        <circle cx={cx + Math.cos(angAdesso) * rEst} cy={cx + Math.sin(angAdesso) * rEst} r={7} fill="var(--text-c)" stroke="var(--bg)" strokeWidth={3} />

        {/* anello del budget del mese */}
        <circle cx={cx} cy={cx} r={rInt} fill="none" stroke="var(--ring-track)" strokeWidth={7} />
        {capacita && pct > 0 && (
          <circle cx={cx} cy={cx} r={rInt} fill="none" stroke={coloreBudget} strokeWidth={7} strokeLinecap="round"
            strokeDasharray={`${disegnato ? pct * circInt : 0} ${circInt}`}
            style={{ transition: "stroke-dasharray 1s cubic-bezier(0.3, 0.8, 0.3, 1) 0.2s" }}
            transform={`rotate(-90 ${cx} ${cx})`} />
        )}
      </svg>

      {/* centro */}
      <button
        onClick={centroCliccabile ? onCentro : undefined}
        disabled={!centroCliccabile}
        aria-label={centroCliccabile ? "Apri Finanza" : undefined}
        style={{
          position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)",
          width: "56%", aspectRatio: "1", borderRadius: 9999, border: "none",
          background: `radial-gradient(circle, ${tint(coloreBudget, 0.1)}, transparent 70%)`,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2,
          cursor: centroCliccabile ? "pointer" : "default", color: C.text,
        }}>
        {capacita ? (
          <>
            <span style={{ fontSize: 12, color: C.muted, fontWeight: 600 }}>{capacita.perGiornoDaQui >= 0 ? "Puoi spendere" : "Oltre il budget"}</span>
            <span className="display" style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.05, color: capacita.perGiornoDaQui >= 0 ? C.text : C.red }}>
              {euroPlain(Math.abs(capacita.perGiornoDaQui >= 0 ? capacita.perGiornoDaQui : capacita.residuoMese)).replace(",00", "")}
            </span>
            <span style={{ fontSize: 12, color: C.muted }}>{capacita.perGiornoDaQui >= 0 ? "al giorno, fino a fine mese" : "questo mese"}</span>
          </>
        ) : (
          <span className="display" style={{ fontSize: 34, fontWeight: 700 }}>
            {String(adesso.getHours()).padStart(2, "0")}:{String(adesso.getMinutes()).padStart(2, "0")}
          </span>
        )}
      </button>
      </div>

      {/* Legenda: spiega i due anelli in una riga */}
      <div className="flex items-center justify-center gap-4" style={{ fontSize: 12, color: C.muted, marginBottom: 14, flexWrap: "wrap" }}>
        <span className="flex items-center gap-1.5">
          <span style={{ width: 14, height: 6, borderRadius: 9999, backgroundColor: C.sky }} />
          Impegni di oggi
        </span>
        {capacita && (
          <span className="flex items-center gap-1.5">
            <span style={{ width: 14, height: 6, borderRadius: 9999, backgroundColor: coloreBudget }} />
            {Math.round(pct * 100)}% del budget del mese usato
          </span>
        )}
      </div>
    </div>
  );
}
