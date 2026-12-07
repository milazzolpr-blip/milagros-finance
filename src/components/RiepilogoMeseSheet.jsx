import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, TrendingUp, TrendingDown, PiggyBank, Trophy } from "lucide-react";
import { C, euroPlain, meseLabelFull, todayLocal } from "../theme";
import { Sheet } from "./ui";
import { Carousel, Slide, Progress, SkeletonPage, Chips, AmountInput, Button, Hint } from "./ds";
import { useToast } from "../contexts/ToastContext";
import { segnalaDatiCambiati } from "../lib/deleteWithUndo";
import { dataBreve } from "../lib/date";
import { supabase } from "../lib/supabase";
import { festeggia, festeggiaUnaVolta } from "../lib/festa";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { addMonthsToMonth, currentMonthLocal } from "../lib/date";
import { calcolaRiepilogo } from "../lib/riepilogoMese";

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
export default function RiepilogoMeseSheet({ workspace, meseIniziale, onClose, readOnly }) {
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
      const riepilogo = calcolaRiepilogo({ mese, tx, txPrec, limiti, members: mem || [], oggi: todayLocal() });
      setR(riepilogo);
      setLoading(false);
      // Mese chiuso in attivo: una piccola festa, la prima volta che lo guardate su questo telefono.
      if (!riepilogo.inCorso && riepilogo.numTransazioni > 0 && riepilogo.risparmio > 0) {
        setTimeout(() => festeggiaUnaVolta(`mese-${workspace.id}-${mese}`), 450);
      }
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

      {loading && <SkeletonPage righe={3} />}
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
          {!readOnly && r.risparmio >= 10 && (!r.inCorso || r.giorniMese - r.giorniTrascorsi <= 3) && (
            <VersaAvanzo workspace={workspace} mese={mese} avanzo={r.risparmio} />
          )}
          <div style={{ fontSize: 13, color: C.muted, marginTop: 8, textAlign: "center" }}>
            {r.numTransazioni} movimenti · in media {euroPlain(r.mediaGiornaliera)} al giorno
          </div>

          {/* Le sezioni di dettaglio come schede da scorrere di lato */}
          {(() => {
            const schede = [], titoli = [];
            titoli.push("Categorie");
            schede.push(
              <Slide key="cat" titolo="Dove sono andati i soldi">
                <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 6 }}>
                  {r.categorie.filter((c) => c.importo > 0).slice(0, 5).map((c) => (
                    <Progress key={c.macro} value={c.importo} max={r.speso || 1} color={C.purple} label={c.macro}
                      right={`${euroPlain(c.importo)} · ${Math.round(r.speso > 0 ? (c.importo / r.speso) * 100 : 0)}%`} />
                  ))}
                </div>
              </Slide>
            );
            if (r.inAumento.length > 0 || r.inCalo.length > 0) {
              titoli.push(`Rispetto a ${mesePrecLabel}`);
              schede.push(
                <Slide key="cfr" titolo={`Rispetto a ${mesePrecLabel}`}>
                  {r.inAumento.map((c) => (
                    <Riga key={c.macro} sinistra={<span className="flex items-center gap-1.5"><TrendingUp size={15} style={{ color: C.red }} />{c.macro}</span>} destra={`+${euroPlain(c.delta)}`} colore={C.red} />
                  ))}
                  {r.inCalo.map((c) => (
                    <Riga key={c.macro} sinistra={<span className="flex items-center gap-1.5"><TrendingDown size={15} style={{ color: C.green }} />{c.macro}</span>} destra={`−${euroPlain(Math.abs(c.delta))}`} colore={C.green} />
                  ))}
                  {r.inCorso && <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>Il mese non è finito: il confronto è col mese precedente intero.</div>}
                </Slide>
              );
            }
            if (r.budget.length > 0) {
              titoli.push("Budget");
              schede.push(
                <Slide key="bud" titolo={`Budget · ${r.budget.filter((b) => !b.superato).length} su ${r.budget.length} rispettati`}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 6 }}>
                    {r.budget.map((b) => <Progress key={b.macro} auto value={b.speso} max={b.limit} label={b.macro} right={`${euroPlain(b.speso)} / ${euroPlain(b.limit)}`} />)}
                  </div>
                </Slide>
              );
            }
            if (r.perPersona.length > 1) {
              titoli.push("Per persona");
              schede.push(
                <Slide key="per" titolo="Per persona">
                  {r.perPersona.map((p) => (
                    <Riga key={p.id} sinistra={<span style={{ color: p.colore || C.text, fontWeight: 600 }}>{p.nome}</span>}
                      destra={<>−{euroPlain(p.speso)}{p.entrate > 0 && <span style={{ color: C.green, marginLeft: 8 }}>+{euroPlain(p.entrate)}</span>}</>} />
                  ))}
                </Slide>
              );
            }
            if (r.spesaPiuGrande) {
              titoli.push("Spesa più grande");
              schede.push(
                <Slide key="top" titolo="La spesa più grande">
                  <div className="flex items-center" style={{ gap: 10, marginTop: 8 }}>
                    <Trophy size={22} style={{ color: C.amber, flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="truncate" style={{ fontSize: 16, fontWeight: 700 }}>{r.spesaPiuGrande.voce || r.spesaPiuGrande.macro_categoria}</div>
                      <div style={{ fontSize: 13, color: C.muted }}>{r.spesaPiuGrande.macro_categoria} · {dataBreve(r.spesaPiuGrande.date)}</div>
                    </div>
                  </div>
                  <div className="display" style={{ fontSize: 28, fontWeight: 700, color: C.red, marginTop: 12 }}>{euroPlain(Number(r.spesaPiuGrande.importo))}</div>
                  <div style={{ fontSize: 13, color: C.muted }}>il {Math.round((Number(r.spesaPiuGrande.importo) / (r.speso || 1)) * 100)}% delle uscite del mese</div>
                </Slide>
              );
            }
            return <div style={{ marginTop: 16 }}><Carousel label="Dettagli del mese" titoli={titoli}>{schede}</Carousel></div>;
          })()}
        </>
      )}
    </Sheet>
  );
}

