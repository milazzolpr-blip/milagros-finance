import React, { useMemo, useState } from "react";
import { ChevronDown, Pencil } from "lucide-react";
import { C, euroPlain, tint } from "../theme";
import { Importo, Hint, Button, TextInput, useScrub } from "./ds";
import { dataBreve } from "../lib/date";
import { rilevaRicorrenti } from "../lib/radar";
import { entrateAttese, spesaGiornaliera, previsione30, usciteAttese } from "../lib/previsione30";
import { saldoAttuale } from "../lib/prospettive";

const chiaveSaldo = (ws) => `quadra-saldo-conto-${ws}`;
const leggiSaldo = (ws) => { try { return JSON.parse(localStorage.getItem(chiaveSaldo(ws)) || "null"); } catch { return null; } };
// "oggi", "ieri" oppure "il 3 dic".
const quando = (d, oggi) => { const b = dataBreve(d, oggi); return /^(oggi|ieri|domani)$/i.test(b) ? b.toLowerCase() : `il ${b.toLowerCase()}`; };
const tondo = (n) => `${n < 0 ? "−" : ""}${Math.round(Math.abs(n)).toLocaleString("it-IT")} €`;

/**
 * Prossimi 30 giorni: il saldo giorno per giorno, il giorno più stretto e i movimenti attesi
 * (entrate fisse, abbonamenti, scadenze), più la spesa di tutti i giorni distribuita.
 * Il saldo di partenza è quello registrato in Quadra; si può correggere con quello vero del conto.
 */
