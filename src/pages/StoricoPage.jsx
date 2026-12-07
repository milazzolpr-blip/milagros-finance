import React, { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { TrendingUp, TrendingDown, Trophy, Flame, CalendarDays, Receipt, ShoppingBag } from "lucide-react";
import { C, euro, euroPlain, meseLabelFull, todayLocal } from "../theme";
import { PageTitle, SectionHeader, Carousel, Slide, Progress, Hint, Avatar, EmptyState, SkeletonPage, useScrub } from "../components/ds";
import { supabase } from "../lib/supabase";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { perAnno, annoSuAnno, tendenzeCategorie, vociFrequenti, record, saldoProgressivo } from "../lib/storico";
import { abitudiniSettimana, mesiCompleti } from "../lib/metriche";
import { dataBreve } from "../lib/date";

const PALETTE = [C.purple, C.sky, C.amber, C.green, C.fuchsia, C.orange, C.violet, C.red];
const GIORNI = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"];
const pct = (n) => `${n > 0 ? "+" : ""}${Math.round(n * 100)}%`;

// Mini-grafico a linea (tendenza di una serie).
function Sparkline({ serie, colore, w = 96, h = 30 }) {
  const max = Math.max(1, ...serie);
  const passo = serie.length > 1 ? w / (serie.length - 1) : w;
  const punti = serie.map((v, i) => `${(i * passo).toFixed(1)},${(h - 3 - (v / max) * (h - 6)).toFixed(1)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ flexShrink: 0 }}>
      <polyline points={punti} fill="none" stroke={colore} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

// Curva del saldo accumulato (area). Tocca o trascina per leggere un mese.
function Curva({ dati, h = 110 }) {
  const { sel, props } = useScrub(dati.length, { modo: "punti", iniziale: dati.length - 1 });
  if (dati.length < 2) return null;
  const w = 300;
  const valori = dati.map((d) => d.cumulativo);
  const min = Math.min(0, ...valori), max = Math.max(1, ...valori);
  const y = (v) => h - 4 - ((v - min) / (max - min || 1)) * (h - 8);
  const x = (i) => (i / (dati.length - 1)) * w;
  const linea = dati.map((d, i) => `${x(i).toFixed(1)},${y(d.cumulativo).toFixed(1)}`).join(" ");
  const d = sel != null ? dati[sel] : null;
  return (
    <div>
      {d && (
        <div aria-live="polite" className="flex items-baseline justify-between" style={{ fontSize: 13, color: C.muted, marginBottom: 4, gap: 8 }}>
          <span>{meseLabelFull(d.mese)}</span>
          <span>
            <strong style={{ color: d.cumulativo >= 0 ? C.text : C.red }}>{euroPlain(d.cumulativo)}</strong>
            <span style={{ color: d.netto >= 0 ? C.green : C.red, fontWeight: 700 }}> · {euro(d.netto)}</span>
          </span>
        </div>
      )}
      <div {...props} role="group" aria-label="Saldo accumulato mese per mese: tocca o trascina per leggere un mese" style={{ ...props.style, position: "relative", height: h }}>
        <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" aria-hidden="true" style={{ display: "block" }}>
          <defs>
            <linearGradient id="fam-curva" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--c-green)" stopOpacity="0.35" />
              <stop offset="100%" stopColor="var(--c-green)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {min < 0 && <line x1="0" x2={w} y1={y(0)} y2={y(0)} stroke="var(--border-c)" strokeDasharray="4 4" />}
          <polygon points={`0,${h} ${linea} ${w},${h}`} fill="url(#fam-curva)" />
          <polyline points={linea} fill="none" stroke="var(--c-green)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {d && (
          <>
            <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: `${(sel / (dati.length - 1)) * 100}%`, width: 1, backgroundColor: C.muted, opacity: 0.5, transform: "translateX(-0.5px)" }} />
            <span aria-hidden="true" style={{ position: "absolute", left: `${(sel / (dati.length - 1)) * 100}%`, top: y(d.cumulativo), width: 12, height: 12, borderRadius: 9999, backgroundColor: "var(--c-green)", border: `3px solid ${C.panel}`, transform: "translate(-50%, -50%)" }} />
          </>
        )}
      </div>
    </div>
  );
}

function Riga({ sinistra, destra, colore, bordo = true }) {
  return (
    <div className="flex justify-between items-center" style={{ fontSize: 14, padding: "7px 0", borderTop: bordo ? `1px solid ${C.border}` : "none", gap: 8 }}>
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sinistra}</span>
      <span style={{ fontWeight: 700, color: colore || C.text, flexShrink: 0 }}>{destra}</span>
    </div>
  );
}

/**
 * Storico: l'analisi di lungo periodo, a sezioni con schede laterali.
 * Panoramica (da sempre + un anno per scheda) · Quest'anno vs anno scorso · Tendenze per categoria ·
 * Abitudini (giorni della settimana, voci frequenti, persone) · Record.
 */
export default function StoricoPage() {
  const { workspace, refreshKey } = useOutletContext();
  const [tx, setTx] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!workspace) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchAllTransactions(workspace.id),
      supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
    ]).then(([t, { data }]) => { if (!cancelled) { setTx(t || []); setMembers(data || []); setLoading(false); } });
    return () => { cancelled = true; };
  }, [workspace, refreshKey]);

  const oggi = todayLocal();
  const a = useMemo(() => {
    if (!tx.length) return null;
    const mesi12 = mesiCompleti(oggi, 12);
    return {
      anni: perAnno(tx),
      yoy: annoSuAnno(tx, oggi),
      tendenze: tendenzeCategorie(tx, mesi12),
      mesi12,
      voci: vociFrequenti(tx),
      rec: record(tx),
      curva: saldoProgressivo(tx),
      settimana: abitudiniSettimana(tx, oggi, 364),
    };
  }, [tx, oggi]);

  if (!workspace) return null;
  if (loading) return <SkeletonPage righe={4} />;
  if (!a) return <EmptyState icon={CalendarDays} title="Ancora niente da analizzare" text="Lo storico si riempie man mano che registrate spese ed entrate." />;

  const entrateTot = tx.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0);
  const usciteTot = tx.filter((t) => t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0);
  const saldoTot = entrateTot - usciteTot;
  const maxSett = Math.max(1, ...a.settimana.media);
  const perPersona = members.map((m) => {
    const mt = tx.filter((t) => t.member_id === m.id);
    return { ...m, uscite: mt.filter((t) => t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0), entrate: mt.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0) };
  }).filter((p) => p.uscite || p.entrate);

  return (
    <div>
      <PageTitle title="Storico" subtitle={`${a.curva.length} mesi di dati`} />

      {/* ===== Panoramica: da sempre + un anno per scheda ===== */}
      <Carousel label="Panoramica" titoli={["Da sempre", ...a.anni.map((y) => y.anno)]}>
        <Slide titolo="Da sempre" accento={C.green}>
          <div className="display" style={{ fontSize: 30, fontWeight: 700, color: saldoTot >= 0 ? C.green : C.red, lineHeight: 1.1 }}>{euro(saldoTot)}</div>
          <div style={{ fontSize: 13, color: C.muted, margin: "2px 0 8px" }}>accumulati in {a.curva.length} mesi, dal {dataBreve(tx[tx.length - 1].date).toLowerCase()}</div>
          <Curva dati={a.curva} />
          <div className="flex justify-between" style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
            <span>{meseLabelFull(a.curva[0].mese)}</span><span>{meseLabelFull(a.curva[a.curva.length - 1].mese)}</span>
          </div>
        </Slide>
        {a.anni.map((y) => (
          <Slide key={y.anno} titolo={y.anno === oggi.slice(0, 4) ? `${y.anno} · in corso` : y.anno} accento={y.saldo >= 0 ? C.green : C.red}>
            <div className="display" style={{ fontSize: 30, fontWeight: 700, color: y.saldo >= 0 ? C.green : C.red, lineHeight: 1.1 }}>{euro(y.saldo)}</div>
            <div style={{ fontSize: 13, color: C.muted, margin: "2px 0 8px" }}>
              {y.tasso != null ? <>messo da parte il <strong style={{ color: C.text }}>{Math.round(y.tasso * 100)}%</strong> · </> : null}{y.mesi} mesi
            </div>
            <Riga bordo={false} sinistra="Entrate" destra={`+${euroPlain(y.entrate)}`} colore={C.green} />
            <Riga sinistra="Uscite" destra={`−${euroPlain(y.uscite)}`} colore={C.red} />
            <Riga sinistra="Spesa media al mese" destra={euroPlain(y.mediaUsciteMese)} />
            {y.migliore && <Riga sinistra={`Mese migliore · ${meseLabelFull(y.migliore.mese).split(" ")[0]}`} destra={euro(y.migliore.saldo)} colore={C.green} />}
            {y.peggiore && y.peggiore !== y.migliore && <Riga sinistra={`Mese peggiore · ${meseLabelFull(y.peggiore.mese).split(" ")[0]}`} destra={euro(y.peggiore.saldo)} colore={y.peggiore.saldo >= 0 ? C.text : C.red} />}
          </Slide>
        ))}
      </Carousel>

      {/* ===== Quest'anno contro l'anno scorso ===== */}
      {a.yoy && (
        <>
          <SectionHeader title={`${a.yoy.anno} contro ${a.yoy.prec}`} color={C.sky} />
          <Carousel label="Anno su anno" titoli={["Totali", "Cosa è cambiato"]}>
            <Slide titolo={`Da gennaio a oggi`}>
              {[["Entrate", a.yoy.entrate, a.yoy.entratePrima, true], ["Uscite", a.yoy.uscite, a.yoy.uscitePrima, false]].map(([l, ora, prima, buonoSeSale]) => {
                const v = prima > 0 ? (ora - prima) / prima : null;
                const buono = v == null ? null : buonoSeSale ? v >= 0 : v <= 0;
                return (
                  <div key={l} style={{ marginTop: 10 }}>
                    <div className="flex justify-between" style={{ fontSize: 14 }}>
                      <span style={{ color: C.muted, fontWeight: 600 }}>{l}</span>
                      {v != null && <span style={{ fontWeight: 800, color: buono ? C.green : C.red }}>{pct(v)}</span>}
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>{euroPlain(ora)}</div>
                    <div style={{ fontSize: 13, color: C.muted }}>{a.yoy.prec}: {euroPlain(prima)}</div>
                  </div>
                );
              })}
              <Hint style={{ marginTop: 10 }}>Stesso periodo, dal 1° gennaio al {Number(oggi.slice(8, 10))} {meseLabelFull(oggi.slice(0, 7)).split(" ")[0].toLowerCase()}.</Hint>
            </Slide>
            <Slide titolo="Categorie che sono cambiate di più">
              {a.yoy.categorie.length === 0 && <Hint>Nessuna differenza importante.</Hint>}
              {a.yoy.categorie.slice(0, 6).map((c, i) => (
                <Riga key={c.categoria} bordo={i > 0}
                  sinistra={<span className="flex items-center gap-1.5">{c.delta > 0 ? <TrendingUp size={15} style={{ color: C.red }} /> : <TrendingDown size={15} style={{ color: C.green }} />}{c.categoria}</span>}
                  destra={`${c.delta > 0 ? "+" : "−"}${euroPlain(Math.abs(c.delta))}`} colore={c.delta > 0 ? C.red : C.green} />
              ))}
            </Slide>
          </Carousel>
        </>
      )}

      {/* ===== Tendenze per categoria: ultimi 12 mesi ===== */}
      <SectionHeader title="Tendenze per categoria" color={C.violet} />
      <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: "8px 16px", marginBottom: 12 }}>
        <Hint style={{ padding: "6px 0" }}>Ultimi 12 mesi: media al mese e andamento (seconda metà dell'anno rispetto alla prima).</Hint>
        {a.tendenze.map((c, i) => (
          <div key={c.categoria} className="flex items-center" style={{ gap: 10, padding: "8px 0", borderTop: `1px solid ${C.border}` }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="truncate" style={{ fontSize: 15, fontWeight: 600 }}>{c.categoria}</div>
              <div style={{ fontSize: 13, color: C.muted }}>{euroPlain(c.media)} al mese</div>
            </div>
            <Sparkline serie={c.serie} colore={PALETTE[i % PALETTE.length]} />
            <span style={{ width: 52, textAlign: "right", fontSize: 13, fontWeight: 800, color: c.tendenza == null ? C.muted : c.tendenza > 0.1 ? C.red : c.tendenza < -0.1 ? C.green : C.muted }}>
              {c.tendenza == null ? "nuova" : Math.abs(c.tendenza) < 0.1 ? "stabile" : pct(c.tendenza)}
            </span>
          </div>
        ))}
      </div>

      {/* ===== Abitudini ===== */}
      <SectionHeader title="Abitudini" color={C.amber} />
      <Carousel label="Abitudini" titoli={["Giorni della settimana", "Voci più frequenti", ...(perPersona.length > 1 ? ["Persone"] : [])]}>
        <Slide titolo="Quanto spendete in media al giorno">
          <div className="flex items-end" style={{ gap: 8, height: 110, marginTop: 10 }}>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <div key={d} className="flex flex-col items-center justify-end" style={{ flex: 1, height: "100%", gap: 4 }}>
                <span style={{ fontSize: 10, color: C.muted }}>{Math.round(a.settimana.media[d])}</span>
                <div style={{ width: "100%", height: `${(a.settimana.media[d] / maxSett) * 80}%`, minHeight: 3, borderRadius: 6, backgroundColor: d === 0 || d === 6 ? C.amber : C.sky }} />
              </div>
            ))}
          </div>
          <div className="flex" style={{ gap: 8, marginTop: 4 }}>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => <span key={d} style={{ flex: 1, textAlign: "center", fontSize: 11, color: C.muted }}>{GIORNI[d]}</span>)}
          </div>
          <Hint style={{ marginTop: 8 }}>
            Ultimo anno: nel weekend {euroPlain(a.settimana.weekend)} al giorno, nei feriali {euroPlain(a.settimana.feriali)}.
          </Hint>
        </Slide>
        <Slide titolo="Dove tornate più spesso">
          {a.voci.length === 0 && <Hint>Ancora pochi dati.</Hint>}
          {a.voci.map((v, i) => (
            <Riga key={v.voce} bordo={i > 0} sinistra={<span><strong>{v.voce}</strong> <span style={{ color: C.muted }}>· {v.volte} volte</span></span>}
              destra={<span>{euroPlain(v.totale)} <span style={{ color: C.muted, fontWeight: 500, fontSize: 12 }}>({euroPlain(v.media)})</span></span>} />
          ))}
        </Slide>
        {perPersona.length > 1 && (
          <Slide titolo="Da sempre, per persona">
            {perPersona.map((p) => (
              <div key={p.id} style={{ margin: "10px 0" }}>
                <div className="flex items-center" style={{ gap: 10, marginBottom: 6 }}>
                  <Avatar name={p.display_name} color={p.colore || C.purple} size={32} />
                  <span style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>{p.display_name}</span>
                  <span style={{ fontSize: 13, color: C.green, fontWeight: 700 }}>+{euroPlain(p.entrate)}</span>
                </div>
                <Progress value={p.uscite} max={usciteTot || 1} color={p.colore || C.purple} label="Uscite" right={`${euroPlain(p.uscite)} · ${Math.round((p.uscite / (usciteTot || 1)) * 100)}%`} />
              </div>
            ))}
          </Slide>
        )}
      </Carousel>

      {/* ===== Record ===== */}
      <SectionHeader title="Record" color={C.green} />
      <Carousel label="Record" titoli={["Mese migliore", "Mese più difficile", "Spesa più grande", "Giorno più caro"]} larghezza="70%">
        {a.rec.meseMigliore && (
          <Slide accento={C.green}>
            <Trophy size={22} style={{ color: C.amber }} />
            <div style={{ fontSize: 13, color: C.muted, marginTop: 8 }}>Mese migliore</div>
            <div style={{ fontSize: 17, fontWeight: 800 }}>{meseLabelFull(a.rec.meseMigliore.mese)}</div>
            <div className="display" style={{ fontSize: 24, fontWeight: 700, color: C.green }}>{euro(a.rec.meseMigliore.saldo)}</div>
          </Slide>
        )}
        {a.rec.mesePeggiore && (
          <Slide accento={C.red}>
            <Flame size={22} style={{ color: C.red }} />
            <div style={{ fontSize: 13, color: C.muted, marginTop: 8 }}>Mese più difficile</div>
            <div style={{ fontSize: 17, fontWeight: 800 }}>{meseLabelFull(a.rec.mesePeggiore.mese)}</div>
            <div className="display" style={{ fontSize: 24, fontWeight: 700, color: a.rec.mesePeggiore.saldo >= 0 ? C.text : C.red }}>{euro(a.rec.mesePeggiore.saldo)}</div>
          </Slide>
        )}
        {a.rec.spesaPiuGrande && (
          <Slide accento={C.amber}>
            <ShoppingBag size={22} style={{ color: C.amber }} />
            <div style={{ fontSize: 13, color: C.muted, marginTop: 8 }}>Spesa più grande</div>
            <div className="truncate" style={{ fontSize: 17, fontWeight: 800 }}>{a.rec.spesaPiuGrande.voce}</div>
            <div className="display" style={{ fontSize: 24, fontWeight: 700, color: C.red }}>{euroPlain(Number(a.rec.spesaPiuGrande.importo))}</div>
            <div style={{ fontSize: 13, color: C.muted }}>{dataBreve(a.rec.spesaPiuGrande.date)}</div>
          </Slide>
        )}
        {a.rec.giornoPiuCaro && (
          <Slide accento={C.sky}>
            <Receipt size={22} style={{ color: C.sky }} />
            <div style={{ fontSize: 13, color: C.muted, marginTop: 8 }}>Giorno più caro</div>
            <div style={{ fontSize: 17, fontWeight: 800 }}>{dataBreve(a.rec.giornoPiuCaro.date)}</div>
            <div className="display" style={{ fontSize: 24, fontWeight: 700, color: C.red }}>{euroPlain(a.rec.giornoPiuCaro.totale)}</div>
          </Slide>
        )}
      </Carousel>
    </div>
  );
}
