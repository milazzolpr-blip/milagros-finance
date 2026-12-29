import React, { useMemo, useState } from "react";
import { C, euroPlain, meseLabelFull, tint } from "../theme";
import { Importo, Hint, useScrub } from "./ds";
import { mesiPesanti } from "../lib/mesiPesanti";
import ElencoMovimentiSheet from "./ElencoMovimentiSheet";

const tondo = (n) => `${Math.round(Math.abs(n)).toLocaleString("it-IT")} €`;

/**
 * Mesi pesanti: quali mesi dell'anno costano di più di solito, per cosa, e quanto mettere da parte.
 * Tocca una colonna per leggere un mese; tocca un anno per vedere i movimenti di quel mese.
 */
export default function MesiPesanti({ workspace, tx, oggi, readOnly, onCambiata }) {
  const r = useMemo(() => mesiPesanti(tx, oggi), [tx, oggi]);
  const [aperto, setAperto] = useState(null); // "YYYY-MM"
  const iniziale = r ? (r.prossimo ? r.prossimo.n - 1 : Number(oggi.slice(5, 7)) - 1) : null;
  const { sel, props } = useScrub(12, { iniziale });

  const cornice = { backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: 18 };
  if (!r) {
    return (
      <div style={cornice}>
        <Hint>Serve almeno un anno intero di spese registrate per confrontare i mesi tra loro. Continuate così: si accenderà da solo.</Hint>
      </div>
    );
  }

  const m = r.mesi[sel ?? iniziale];
  const max = Math.max(...r.mesi.map((x) => x.media));
  const p = r.prossimo;

  return (
    <div style={cornice}>
      {p ? (
        <>
          <div style={{ fontSize: 14, color: C.muted, fontWeight: 700 }}>Per arrivare pronti ai mesi pesanti, mettete da parte</div>
          <div className="flex items-baseline" style={{ gap: 8, margin: "4px 0 6px" }}>
            <Importo valore={Math.round(r.alMese)} senzaZeri size={30} />
            <span style={{ fontSize: 15, fontWeight: 700, color: C.muted }}>al mese</span>
          </div>
          <div style={{ fontSize: 14, color: C.muted, lineHeight: 1.5 }}>
            Il prossimo è <strong style={{ color: C.text }}>{meseLabelFull(p.quando).toLowerCase()}</strong>
            {p.traMesi === 1 ? ", il mese prossimo" : `, tra ${p.traMesi} mesi`}: di solito costa <strong style={{ color: C.text }}>{tondo(p.differenza)}</strong> più di un mese normale.
          </div>
        </>
      ) : (
        <div style={{ fontSize: 15, lineHeight: 1.5 }}>Nessun mese pesa molto più degli altri: spendete in modo regolare tutto l'anno.</div>
      )}

      <div {...props} role="group" aria-label="Spesa media per mese dell'anno: tocca una colonna per leggerla"
        style={{ ...props.style, position: "relative", display: "flex", alignItems: "flex-end", gap: 5, height: 110, marginTop: 18 }}>
        {r.mesi.map((x, i) => (
          <div key={x.n} style={{ flex: 1, height: `${(x.media / max) * 100}%`, minHeight: 2, borderRadius: 6, backgroundColor: x.pesante ? C.amber : C.slate,
            opacity: sel === i ? 1 : 0.45, transition: "opacity 0.15s ease" }} />
        ))}
        <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: `${(r.normale / max) * 100}%`, borderTop: `1.5px dashed ${C.muted}` }} />
      </div>
      <div className="flex" aria-hidden="true" style={{ gap: 5, marginTop: 6 }}>
        {r.mesi.map((x, i) => (
          <span key={x.n} style={{ flex: 1, textAlign: "center", fontSize: 11, color: sel === i ? C.text : C.muted, fontWeight: sel === i ? 800 : 500 }}>{x.nome[0]}</span>
        ))}
      </div>
      <Hint style={{ marginTop: 6, fontSize: 12 }}>La linea tratteggiata è il mese normale: {tondo(r.normale)}.</Hint>

      <div aria-live="polite" style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.border}` }}>
        <div className="flex items-baseline justify-between" style={{ gap: 8 }}>
          <span style={{ fontSize: 16, fontWeight: 800 }}>{m.nome}</span>
          <span style={{ fontSize: 15, fontWeight: 700 }}>{tondo(m.media)} <span style={{ color: m.pesante ? C.amber : C.muted, fontSize: 13 }}>
            {Math.abs(m.differenza) < 1 ? "nella norma" : `${m.differenza > 0 ? "+" : "−"}${tondo(m.differenza)}`}</span></span>
        </div>
        {m.pesante && (
          <div style={{ fontSize: 13, color: C.muted, marginTop: 4, lineHeight: 1.5 }}>
            {m.costante ? "Sopra il normale ogni anno." : m.anni.length > 1 ? "Non tutti gli anni: potrebbe essere stato un caso." : "Visto un anno solo: è un'indicazione, non un'abitudine."}
            {m.cause.length > 0 && <> Pesano di più: {m.cause.map((c) => `${c.categoria} (+${tondo(c.inPiu)})`).join(", ")}.</>}
          </div>
        )}
        <div className="flex flex-wrap" style={{ gap: 8, marginTop: 10 }}>
          {m.anni.map((a) => (
            <button key={a.mese} type="button" onClick={() => setAperto(a.mese)} aria-label={`${meseLabelFull(a.mese)}: ${euroPlain(a.totale)}, vedi i movimenti`}
              style={{ minHeight: 44, padding: "0 14px", borderRadius: 9999, fontSize: 14, fontWeight: 600, color: C.text, backgroundColor: C.panel2, border: `1px solid ${C.border}` }}>
              <span style={{ color: C.muted }}>{a.anno}</span> {tondo(a.totale)}
            </button>
          ))}
        </div>
      </div>

      {r.pesanti.length > 1 && (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.border}` }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.muted, marginBottom: 6 }}>Nei prossimi 12 mesi</div>
          {r.pesanti.map((x) => (
            <div key={x.n} className="flex items-center justify-between" style={{ gap: 10, padding: "6px 0", fontSize: 14 }}>
              <span>{meseLabelFull(x.quando)}{x.costante && <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 700, color: C.amber, backgroundColor: tint(C.amber, 0.14), padding: "2px 8px", borderRadius: 9999 }}>ogni anno</span>}</span>
              <strong>+{tondo(x.differenza)}</strong>
            </div>
          ))}
        </div>
      )}
      {r.anniMinimi < 2 && <Hint style={{ marginTop: 10 }}>Alcuni mesi li abbiamo visti una volta sola: con due anni completi il quadro sarà più affidabile.</Hint>}

      {aperto && (
        <ElencoMovimentiSheet workspace={workspace} titolo={meseLabelFull(aperto)} readOnly={readOnly}
          movimenti={tx.filter((t) => t.tipo === "uscita" && t.date?.startsWith(aperto))}
          onClose={() => setAperto(null)} onCambiata={onCambiata} />
      )}
    </div>
  );
}