export default function Prossimi30({ workspaceId, tx, scadenze, fisse, oggi }) {
  const [saldoConto, setSaldoConto] = useState(() => leggiSaldo(workspaceId)); // { valore, data }
  const [correggi, setCorreggi] = useState(false);
  const [valore, setValore] = useState("");
  const [tutti, setTutti] = useState(false);

  const calcolo = useMemo(() => {
    const ricorrenti = rilevaRicorrenti(tx, oggi);
    const chiavi = new Set(ricorrenti.filter((r) => r.attivo).map((r) => r.chiave));
    const eventi = [...entrateAttese(tx, oggi, fisse), ...usciteAttese(ricorrenti, scadenze, oggi)].sort((a, b) => a.data.localeCompare(b.data));
    const spesaAlGiorno = spesaGiornaliera(tx, oggi, chiavi);
    // Saldo di partenza: quello del conto se l'avete inserito (più i movimenti registrati dopo), altrimenti quello di Quadra.
    const partenza = saldoConto
      ? saldoConto.valore + tx.filter((t) => t.date > saldoConto.data && t.date <= oggi).reduce((s, t) => s + (t.tipo === "entrata" ? Number(t.importo) : -Number(t.importo)), 0)
      : saldoAttuale(tx);
    return { eventi, spesaAlGiorno, prev: previsione30(Math.round(partenza * 100) / 100, oggi, { eventi, spesaAlGiorno }) };
  }, [tx, scadenze, fisse, oggi, saldoConto]);

  const { prev, eventi, spesaAlGiorno } = calcolo;
  const salvaSaldo = () => {
    const v = parseFloat(String(valore).replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(v)) return;
    const s = { valore: v, data: oggi };
    try { localStorage.setItem(chiaveSaldo(workspaceId), JSON.stringify(s)); } catch { /* resta per questa sessione */ }
    setSaldoConto(s); setCorreggi(false); setValore("");
  };
  const togliSaldo = () => { try { localStorage.removeItem(chiaveSaldo(workspaceId)); } catch { /* niente */ } setSaldoConto(null); };

  const stretto = prev.minimo;
  const sottoZero = stretto.saldo < 0;
  const visibili = tutti ? eventi : eventi.slice(0, 6);

  return (
    <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 26, padding: 18, boxShadow: "var(--shadow-card)", marginBottom: 22,
      backgroundImage: `radial-gradient(130% 100% at 0% 0%, ${tint(sottoZero ? C.red : C.sky, 0.14)}, transparent 60%)` }}>
      <div style={{ fontSize: 14, color: C.muted, fontWeight: 700 }}>Prossimi 30 giorni · il giorno più stretto</div>
      <div className="flex items-baseline" style={{ gap: 10, margin: "4px 0 2px", flexWrap: "wrap" }}>
        <Importo valore={stretto.saldo} size={32} color={sottoZero ? C.red : C.text} />
        <span style={{ fontSize: 15, fontWeight: 700, color: C.muted }}>{stretto.data === oggi ? "oggi" : dataBreve(stretto.data).toLowerCase()}</span>
      </div>
      <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.45 }}>
        {sottoZero ? "Il saldo andrebbe sotto zero: conviene spostare una spesa o anticipare un'entrata." : `A fine periodo circa ${tondo(prev.finale)}. Spesa di tutti i giorni stimata ${euroPlain(spesaAlGiorno)} al giorno.`}
      </div>

      <Grafico giorni={prev.giorni} stretto={stretto} />

      {eventi.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.muted, marginBottom: 4 }}>Movimenti attesi</div>
          {visibili.map((e, i) => (
            <div key={i} className="flex items-center justify-between" style={{ gap: 10, padding: "7px 0", borderTop: i ? `1px solid ${C.border}` : "none", fontSize: 14 }}>
              <span style={{ width: 64, color: C.muted, fontSize: 13, flexShrink: 0 }}>{dataBreve(e.data)}</span>
              <span className="truncate" style={{ flex: 1, minWidth: 0 }}>{e.voce}{e.fonte === "scadenza" ? <span style={{ color: C.muted }}> · scadenza</span> : e.fonte === "ricorrente" ? <span style={{ color: C.muted }}> · ricorrente</span> : null}</span>
              <span style={{ fontWeight: 700, color: e.tipo === "entrata" ? C.green : C.text, flexShrink: 0 }}>{e.tipo === "entrata" ? "+" : "−"}{euroPlain(e.importo)}</span>
            </div>
          ))}
          {eventi.length > 6 && (
            <button type="button" onClick={() => setTutti((v) => !v)} className="flex items-center gap-1" style={{ background: "none", border: "none", color: C.purple, fontWeight: 700, fontSize: 13, padding: "6px 0" }}>
              {tutti ? "Mostra meno" : `Tutti i ${eventi.length} movimenti`} <ChevronDown size={14} style={{ transform: tutti ? "rotate(180deg)" : "none" }} />
            </button>
          )}
        </div>
      )}

      <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.border}` }}>
        {!correggi ? (
          <div className="flex items-center justify-between" style={{ gap: 8, flexWrap: "wrap" }}>
            <Hint>{saldoConto ? `Parte dal saldo del conto che avete inserito ${quando(saldoConto.data, oggi)} (${euroPlain(saldoConto.valore)}), più i movimenti registrati dopo.` : "Parte dal saldo registrato in Quadra."}</Hint>
            <div className="flex" style={{ gap: 6 }}>
              <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setCorreggi(true)}>{saldoConto ? "Aggiorna" : "Usa il saldo del conto"}</Button>
              {saldoConto && <Button size="sm" variant="ghost" onClick={togliSaldo}>Togli</Button>}
            </div>
          </div>
        ) : (
          <div className="flex items-center" style={{ gap: 8 }}>
            <TextInput value={valore} onChange={(e) => setValore(e.target.value)} placeholder="Saldo di oggi sul conto, es. 2.340,50" inputMode="decimal" aria-label="Saldo di oggi sul conto" autoFocus />
            <Button size="sm" variant="primary" onClick={salvaSaldo}>Salva</Button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Il saldo giorno per giorno: tocca o trascina per leggere un giorno; il pallino rosso è il giorno più stretto. */
function Grafico({ giorni, stretto, h = 120 }) {
  const { sel, props } = useScrub(giorni.length, { modo: "punti", iniziale: giorni.findIndex((g) => g.data === stretto.data) });
  const w = 300;
  const valori = giorni.map((g) => g.saldo);
  // Scala sui valori veri: lo zero entra solo se il saldo ci arriva vicino, altrimenti le oscillazioni sparirebbero.
  let min = Math.min(...valori), max = Math.max(...valori);
  if (min < (max - min) * 0.5) min = Math.min(0, min);
  const pad = (max - min) * 0.1 || 10;
  const y = (v) => h - 6 - ((v - (min - pad)) / (max + pad - (min - pad))) * (h - 12);
  const x = (i) => (i / (giorni.length - 1)) * w;
  const linea = giorni.map((g, i) => `${x(i).toFixed(1)},${y(g.saldo).toFixed(1)}`).join(" ");
  const iMin = giorni.findIndex((g) => g.data === stretto.data);
  const d = sel != null ? giorni[sel] : null;
  return (
    <div style={{ marginTop: 14 }}>
      {d && (
        <div aria-live="polite" className="flex items-baseline justify-between" style={{ fontSize: 13, color: C.muted, marginBottom: 4, gap: 8 }}>
          <span>{dataBreve(d.data)}{d.eventi.length ? ` · ${d.eventi.map((e) => e.voce).join(", ")}` : ""}</span>
          <strong style={{ color: d.saldo < 0 ? C.red : C.text, flexShrink: 0 }}>{tondo(d.saldo)}</strong>
        </div>
      )}
      <div {...props} role="group" aria-label="Saldo previsto giorno per giorno: tocca o trascina per leggere un giorno" style={{ ...props.style, position: "relative", height: h }}>
        <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" aria-hidden="true" style={{ display: "block" }}>
          {min < 0 && <line x1="0" x2={w} y1={y(0)} y2={y(0)} stroke="var(--c-red)" strokeOpacity="0.6" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
          <polyline points={linea} fill="none" stroke="var(--c-sky)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {iMin >= 0 && <span aria-hidden="true" style={{ position: "absolute", left: `${(iMin / (giorni.length - 1)) * 100}%`, top: y(stretto.saldo), width: 10, height: 10, borderRadius: 9999, backgroundColor: stretto.saldo < 0 ? C.red : C.amber, transform: "translate(-50%, -50%)" }} />}
        {d && <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: `${(sel / (giorni.length - 1)) * 100}%`, width: 1, backgroundColor: C.muted, opacity: 0.5 }} />}
      </div>
      <div className="flex justify-between" style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
        <span>Oggi</span><span>{dataBreve(giorni.at(-1).data)}</span>
      </div>
    </div>
  );
}