/**
 * Mese chiuso in attivo: propone di mettere l'avanzo in un obiettivo di risparmio.
 * Il versamento porta la nota "Avanzo di <mese>", così se è già stato fatto lo mostra invece di riproporlo.
 */
function VersaAvanzo({ workspace, mese, avanzo }) {
  const showToast = useToast();
  const [conti, setConti] = useState(null);
  const [fatto, setFatto] = useState(null);
  const [contoId, setContoId] = useState(null);
  const [importo, setImporto] = useState("");
  const [saving, setSaving] = useState(false);
  const nota = `Avanzo di ${meseLabelFull(mese).toLowerCase()}`;

  useEffect(() => {
    let annullato = false;
    supabase.from("conti_deposito").select("id, nome, target_amount").eq("workspace_id", workspace.id).order("created_at").then(async ({ data }) => {
      if (annullato) return;
      const lista = data || [];
      setConti(lista);
      setContoId(lista[0]?.id || null);
      setImporto(String(Math.floor(avanzo / 10) * 10 || Math.floor(avanzo)));
      if (lista.length) {
        const { data: gia } = await supabase.from("deposito_movimenti").select("importo, conto_id").in("conto_id", lista.map((c) => c.id)).eq("note", nota).limit(1);
        if (!annullato && gia?.length) setFatto({ importo: Number(gia[0].importo), nome: lista.find((c) => c.id === gia[0].conto_id)?.nome });
      }
    });
    return () => { annullato = true; };
  }, [workspace.id, mese, avanzo, nota]);

  if (!conti) return null;
  const box = { backgroundColor: C.greenSoft, border: `1px solid ${C.green}`, borderRadius: 14, padding: 14, marginTop: 8 };

  if (fatto) {
    return (
      <div style={box} className="flex items-center gap-2">
        <PiggyBank size={18} style={{ color: C.green, flexShrink: 0 }} />
        <span style={{ fontSize: 14 }}>Avete già messo {euroPlain(fatto.importo)} in {fatto.nome || "un obiettivo"} dall'avanzo di questo mese.</span>
      </div>
    );
  }
  if (!conti.length) {
    return (
      <div style={box}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>Avanzano {euroPlain(avanzo)}</div>
        <Hint style={{ marginTop: 4 }}>Create un obiettivo in Risparmi (vacanze, fondo emergenze…) e potrete metterli da parte da qui.</Hint>
      </div>
    );
  }

  // Due obiettivi con lo stesso nome: si distinguono con la cifra da raggiungere.
  const etichetta = (c) => (conti.filter((x) => x.nome === c.nome).length > 1 && c.target_amount ? `${c.nome} (${euroPlain(Number(c.target_amount)).replace(",00", "")})` : c.nome);
  const val = parseFloat(String(importo).replace(",", "."));
  const versa = async () => {
    if (!val || val <= 0 || !contoId) return;
    setSaving(true);
    const { error } = await supabase.from("deposito_movimenti").insert({ conto_id: contoId, importo: val, tipo: "deposito", note: nota, date: todayLocal() });
    setSaving(false);
    if (error) { showToast("Versamento non riuscito: " + error.message, "error"); return; }
    const scelto = conti.find((c) => c.id === contoId);
    const nome = scelto ? etichetta(scelto) : "l'obiettivo";
    setFatto({ importo: val, nome });
    festeggia({ quanti: 70 });
    showToast(`${euroPlain(val)} messi in ${nome}`);
    segnalaDatiCambiati();
  };

  return (
    <div style={box}>
      <div className="flex items-center gap-2" style={{ fontSize: 15, fontWeight: 700 }}>
        <PiggyBank size={18} style={{ color: C.green }} /> Avanzano {euroPlain(avanzo)}: li mettete da parte?
      </div>
      {conti.length > 1 && (
        <Chips style={{ marginTop: 10 }} value={contoId} onChange={(k) => k && setContoId(k)}
          options={conti.map((c) => ({ key: c.id, label: etichetta(c), color: C.green }))} />
      )}
      <div style={{ marginTop: 10 }}>
        <AmountInput value={importo} onChange={setImporto} tono="entrata" label="Quanto versare" />
      </div>
      <Button full variant="success" loading={saving} disabled={!val || val <= 0} onClick={versa}>
        Versa {val > 0 ? euroPlain(val) : ""} in {(() => { const c = conti.find((x) => x.id === contoId); return c ? etichetta(c) : ""; })()}
      </Button>
    </div>
  );
}
