import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, TrendingUp, TrendingDown, PiggyBank, Trophy } from "lucide-react";
import { C, euroPlain, meseLabelFull, todayLocal } from "../theme";
import { Sheet } from "./ui";
import { supabase } from "../lib/supabase";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { addMonthsToMonth, currentMonthLocal } from "../lib/date";
import { calcolaRiepilogo } from "../lib/riepilogoMese";

function Titoletto({ children }) {
  return <div style={{ fontSize: 12, letterSpacing: "0.06em", color: C.muted, fontWeight: 700, margin: "18px 0 8px" }} className="uppercase">{children}</div>;
}

function Box({ children, style }) {
  return <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: 14, ...style }}>{children}</div>;
}

function Riga({ sinistra, destra, colore }) {
  return (
    <div className="flex items-center justify-between" style={{ padding: "6px 0", fontSize: 14 }}>
      <span style={{ color: C.text, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sinistra}</span>
      <span style={{ color: colore || C.text, fontFamily: "var(--font-num)", flexShrink: 0, marginLeft: 8 }}>{destra}</span>
    </div>
  );
}

const segno = (n) => (n > 0 ? "+" : n < 0 ? "−" : "");

/**
 * Riepilogo di un mese da guardare insieme: quanto è entrato e uscito, quanto avete
 * risparmiato, cosa è cresciuto rispetto al mese prima, com'è andata coi budget.
 */
export default function RiepilogoMeseSheet({ workspace, meseIniziale, onClose }) {
  const [mese, setMese] = useState(meseIniziale || currentMonthLocal());
  const [r, setR] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errore, setErrore] = useState("");
  const meseCorrente = currentMonthLocal();

  useEffect(() => {
    let annullato = false;
    setLoading(true);
    setErrore("");
    Promise.all([
      fetchAllTransactions(workspace.id, { mese }),
      fetchAllTransactions(workspace.id, { mese: addMonthsToMonth(mese, -1) }),
      supabase.from("category_mappings").select("macro_categoria, monthly_limit").eq("workspace_id", workspace.id).not("monthly_limit", "is", null),
      supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
    ]).then(([tx, txPrec, { data: cats }, { data: mem }]) => {
      if (annullato) return;
      const limiti = {};
      (cats || []).forEach((c) => { limiti[c.macro_categoria] = Math.max(limiti[c.macro_categoria] || 0, Number(c.monthly_limit)); });
      setR(calcolaRiepilogo({ mese, tx, txPrec, limiti, members: mem || [], oggi: todayLocal() }));
      setLoading(false);
    }).catch((e) => {
      if (annullato) return;
      setErrore("Non riesco a caricare il riepilogo: " + e.message);
      setLoading(false);
    });
    return () => { annullato = true; };
  }, [workspace.id, mese]);

  const mesePrecLabel = meseLabelFull(addMonthsToMonth(mese, -1)).split(" ")[0].toLowerCase();

  return (
    <Sheet onClose={onClose} title="Riepilogo del mese" zIndex={57}>
      <div className="flex items-center justify-between" style={{ marginBottom: 6 }}>
        <button onClick={() => setMese(addMonthsToMonth(mese, -1))} aria-label="Mese precedente"
          style={{ width: 40, height: 40, borderRadius: 9999, backgroundColor: C.panel, border: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <ChevronLeft size={18} style={{ color: C.muted }} />
        </button>
        <div style={{ textAlign: "center" }}>
          <div className="font-bold" style={{ fontSize: 20, color: C.text }}>{meseLabelFull(mese)}</div>
          {r?.inCorso && <div style={{ fontSize: 12, color: C.amber }}>In corso · giorno {r.giorniTrascorsi} di {r.giorniMese}</div>}
        </div>
        <button onClick={() => setMese(addMonthsToMonth(mese, 1))} disabled={mese >= meseCorrente} aria-label="Mese successivo"
          style={{ width: 40, height: 40, borderRadius: 9999, backgroundColor: C.panel, border: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "center", opacity: mese >= meseCorrente ? 0.3 : 1 }}>
          <ChevronRight size={18} style={{ color: C.muted }} />
        </button>
      </div>

      {loading && <div style={{ color: C.muted, fontSize: 14, textAlign: "center", padding: "40px 0" }}>Caricamento...</div>}
      {errore && <div style={{ color: C.red, fontSize: 14, padding: "20px 0" }}>{errore}</div>}

      {!loading && r && r.numTransazioni === 0 && (
        <div style={{ color: C.muted, fontSize: 14, textAlign: "center", padding: "40px 0" }}>Nessuna transazione in questo mese.</div>
      )}

      {!loading && r && r.numTransazioni > 0 && (
        <>
          {/* Il numero principale: quanto è rimasto */}
          <Box style={{ textAlign: "center", marginTop: 8, borderColor: r.risparmio >= 0 ? "rgba(61,220,151,0.35)" : "rgba(251,113,133,0.35)" }}>
            <div className="flex items-center justify-center gap-1.5" style={{ fontSize: 13, color: C.muted }}>
              <PiggyBank size={15} /> {r.risparmio >= 0 ? (r.inCorso ? "Messi da parte finora" : "Messi da parte") : "Speso più di quanto entrato"}
            </div>
            <div className="font-bold" style={{ fontSize: 32, fontFamily: "var(--font-num)", color: r.risparmio >= 0 ? C.green : C.red, margin: "4px 0" }}>
              {euroPlain(Math.abs(r.risparmio))}
            </div>
            {r.tassoRisparmio != null && r.risparmio >= 0 && (
              <div style={{ fontSize: 13, color: C.muted }}>il {Math.round(r.tassoRisparmio)}% di quello che è entrato</div>
            )}
            {!r.inCorso && r.entratePrec + r.spesoPrec > 0 && (
              <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
                A {mesePrecLabel}: {r.risparmioPrec >= 0 ? "" : "−"}{euroPlain(Math.abs(r.risparmioPrec))}
              </div>
            )}
          </Box>

          <div className="flex gap-2" style={{ marginTop: 8 }}>
            <Box style={{ flex: 1, padding: 12 }}>
              <div style={{ fontSize: 12, color: C.muted }}>Entrate</div>
              <div className="font-semibold" style={{ fontSize: 16, color: C.green, fontFamily: "var(--font-num)" }}>{euroPlain(r.entrate)}</div>
            </Box>
            <Box style={{ flex: 1, padding: 12 }}>
              <div style={{ fontSize: 12, color: C.muted }}>Uscite</div>
              <div className="font-semibold" style={{ fontSize: 16, color: C.red, fontFamily: "var(--font-num)" }}>{euroPlain(r.speso)}</div>
              {r.deltaSpeso != null && !r.inCorso && (
                <div style={{ fontSize: 12, color: r.deltaSpeso > 0 ? C.red : C.green }}>
                  {segno(Math.round(r.deltaSpeso))}{Math.abs(Math.round(r.deltaSpeso))}% su {mesePrecLabel}
                </div>
              )}
            </Box>
          </div>
          <div style={{ fontSize: 13, color: C.muted, marginTop: 8, textAlign: "center" }}>
            {r.numTransazioni} movimenti · in media {euroPlain(r.mediaGiornaliera)} al giorno
          </div>

          {(r.inAumento.length > 0 || r.inCalo.length > 0) && (
            <>
              <Titoletto>Rispetto a {mesePrecLabel}</Titoletto>
              <Box>
                {r.inAumento.map((c) => (
                  <Riga key={c.macro} sinistra={<span className="flex items-center gap-1.5"><TrendingUp size={15} style={{ color: C.red }} />{c.macro}</span>}
                    destra={`+${euroPlain(c.delta)}`} colore={C.red} />
                ))}
                {r.inCalo.map((c) => (
                  <Riga key={c.macro} sinistra={<span className="flex items-center gap-1.5"><TrendingDown size={15} style={{ color: C.green }} />{c.macro}</span>}
                    destra={`−${euroPlain(Math.abs(c.delta))}`} colore={C.green} />
                ))}
                {r.inCorso && <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>Il mese non è finito: il confronto è col mese precedente intero.</div>}
              </Box>
            </>
          )}

          <Titoletto>Dove sono andati i soldi</Titoletto>
          <Box>
            {r.categorie.filter((c) => c.importo > 0).slice(0, 6).map((c) => {
              const pct = r.speso > 0 ? (c.importo / r.speso) * 100 : 0;
              return (
                <div key={c.macro} style={{ padding: "6px 0" }}>
                  <div className="flex justify-between" style={{ fontSize: 14 }}>
                    <span style={{ color: C.text }}>{c.macro}</span>
                    <span style={{ color: C.text, fontFamily: "var(--font-num)" }}>{euroPlain(c.importo)} <span style={{ color: C.muted, fontSize: 12 }}>{Math.round(pct)}%</span></span>
                  </div>
                  <div style={{ height: 6, borderRadius: 4, backgroundColor: C.panel2, marginTop: 4 }}>
                    <div style={{ height: "100%", width: `${pct}%`, borderRadius: 4, backgroundColor: C.purple }} />
                  </div>
                </div>
              );
            })}
          </Box>

          {r.budget.length > 0 && (
            <>
              <Titoletto>Budget</Titoletto>
              <Box>
                {r.budget.map((b) => (
                  <Riga key={b.macro}
                    sinistra={b.macro}
                    destra={`${euroPlain(b.speso)} / ${euroPlain(b.limit)}`}
                    colore={b.superato ? C.red : b.pct >= 70 ? C.amber : C.green} />
                ))}
                <div style={{ fontSize: 13, color: C.muted, marginTop: 6 }}>
                  {r.budget.filter((b) => !b.superato).length} su {r.budget.length} {r.budget.length === 1 ? "categoria rispettata" : "categorie rispettate"}
                </div>
              </Box>
            </>
          )}

          {r.perPersona.length > 1 && (
            <>
              <Titoletto>Per persona</Titoletto>
              <Box>
                {r.perPersona.map((p) => (
                  <Riga key={p.id} sinistra={<span style={{ color: p.colore || C.text, fontWeight: 600 }}>{p.nome}</span>}
                    destra={<>{euroPlain(p.speso)}{p.entrate > 0 && <span style={{ color: C.green, marginLeft: 8 }}>↑{euroPlain(p.entrate)}</span>}</>} />
                ))}
              </Box>
            </>
          )}

          {r.spesaPiuGrande && (
            <>
              <Titoletto>La spesa più grande</Titoletto>
              <Box style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Trophy size={18} style={{ color: C.amber, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.spesaPiuGrande.voce || r.spesaPiuGrande.macro_categoria}</div>
                  <div style={{ fontSize: 12, color: C.muted }}>{r.spesaPiuGrande.macro_categoria} · {r.spesaPiuGrande.date?.split("-").reverse().join("/")}</div>
                </div>
                <span style={{ fontSize: 15, color: C.red, fontFamily: "var(--font-num)" }}>{euroPlain(Number(r.spesaPiuGrande.importo))}</span>
              </Box>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
