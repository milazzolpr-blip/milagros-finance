import React from "react";
import { C, euroPlain, meseLabelFull } from "../theme";
import { useScrub, Importo } from "./ds";

/**
 * Entrate e uscite degli ultimi mesi, a colonne. Tocca o trascina il dito sul grafico
 * per leggere i numeri di un mese; di partenza è selezionato l'ultimo (quello in corso).
 * mesi: [{ mese: "2026-12", entrate, uscite }]
 */
export default function GraficoMesi({ mesi, altezza = 110, inCorso }) {
  const { sel, props } = useScrub(mesi.length, { iniziale: mesi.length ? mesi.length - 1 : null });
  const max = Math.max(1, ...mesi.map((m) => Math.max(m.entrate, m.uscite)));
  const m = sel != null ? mesi[sel] : null;
  const saldo = m ? m.entrate - m.uscite : 0;

  return (
    <div>
      {m && (
        <div aria-live="polite" style={{ marginBottom: 8 }}>
          <div style={{ fontSize: 13, color: C.muted, fontWeight: 600 }}>
            {meseLabelFull(m.mese)}{m.mese === inCorso ? " · in corso" : ""}
          </div>
          <div className="flex items-baseline justify-between" style={{ gap: 8 }}>
            <Importo valore={saldo} segno="piu-meno" size={24} color={saldo >= 0 ? C.green : C.red} />
            <span style={{ fontSize: 12, color: C.muted, textAlign: "right", lineHeight: 1.35 }}>
              <span style={{ color: C.green, fontWeight: 700 }}>+{euroPlain(m.entrate)}</span><br />
              <span style={{ color: C.red, fontWeight: 700 }}>−{euroPlain(m.uscite)}</span>
            </span>
          </div>
        </div>
      )}
      <div {...props} role="group" aria-label="Entrate e uscite per mese: tocca una colonna per leggerne i numeri"
        className="flex items-end" style={{ ...props.style, gap: 8, height: altezza, padding: "4px 0" }}>
        {mesi.map((x, i) => {
          const attivo = sel === i;
          return (
            <div key={x.mese} className="flex items-end" style={{ flex: 1, gap: 2, height: "100%", opacity: sel == null || attivo ? 1 : 0.4, transition: "opacity 0.15s ease" }}>
              <div style={{ flex: 1, height: `${(x.entrate / max) * 100}%`, minHeight: 2, borderRadius: 6, backgroundColor: C.green, transition: "height 0.5s ease" }} />
              <div style={{ flex: 1, height: `${(x.uscite / max) * 100}%`, minHeight: 2, borderRadius: 6, backgroundColor: C.red, transition: "height 0.5s ease" }} />
            </div>
          );
        })}
      </div>
      <div className="flex" style={{ gap: 8, marginTop: 6 }}>
        {mesi.map((x, i) => (
          <span key={x.mese} style={{ flex: 1, textAlign: "center", fontSize: 11, color: sel === i ? C.text : C.muted, fontWeight: sel === i ? 700 : 500 }}>
            {meseLabelFull(x.mese).slice(0, 3)}
          </span>
        ))}
      </div>
    </div>
  );
}
