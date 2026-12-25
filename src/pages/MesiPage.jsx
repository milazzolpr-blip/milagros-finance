import React, { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { CalendarCheck, List, TrendingUp, TrendingDown } from "lucide-react";
import { C, euro, euroPlain, meseLabelFull, todayLocal } from "../theme";
import { PageTitle, Button, Progress, EmptyState, Carousel, Slide, Hint, Avatar, SkeletonPage } from "../components/ds";
import { supabase } from "../lib/supabase";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { daysInMonth } from "../lib/date";
import MeseDetailSheet from "../components/MeseDetailSheet";
import ElencoMovimentiSheet from "../components/ElencoMovimentiSheet";
import RiepilogoMeseSheet from "../components/RiepilogoMeseSheet";

const GIORNI = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"];
const PALETTE = [C.purple, C.sky, C.amber, C.green, C.fuchsia, C.orange];

/**
 * Mesi: in alto una scheda per mese da scorrere di lato (dal più vecchio al più recente,
 * si parte dall'ultimo). Sotto, i dettagli del mese scelto, anch'essi a schede laterali.
 */
export default function MesiPage() {
  const { workspace, refreshKey, bumpRefresh, isReader } = useOutletContext();
  const [tx, setTx] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [indice, setIndice] = useState(null);
  const [dettaglio, setDettaglio] = useState(null);
  const [riepilogo, setRiepilogo] = useState(null);

  useEffect(() => {
    if (!workspace) return;
    let cancelled = false;
    Promise.all([
      fetchAllTransactions(workspace.id),
      supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
    ]).then(([t, { data: mem }]) => {
      if (cancelled) return;
      setTx(t || []);
      setMembers(mem || []);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [workspace, refreshKey]);

  // Aggregati per mese, in ordine cronologico, con il saldo progressivo.
  const mesi = useMemo(() => {
    const by = {};
    tx.forEach((t) => {
      const b = (by[t.mese] = by[t.mese] || { mese: t.mese, entrate: 0, spese: 0, n: 0 });
      if (t.tipo === "entrata") b.entrate += Number(t.importo); else b.spese += Number(t.importo);
      b.n++;
    });
    let corsa = 0;
    return Object.values(by).sort((a, b) => (a.mese > b.mese ? 1 : -1)).map((m) => { corsa += m.entrate - m.spese; return { ...m, cumulativo: corsa }; });
  }, [tx]);

  if (!workspace) return null;
  const sel = mesi[indice ?? mesi.length - 1];
  const anni = [...new Set(mesi.map((m) => m.mese.slice(0, 4)))];
  const vaiAlMese = (i) => {
    if (i < 0) return;
    const car = document.querySelector('[aria-label="Mesi"] .fam-carousel');
    const t = car?.children[i];
    if (t) car.scrollTo({ left: t.offsetLeft - car.children[0].offsetLeft, behavior: "smooth" });
  };

  return (
    <div>
      <PageTitle title="Mesi" subtitle="Scorri di lato per cambiare mese"
        action={sel ? <Button size="sm" icon={CalendarCheck} onClick={() => setRiepilogo(sel.mese)}>Riepilogo</Button> : null} />

      {loading && <SkeletonPage righe={5} />}
      {!loading && mesi.length === 0 && (
        <EmptyState icon={CalendarCheck} title="Ancora nessun mese" text="Quando registri le prime spese o entrate, qui trovi il bilancio di ogni mese." />
      )}

      {!loading && mesi.length > 0 && (
        <>
          <Carousel label="Mesi" titoli={mesi.map((m) => meseLabelFull(m.mese))} iniziale={mesi.length - 1} onCambio={setIndice} nascondiPuntini larghezza="86%">
            {mesi.map((m) => {
              const netto = m.entrate - m.spese;
              const pct = m.entrate > 0 ? Math.round((m.spese / m.entrate) * 100) : null;
              return (
                <Slide key={m.mese} titolo={meseLabelFull(m.mese)} accento={netto >= 0 ? C.green : C.red}
                  azione="Movimenti" onAzione={() => setDettaglio(m.mese)}>
                  <div className="display" style={{ fontSize: 32, fontWeight: 700, color: netto >= 0 ? C.green : C.red, lineHeight: 1.1, margin: "2px 0 10px" }}>{euro(netto)}</div>
                  <Progress auto value={m.spese} max={m.entrate || m.spese || 1} height={8} />
                  <div className="flex justify-between" style={{ fontSize: 13, marginTop: 8, gap: 8 }}>
                    <span><span style={{ color: C.green, fontWeight: 700 }}>+{euroPlain(m.entrate)}</span> <span style={{ color: C.red, fontWeight: 700, marginLeft: 6 }}>−{euroPlain(m.spese)}</span></span>
                    <span style={{ color: C.muted }}>{pct != null ? `speso il ${pct}%` : "nessuna entrata"}</span>
                  </div>
                  <div className="flex justify-between" style={{ fontSize: 13, marginTop: 8, paddingTop: 8, borderTop: `1px solid ${C.border}`, color: C.muted }}>
                    <span>{m.n} movimenti</span><span>da sempre <strong style={{ color: m.cumulativo >= 0 ? C.green : C.red }}>{euro(m.cumulativo)}</strong></span>
                  </div>
                </Slide>
              );
            })}
          </Carousel>

          {/* Anni: salto rapido allo stesso mese dell'anno scelto (o all'ultimo disponibile) */}
          {anni.length > 1 && (
            <div className="flex" style={{ gap: 6, margin: "2px 0 6px", overflowX: "auto", scrollbarWidth: "none" }} role="group" aria-label="Anni">
              {anni.map((a) => {
                const on = sel?.mese.slice(0, 4) === a;
                return (
                  <button key={a} type="button" aria-pressed={on} onClick={() => {
                    const meseNum = sel?.mese.slice(5);
                    let i = mesi.findIndex((m) => m.mese === `${a}-${meseNum}`);
                    if (i < 0) i = mesi.map((m) => m.mese.slice(0, 4)).lastIndexOf(a);
                    vaiAlMese(i);
                  }} style={{ flex: "0 0 auto", minHeight: 40, padding: "0 16px", borderRadius: 9999, fontSize: 15, fontWeight: on ? 800 : 600,
                    border: `1.5px solid ${on ? C.purple : C.border}`, backgroundColor: on ? C.purpleSoft : C.panel, color: on ? C.purple : C.text }}>
                    {a}
                  </button>
                );
              })}
            </div>
          )}

          {/* Barra dei mesi: un tocco per saltare, i colori dicono come è andato ciascuno */}
          <MesiStriscia mesi={mesi} attivo={indice ?? mesi.length - 1} onScegli={vaiAlMese} />

          {sel && <DettagliMese key={sel.mese} mese={sel.mese} tx={tx} mesi={mesi} members={members} workspace={workspace} isReader={isReader} onCambiata={() => bumpRefresh?.()} />}

          <Button full icon={List} onClick={() => setDettaglio(sel.mese)} style={{ marginTop: 4 }}>Tutti i movimenti di {meseLabelFull(sel.mese).split(" ")[0].toLowerCase()}</Button>
        </>
      )}

      {riepilogo && <RiepilogoMeseSheet workspace={workspace} meseIniziale={riepilogo} onClose={() => setRiepilogo(null)} />}
      {dettaglio && (
        <MeseDetailSheet workspace={workspace} mese={dettaglio} members={members} onClose={() => setDettaglio(null)} bumpRefresh={bumpRefresh} readOnly={isReader} />
      )}
    </div>
  );
}

// Piccola barra a colonne: un mese per colonna, altezza = saldo, colore = positivo/negativo.
function MesiStriscia({ mesi, attivo, onScegli }) {
  const max = Math.max(1, ...mesi.map((m) => Math.abs(m.entrate - m.spese)));
  const ref = React.useRef(null);
  React.useEffect(() => {
    const el = ref.current?.querySelector(`[data-i="${attivo}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [attivo]);
  return (
    <div ref={ref} className="fam-carousel flex items-end" style={{ gap: 4, height: 64, overflowX: "auto", margin: "4px -16px 14px", padding: "0 16px", scrollbarWidth: "none" }}>
      {mesi.map((m, i) => {
        const netto = m.entrate - m.spese;
        const h = Math.max(4, (Math.abs(netto) / max) * 40);
        const nuovoAnno = i === 0 || m.mese.slice(0, 4) !== mesi[i - 1].mese.slice(0, 4);
        return (
          <React.Fragment key={m.mese}>
          {nuovoAnno && (
            <span aria-hidden="true" className="flex flex-col items-center justify-end" style={{ flex: "0 0 auto", height: "100%", padding: "0 4px", gap: 3 }}>
              <span style={{ width: 1, flex: 1, backgroundColor: C.border }} />
              <span style={{ fontSize: 10, fontWeight: 800, color: C.muted }}>{m.mese.slice(2, 4)}</span>
            </span>
          )}
          <button data-i={i} onClick={() => onScegli(i)} aria-label={`${meseLabelFull(m.mese)}: ${euro(netto)}`} aria-current={i === attivo}
            className="flex flex-col items-center justify-end" style={{ flex: "0 0 26px", height: "100%", border: "none", background: "none", padding: 0, gap: 3 }}>
            <span style={{ width: 14, height: h, borderRadius: 5, backgroundColor: netto >= 0 ? C.green : C.red, opacity: i === attivo ? 1 : 0.45, outline: i === attivo ? `2px solid ${C.text}` : "none", outlineOffset: 1 }} />
            <span style={{ fontSize: 10, color: i === attivo ? C.text : C.muted, fontWeight: i === attivo ? 800 : 500 }}>{meseLabelFull(m.mese).slice(0, 1)}</span>
          </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}

// Dettagli del mese scelto, in schede laterali.
// Una riga che si può toccare per vedere i movimenti dietro il numero.
function Tocca({ onClick, children, etichetta, style }) {
  return (
    <button type="button" onClick={onClick} aria-label={etichetta} className="w-full text-left"
      style={{ display: "block", background: "none", border: "none", padding: 0, color: "inherit", ...style }}>
      {children}
    </button>
  );
}

function DettagliMese({ mese, tx, mesi, members, workspace, isReader, onCambiata }) {
  const [elenco, setElenco] = useState(null); // { titolo, colore, filtro }
  const apri = (titolo, colore, filtro) => setElenco({ titolo, colore, filtro });
  const delleCat = (c) => (t) => t.tipo === "uscita" && (t.macro_categoria || "Senza categoria") === c;
  const delMese = tx.filter((t) => t.mese === mese);
  const uscite = delMese.filter((t) => t.tipo === "uscita");
  const spese = uscite.reduce((x, t) => x + Number(t.importo), 0);

  const perCat = Object.entries(uscite.reduce((m, t) => { const k = t.macro_categoria || "Senza categoria"; m[k] = (m[k] || 0) + Number(t.importo); return m; }, {})).sort((a, b) => b[1] - a[1]);

  // Media dei 6 mesi precedenti (solo quelli con dati) per il confronto.
  const idx = mesi.findIndex((m) => m.mese === mese);
  const precedenti = mesi.slice(Math.max(0, idx - 6), idx);
  const mediaUscite = precedenti.length ? precedenti.reduce((x, m) => x + m.spese, 0) / precedenti.length : null;
  const mediaEntrate = precedenti.length ? precedenti.reduce((x, m) => x + m.entrate, 0) / precedenti.length : null;
  const catPrec = {};
  tx.filter((t) => t.tipo === "uscita" && precedenti.some((p) => p.mese === t.mese)).forEach((t) => { const k = t.macro_categoria || "Senza categoria"; catPrec[k] = (catPrec[k] || 0) + Number(t.importo); });
  const scarti = Object.keys({ ...catPrec, ...Object.fromEntries(perCat) })
    .map((k) => ({ cat: k, delta: (perCat.find(([c]) => c === k)?.[1] || 0) - (precedenti.length ? (catPrec[k] || 0) / precedenti.length : 0) }))
    .filter((x) => Math.abs(x.delta) >= 20).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 5);

  // Giorni: più costosi e media per giorno della settimana.
  const perGiorno = {};
  uscite.forEach((t) => { perGiorno[t.date] = (perGiorno[t.date] || 0) + Number(t.importo); });
  const topGiorni = Object.entries(perGiorno).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const [a, m] = mese.split("-").map(Number);
  const giorniContati = mese === todayLocal().slice(0, 7) ? Number(todayLocal().slice(8, 10)) : daysInMonth(a, m);

  const perPersona = members.map((p) => {
    const mt = delMese.filter((t) => t.member_id === p.id);
    return { ...p, spese: mt.filter((t) => t.tipo === "uscita").reduce((x, t) => x + Number(t.importo), 0), entrate: mt.filter((t) => t.tipo === "entrata").reduce((x, t) => x + Number(t.importo), 0) };
  }).filter((p) => p.spese || p.entrate);

  const titoli = ["Categorie", "Rispetto alla media", "Giorni", ...(perPersona.length > 1 ? ["Persone"] : [])];
  return (
    <>
    <Carousel label="Dettagli del mese" titoli={titoli}>
      <Slide titolo="Dove sono andati">
        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 6 }}>
          {perCat.length === 0 && <Hint>Nessuna uscita.</Hint>}
          {perCat.slice(0, 5).map(([c, v], i) => (
            <Tocca key={c} etichetta={`${c}: vedi i movimenti`} onClick={() => apri(c, PALETTE[i % PALETTE.length], delleCat(c))}>
              <Progress value={v} max={spese || 1} color={PALETTE[i % PALETTE.length]} label={c} right={`${euroPlain(v)} · ${Math.round((v / (spese || 1)) * 100)}%`} />
            </Tocca>
          ))}
          {perCat.length > 0 && <Hint>Tocca una categoria per vedere i movimenti.</Hint>}
        </div>
      </Slide>

      <Slide titolo={`Rispetto alla media${precedenti.length ? ` di ${precedenti.length} mesi` : ""}`}>
        {!precedenti.length ? <Hint>È il primo mese con dati: niente da confrontare.</Hint> : (
          <>
            <Tocca etichetta="Uscite del mese: vedi i movimenti" onClick={() => apri("Uscite", C.red, (t) => t.tipo === "uscita")}>
            <div className="flex justify-between" style={{ fontSize: 14, margin: "6px 0" }}>
              <span style={{ color: C.muted }}>Uscite</span>
              <span style={{ fontWeight: 700, color: spese > mediaUscite ? C.red : C.green }}>{spese > mediaUscite ? "+" : "−"}{euroPlain(Math.abs(spese - mediaUscite))} ({Math.round(((spese - mediaUscite) / (mediaUscite || 1)) * 100)}%)</span>
            </div>
            </Tocca>
            <Tocca etichetta="Entrate del mese: vedi i movimenti" onClick={() => apri("Entrate", C.green, (t) => t.tipo === "entrata")}>
            <div className="flex justify-between" style={{ fontSize: 14, margin: "6px 0 10px" }}>
              <span style={{ color: C.muted }}>Entrate</span>
              <span style={{ fontWeight: 700 }}>{euroPlain(delMese.filter((t) => t.tipo === "entrata").reduce((x, t) => x + Number(t.importo), 0))} <span style={{ color: C.muted, fontWeight: 500 }}>/ media {euroPlain(mediaEntrate)}</span></span>
            </div>
            </Tocca>
            {scarti.map((x) => (
              <Tocca key={x.cat} etichetta={`${x.cat}: vedi i movimenti`} onClick={() => apri(x.cat, x.delta > 0 ? C.red : C.green, delleCat(x.cat))}>
                <div className="flex justify-between items-center" style={{ fontSize: 14, padding: "5px 0", borderTop: `1px solid ${C.border}` }}>
                  <span className="flex items-center gap-1.5">{x.delta > 0 ? <TrendingUp size={15} style={{ color: C.red }} /> : <TrendingDown size={15} style={{ color: C.green }} />}{x.cat}</span>
                  <span style={{ fontWeight: 700, color: x.delta > 0 ? C.red : C.green }}>{x.delta > 0 ? "+" : "−"}{euroPlain(Math.abs(x.delta))}</span>
                </div>
              </Tocca>
            ))}
          </>
        )}
      </Slide>

      <Slide titolo="Giorni">
        <div style={{ fontSize: 13, color: C.muted, margin: "4px 0 10px" }}>In media {euroPlain(spese / Math.max(1, giorniContati))} al giorno</div>
        {topGiorni.length === 0 && <Hint>Nessuna uscita.</Hint>}
        {topGiorni.map(([d, v], i) => (
          <Tocca key={d} etichetta="Vedi i movimenti del giorno" onClick={() => apri(`${GIORNI[new Date(d + "T00:00:00").getDay()]} ${Number(d.slice(8, 10))}`, C.red, (t) => t.date === d)}>
            <div className="flex justify-between" style={{ fontSize: 14, padding: "6px 0", borderTop: i ? `1px solid ${C.border}` : "none" }}>
              <span>{GIORNI[new Date(d + "T00:00:00").getDay()]} {Number(d.slice(8, 10))}{i === 0 && <span style={{ color: C.amber, fontWeight: 700 }}> · il più caro</span>}</span>
              <span style={{ fontWeight: 700, color: C.red }}>−{euroPlain(v)}</span>
            </div>
          </Tocca>
        ))}
      </Slide>

      {perPersona.length > 1 && (
        <Slide titolo="Persone">
          {perPersona.map((p) => (
            <Tocca key={p.id} etichetta={`${p.display_name}: vedi i movimenti`} onClick={() => apri(p.display_name, p.colore || C.purple, (t) => t.member_id === p.id)}>
            <div className="flex items-center" style={{ gap: 12, margin: "10px 0" }}>
              <Avatar name={p.display_name} color={p.colore || C.purple} size={36} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="flex justify-between" style={{ fontSize: 15, fontWeight: 600 }}><span>{p.display_name}</span><span style={{ color: C.red }}>−{euroPlain(p.spese)}</span></div>
                <div className="flex justify-between" style={{ fontSize: 13, color: C.muted }}><span>{spese ? Math.round((p.spese / spese) * 100) : 0}% delle uscite</span><span style={{ color: C.green }}>+{euroPlain(p.entrate)}</span></div>
              </div>
            </div>
            </Tocca>
          ))}
        </Slide>
      )}
    </Carousel>
    {elenco && (
      <ElencoMovimentiSheet workspace={workspace} titolo={elenco.titolo} colore={elenco.colore} readOnly={isReader}
        sottotitolo={meseLabelFull(mese).split(" ")[0].toLowerCase()}
        movimenti={delMese.filter(elenco.filtro).sort((a, b) => (b.date || "").localeCompare(a.date || ""))}
        onClose={() => setElenco(null)} onCambiata={onCambiata} />
    )}
    </>
  );
}
