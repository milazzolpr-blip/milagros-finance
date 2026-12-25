import React, { useEffect, useState } from "react";
import { useOutletContext, useNavigate } from "react-router-dom";
import { ChevronRight, TrendingUp, TrendingDown, PiggyBank, Receipt, CalendarCheck, Wallet, Repeat } from "lucide-react";
import { C, euro, euroPlain, todayLocal, meseLabelFull, tint } from "../theme";
import { PageTitle, SectionHeader, Segmented, Progress, ListGroup, ListRow, Avatar, EmptyState, Hint, Carousel, Slide, Button, SkeletonPage, Importo } from "../components/ds";
import { tassoRisparmio, regola503020, spesaMediaMensile, fondoEmergenza, proiezioneMese, anomalieCategorie, piccoleSpese, andamento, costiFissiMensili, suggerimenti, abitudiniSettimana, confrontoAnnoScorso, categorieInCalo, budgetARischio } from "../lib/metriche";
import { supabase } from "../lib/supabase";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { currentMonthLocal, addMonthsToMonth, dataBreve, addDaysISO } from "../lib/date";
import TransactionModal from "../components/TransactionModal";
import RigaTransazione from "../components/RigaTransazione";
import GraficoMesi from "../components/GraficoMesi";
import ElencoMovimentiSheet from "../components/ElencoMovimentiSheet";
import RiepilogoMeseSheet from "../components/RiepilogoMeseSheet";
import { meseDaProporre } from "../lib/riepilogoMese";
import { calcolaCapacita, isEntrataStandard } from "../lib/capacitaGiornaliera";
import { rilevaRicorrenti, riepilogoRadar } from "../lib/radar";
import { caricaEntrateFisse } from "../lib/entrateFisse";

const currentMonthStr = () => currentMonthLocal();
const prevMonthStr = () => addMonthsToMonth(currentMonthLocal(), -1);

function RiepilogoCard({ onClick }) {
  const mese = meseDaProporre(todayLocal());
  const chiuso = mese !== todayLocal().slice(0, 7);
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 text-left"
      style={{ backgroundColor: C.purpleSoft, border: `1px solid ${C.purple}`, borderRadius: 14, padding: 14, marginBottom: 16 }}>
      <div style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: C.panel, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <CalendarCheck size={18} style={{ color: C.purple }} />
      </div>
      <div style={{ flex: 1 }}>
        <div className="font-semibold" style={{ fontSize: 15, color: C.text }}>
          {chiuso ? `Il riepilogo di ${meseLabelFull(mese).split(" ")[0].toLowerCase()} è pronto` : `Riepilogo di ${meseLabelFull(mese).split(" ")[0].toLowerCase()}`}
        </div>
        <div style={{ fontSize: 13, color: C.muted }}>{chiuso ? "Com'è andato il mese, da guardare insieme" : "Com'è andato il mese finora"}</div>
      </div>
      <ChevronRight size={18} style={{ color: C.purple }} />
    </button>
  );
}


export default function HomePage() {
  const { workspace, refreshKey, bumpRefresh, isReader } = useOutletContext();
  const navigate = useNavigate();
  const [members, setMembers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [prevTransactions, setPrevTransactions] = useState([]);
  const [allTransactions, setAllTransactions] = useState([]); // storia completa, per consuntivo complessivo e metriche giornaliere
  const [budgets, setBudgets] = useState({}); // { macro: { limit, thresholds } }
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [scadenzeDaPagare, setScadenzeDaPagare] = useState(0);
  const [dettagliCapacita, setDettagliCapacita] = useState(false);
  const [riepilogoAperto, setRiepilogoAperto] = useState(false);
  const [periodo, setPeriodo] = useState("mese"); // classifiche: "mese" | "sempre"
  const [elenco, setElenco] = useState(null); // { titolo, colore, filtro } → movimenti dietro un numero
  const [fissi, setFissi] = useState(null);
  const [entrateFisse, setEntrateFisse] = useState(null);
  const [scadenzeSettimana, setScadenzeSettimana] = useState(null);
  const [nascosti, setNascosti] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`fam-consigli-nascosti-${workspace?.id}`) || "{}"); } catch { return {}; }
  });

  useEffect(() => {
    if (!workspace) return;
    let cancelled = false;

    async function load() {
      const [tx, prevTx, allTx, { data: mem }, { data: cats }, fisse] = await Promise.all([
        fetchAllTransactions(workspace.id, { mese: currentMonthStr() }),
        fetchAllTransactions(workspace.id, { mese: prevMonthStr() }),
        fetchAllTransactions(workspace.id),
        supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
        supabase.from("category_mappings").select("macro_categoria, monthly_limit, alert_thresholds_monthly").eq("workspace_id", workspace.id),
        caricaEntrateFisse(workspace.id),
      ]);

      if (cancelled) return;
      setTransactions(tx || []);
      setPrevTransactions(prevTx || []);
      setAllTransactions(allTx || []);
      setEntrateFisse(fisse);
      setMembers(mem || []);

      const budgetMap = {};
      (cats || []).forEach((c) => {
        if (c.monthly_limit == null) return;
        if (!budgetMap[c.macro_categoria]) budgetMap[c.macro_categoria] = { limit: 0, thresholds: c.alert_thresholds_monthly };
        budgetMap[c.macro_categoria].limit = Math.max(budgetMap[c.macro_categoria].limit, Number(c.monthly_limit));
      });
      setBudgets(budgetMap);

      setLoading(false);
    }
    load();

    supabase.from("scadenze").select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace.id).eq("stato", "da_pagare")
      .then(({ count }) => { if (!cancelled) setScadenzeDaPagare(count || 0); });

    // Per le spese fisse: ricorrenti attive e scadenze che si ripetono.
    Promise.all([
      supabase.from("recurring_categories").select("nome, importo, frequenza, status").eq("workspace_id", workspace.id),
      supabase.from("scadenze").select("titolo, importo, ricorrenza, data_scadenza").eq("workspace_id", workspace.id).neq("ricorrenza", "nessuna"),
    ]).then(([r, sc]) => { if (!cancelled) setFissi(costiFissiMensili(r.data || [], sc.data || [])); });

    // Pagamenti dei prossimi 7 giorni (per un consiglio "tenetene conto").
    supabase.from("scadenze").select("importo").eq("workspace_id", workspace.id).eq("stato", "da_pagare")
      .gte("data_scadenza", todayLocal()).lte("data_scadenza", addDaysISO(todayLocal(), 7))
      .then(({ data }) => { if (!cancelled) setScadenzeSettimana({ numero: (data || []).length, totale: (data || []).reduce((x, r) => x + Number(r.importo || 0), 0) }); });

    return () => { cancelled = true; };
  }, [workspace, refreshKey]);

  if (!workspace) return null;

  const entrate = transactions.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0);
  const spese = transactions.filter((t) => t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0);
  const saldo = entrate - spese;

  const prevEntrate = prevTransactions.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0);
  const prevSpese = prevTransactions.filter((t) => t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0);
  const prevSaldo = prevEntrate - prevSpese;
  const hasPrevData = prevTransactions.length > 0;

  const entrateComplessive = allTransactions.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0);
  const speseComplessive = allTransactions.filter((t) => t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0);
  const saldoComplessivo = entrateComplessive - speseComplessive;

  const recenti = transactions.slice(0, 5);
  const isStandard = (t) => isEntrataStandard(t, entrateFisse);

  // ---------- Metriche di spesa/capacità giornaliera ----------
  // "Standard" = entrate fisse: le categorie segnate come fisse in Categorie (stipendi, pensioni, assegni).

  const meseCorrenteStr = currentMonthStr();
  const [annoCorr, mmCorr] = meseCorrenteStr.split("-").map(Number);
  const giorniNelMese = new Date(annoCorr, mmCorr, 0).getDate();

  const txMeseCorrente = allTransactions.filter((t) => t.mese === meseCorrenteStr);
  const speseMese = txMeseCorrente.filter((t) => t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0);
  const entrateMese = txMeseCorrente.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0);
  const entrateStandardMese = txMeseCorrente.filter(isStandard).reduce((s, t) => s + Number(t.importo), 0);

  // ---------- Spese/Entrate per persona: mese corrente e complessivo, sempre insieme (non legati al toggle periodo) ----------
  const PALETTE_CATEGORIE = [C.sky, C.green, C.amber, C.orange, C.fuchsia, C.violet];
  function calcolaPerPersona(tx) {
    const righe = members.map((m) => {
      const memTx = tx.filter((t) => t.member_id === m.id);
      return {
        id: m.id,
        nome: m.display_name,
        colore: m.colore || C.purple,
        entrate: memTx.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0),
        spese: memTx.filter((t) => t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0),
      };
    });
    const totaleEntrate = righe.reduce((s, r) => s + r.entrate, 0);
    const totaleSpese = righe.reduce((s, r) => s + r.spese, 0);
    return { righe, totaleEntrate, totaleSpese };
  }
  const perPersonaMese = calcolaPerPersona(txMeseCorrente);
  const perPersonaComplessivo = calcolaPerPersona(allTransactions);

  function top3Categorie(tx) {
    const map = {};
    tx.filter((t) => t.tipo === "uscita" && t.macro_categoria).forEach((t) => { map[t.macro_categoria] = (map[t.macro_categoria] || 0) + Number(t.importo); });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 3);
  }
  const top3Mese = top3Categorie(txMeseCorrente);
  const top3Complessivo = top3Categorie(allTransactions);
  // colore stabile per nome categoria, coerente tra le due colonne
  const nomiCategorieUnione = [...new Set([...top3Mese.map(([n]) => n), ...top3Complessivo.map(([n]) => n)])];
  const coloreCategoria = Object.fromEntries(nomiCategorieUnione.map((n, i) => [n, PALETTE_CATEGORIE[i % PALETTE_CATEGORIE.length]]));

  function top3Modalita(tx) {
    const map = {};
    tx.filter((t) => t.modalita).forEach((t) => { map[t.modalita] = (map[t.modalita] || 0) + Number(t.importo); });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 3);
  }
  const modalitaMese = top3Modalita(txMeseCorrente);
  const modalitaComplessivo = top3Modalita(allTransactions);
  const nomiModalitaUnione = [...new Set([...modalitaMese.map(([n]) => n), ...modalitaComplessivo.map(([n]) => n)])];
  const coloreModalita = Object.fromEntries(nomiModalitaUnione.map((n, i) => [n, PALETTE_CATEGORIE[i % PALETTE_CATEGORIE.length]]));


  const mesiStorici = new Set(allTransactions.map((t) => t.mese).filter(Boolean)).size;
  const primaData = allTransactions.length > 0 ? allTransactions.reduce((min, t) => (t.date < min ? t.date : min), allTransactions[0].date) : null;
  const fineMese = new Date(annoCorr, mmCorr, 0);
  const giorniComplessivi = primaData ? Math.round((fineMese - new Date(primaData + "T00:00:00")) / 86400000) + 1 : giorniNelMese;

  const entrateStandardComplessive = allTransactions.filter(isStandard).reduce((s, t) => s + Number(t.importo), 0);

  const spesaMediaMese = giorniNelMese ? speseMese / giorniNelMese : 0;
  const spesaMediaComplessiva = giorniComplessivi ? speseComplessive / giorniComplessivi : 0;
  const capacitaMese = giorniNelMese ? entrateMese / giorniNelMese : 0;
  const capacitaComplessiva = giorniComplessivi ? entrateComplessive / giorniComplessivi : 0;
  const capacitaStandardMese = giorniNelMese ? entrateStandardMese / giorniNelMese : 0;
  const capacitaStandardComplessiva = giorniComplessivi ? entrateStandardComplessive / giorniComplessivi : 0;
  const rapportoMese = capacitaMese - spesaMediaMese;
  const rapportoComplessivo = capacitaComplessiva - spesaMediaComplessiva;
  const rapportoStandardComplessivo = capacitaStandardComplessiva - spesaMediaComplessiva;

  // Numero principale: quanto si può spendere al giorno da oggi a fine mese.
  // Base = media giornaliera storica delle entrate fisse (stipendi ecc.) × giorni del mese,
  // così non dipende da quando arriva lo stipendio. Se non ci sono entrate "standard", usa tutte le entrate.
  // Stesso calcolo del quadrante in Home (lib/capacitaGiornaliera.js), così i numeri coincidono.
  const { baseGiornaliera, budgetMese, giorniRimanenti, residuoMese, perGiornoDaQui } = calcolaCapacita(allTransactions, todayLocal(), entrateFisse);

  const handleEditDone = () => {
    setEditing(null);
    bumpRefresh?.();
  };

  // Periodo per le classifiche (persone, categorie, metodi): una colonna alla volta, leggibile su telefono.
  const daSempre = periodo === "sempre";
  const perPersona = daSempre ? perPersonaComplessivo : perPersonaMese;
  const topCategorie = daSempre ? top3Complessivo : top3Mese;
  const topModalita = daSempre ? modalitaComplessivo : modalitaMese;
  const totaleUscitePeriodo = daSempre ? speseComplessive : speseMese;
  const totaleModalita = topModalita.reduce((s, [, v]) => s + v, 0) || 1;
  const budgetList = Object.entries(budgets)
    .map(([macro, b]) => {
      const spesoCat = txMeseCorrente.filter((t) => t.tipo === "uscita" && t.macro_categoria === macro).reduce((s, t) => s + Number(t.importo), 0);
      return { macro, limit: b.limit, speso: spesoCat };
    })
    .sort((a, b) => b.speso / b.limit - a.speso / a.limit);
  const nomeMese = meseLabelFull(meseCorrenteStr);
  const deltaSaldo = saldo - prevSaldo;

  // ---------- Metriche (lib/metriche.js) ----------
  const oggiStr = todayLocal();
  const tasso = tassoRisparmio(allTransactions, oggiStr);
  const regola = regola503020(allTransactions, oggiStr);
  const media6 = spesaMediaMensile(allTransactions, oggiStr, 6);
  const mesiCuscinetto = fondoEmergenza(saldoComplessivo, media6.totale);
  const proiezione = proiezioneMese(allTransactions, oggiStr);
  const anomalie = anomalieCategorie(allTransactions, oggiStr);
  const piccole = piccoleSpese(allTransactions, oggiStr);
  const trend = andamento(allTransactions, oggiStr, 6);
  const tuttiConsigli = suggerimenti({
    tasso, regola, fondo: mesiCuscinetto, proiezione, anomalie, piccole, fissi, mediaEntrate: media6.entrate,
    settimana: abitudiniSettimana(allTransactions, oggiStr), annoScorso: confrontoAnnoScorso(allTransactions, oggiStr),
    inCalo: categorieInCalo(allTransactions, oggiStr), budgetRischio: budgetARischio(budgets, allTransactions, oggiStr), scadenzeSettimana,
  });
  // Consigli nascosti: valgono fino a fine mese (poi i numeri cambiano e possono tornare utili).
  const consigli = tuttiConsigli.filter((c) => nascosti[c.id] !== meseCorrenteStr);
  const nascondi = (id) => {
    const nuovi = { ...nascosti, [id]: meseCorrenteStr };
    setNascosti(nuovi);
    try { localStorage.setItem(`fam-consigli-nascosti-${workspace.id}`, JSON.stringify(nuovi)); } catch { /* pazienza */ }
  };
  const mostraTuttiConsigli = () => {
    setNascosti({});
    try { localStorage.removeItem(`fam-consigli-nascosti-${workspace.id}`); } catch { /* pazienza */ }
  };
  const txOggi = allTransactions.filter((t) => t.date === oggiStr);
  const spesoOggi = txOggi.filter((t) => t.tipo === "uscita").reduce((x, t) => x + Number(t.importo), 0);
  const restaOggi = perGiornoDaQui - spesoOggi;
  const TONI = { allarme: C.red, attenzione: C.amber, info: C.sky, ok: C.green };
  const radar = riepilogoRadar(rilevaRicorrenti(allTransactions, oggiStr), oggiStr);
  const nomeMeseBreve = nomeMese.split(" ")[0].toLowerCase();

  return (
    <div>
      <PageTitle title="Finanza" subtitle={nomeMese} />

      {loading ? (
        <SkeletonPage />
      ) : allTransactions.length === 0 ? (
        <EmptyState icon={Wallet} title="Inizia a registrare"
          text="Aggiungi la prima spesa o entrata con il + in basso, oppure importa il tuo file Excel da Categorie." />
      ) : (
        <>
          {/* ===== 1. Consuntivi: da sempre → mese → oggi (scorrendo di lato) ===== */}
          <Carousel label="Consuntivi" titoli={["Da sempre", `${nomeMese.split(" ")[0]}`, "Oggi"]}>
            <Slide titolo="Consuntivo complessivo" accento={C.purple} azione="Storico" onAzione={() => navigate("/app/finanza/storico")}>
              <div style={{ margin: "2px 0 4px" }}><Importo valore={saldoComplessivo} segno="piu-meno" size={34} color={saldoComplessivo >= 0 ? C.green : C.red} /></div>
              <div style={{ fontSize: 13, color: C.muted, marginBottom: 12 }}>
                {mesiStorici} {mesiStorici === 1 ? "mese" : "mesi"}{primaData ? ` dal ${dataBreve(primaData).toLowerCase()}` : ""}
                {entrateComplessive > 0 && <> · messo da parte il <strong style={{ color: C.text }}>{Math.round((saldoComplessivo / entrateComplessive) * 100)}%</strong></>}
              </div>
              <RigheTotali entrate={entrateComplessive} uscite={speseComplessive} onApri={(tipo, l, col) => setElenco({ titolo: l, colore: col, ambito: "sempre", filtro: (t) => t.tipo === tipo })} />
              <div className="flex justify-between" style={{ fontSize: 13, marginTop: 10, color: C.muted }}>
                <span>Media al mese</span>
                <span style={{ fontWeight: 700, color: saldoComplessivo >= 0 ? C.green : C.red }}>{euro(mesiStorici ? saldoComplessivo / mesiStorici : 0)}</span>
              </div>
            </Slide>

            <Slide titolo={`Saldo di ${nomeMeseBreve}`} accento={saldo >= 0 ? C.green : C.red} azione="Riepilogo" onAzione={() => setRiepilogoAperto(true)}>
              <div style={{ margin: "2px 0 4px" }}><Importo valore={saldo} segno="piu-meno" size={34} color={saldo >= 0 ? C.green : C.red} /></div>
              {hasPrevData && (
                <div className="flex items-center gap-1.5" style={{ fontSize: 13, color: C.muted, marginBottom: 12 }}>
                  {deltaSaldo >= 0 ? <TrendingUp size={15} style={{ color: C.green }} /> : <TrendingDown size={15} style={{ color: C.red }} />}
                  <span><strong style={{ color: deltaSaldo >= 0 ? C.green : C.red }}>{euro(deltaSaldo)}</strong> rispetto a {meseLabelFull(prevMonthStr()).split(" ")[0].toLowerCase()}</span>
                </div>
              )}
              <RigheTotali entrate={entrate} uscite={spese} onApri={(tipo, l, col) => setElenco({ titolo: l, colore: col, ambito: "mese", filtro: (t) => t.tipo === tipo })} />
              <div className="flex justify-between" style={{ fontSize: 13, marginTop: 10, color: C.muted }}>
                <span>Previsto a fine mese</span>
                <span style={{ fontWeight: 700, color: proiezione.saldoPrevisto >= 0 ? C.green : C.red }}>{euro(proiezione.saldoPrevisto)}</span>
              </div>
            </Slide>

            <Slide titolo="Oggi" accento={restaOggi >= 0 ? C.sky : C.red}>
              <button type="button" onClick={() => txOggi.length > 0 && setElenco({ titolo: "Oggi", colore: C.red, ambito: "oggi", filtro: () => true })}
                aria-label="Vedi i movimenti di oggi" className="w-full text-left"
                style={{ display: "block", background: "none", border: "none", padding: 0, color: "inherit", cursor: txOggi.length ? "pointer" : "default" }}>
                <div style={{ margin: "2px 0 4px" }}>
                  <Importo valore={-spesoOggi} size={34} color={spesoOggi ? C.red : C.text} senzaZeri={!spesoOggi} />
                </div>
                <div style={{ fontSize: 13, color: C.muted, marginBottom: 12 }}>
                  spesi oggi in {txOggi.length} {txOggi.length === 1 ? "movimento" : "movimenti"}{txOggi.length > 0 ? " · tocca per vederli" : ""}
                </div>
              </button>
              <Progress auto value={spesoOggi} max={Math.max(perGiornoDaQui, 0.01)} label="Budget di oggi" right={`${euroPlain(Math.max(perGiornoDaQui, 0))}`} />
              <div style={{ fontSize: 14, marginTop: 10, color: restaOggi >= 0 ? C.text : C.red, fontWeight: 600 }}>
                {perGiornoDaQui <= 0 ? "Questo mese il budget è già finito." : restaOggi >= 0 ? `Puoi ancora spendere ${euroPlain(restaOggi)} oggi` : `Oggi sei oltre di ${euroPlain(-restaOggi)}`}
              </div>
            </Slide>
          </Carousel>

          {/* ===== 2. Analisi: come state andando (scorrendo di lato) ===== */}
          <SectionHeader title="Come state andando" color={C.sky} />
          <Carousel label="Analisi" titoli={["Capacità di spesa", "Fine mese", "Risparmio", "Regola 50/30/20", "Cuscinetto", "Spese fisse", "Andamento"]}>
            <Slide titolo="Da oggi a fine mese puoi spendere">
              <div className="display" style={{ fontSize: 28, fontWeight: 700, color: perGiornoDaQui >= 0 ? C.text : C.red, margin: "2px 0 12px" }}>
                {perGiornoDaQui >= 0 ? <><Importo valore={perGiornoDaQui} size={28} /> <span style={{ fontSize: 15, color: C.muted, fontWeight: 600 }}>al giorno</span></> : `oltre di ${euroPlain(Math.abs(residuoMese))}`}
              </div>
              <Progress auto value={speseMese} max={budgetMese} label={`Speso ${euroPlain(speseMese)}`} right={`su ${euroPlain(budgetMese)}`} />
              <Hint style={{ marginTop: 8 }}>{giorniRimanenti === 1 ? "Ultimo giorno del mese" : `${giorniRimanenti} giorni rimasti`} · entrano in media {euroPlain(baseGiornaliera)} al giorno</Hint>
              <button onClick={() => setDettagliCapacita((v) => !v)} aria-expanded={dettagliCapacita} className="flex items-center gap-1"
                style={{ marginTop: 6, minHeight: 40, fontSize: 13, fontWeight: 700, color: C.purple, background: "none", border: "none", padding: 0 }}>
                {dettagliCapacita ? "Nascondi il calcolo" : "Come è calcolato"}
                <ChevronRight size={15} style={{ transform: dettagliCapacita ? "rotate(-90deg)" : "rotate(90deg)" }} />
              </button>
              {dettagliCapacita && (
                <>
                  <Hint style={{ marginBottom: 10 }}>Budget del mese = media giornaliera delle entrate fisse × giorni del mese. Sono fisse le categorie di entrata segnate così in Finanza → Categorie (stipendi, pensioni, assegni); le entrate occasionali non contano.</Hint>
                  <TabellaDettagli righe={[
                    ["Spesa al giorno", spesaMediaMese, spesaMediaComplessiva, C.red],
                    ["Entrate al giorno", capacitaMese, capacitaComplessiva, C.green],
                    ["Entrate fisse al giorno", capacitaStandardMese, capacitaStandardComplessiva, C.sky],
                    ["Margine al giorno", rapportoMese, rapportoComplessivo, null],
                  ]} />
                  <Hint style={{ marginTop: 8 }}>Margine da sempre sulle sole entrate fisse: <strong style={{ color: rapportoStandardComplessivo >= 0 ? C.green : C.red }}>{euro(rapportoStandardComplessivo)}</strong> al giorno.</Hint>
                </>
              )}
            </Slide>

            <Slide titolo="Previsione di fine mese">
              <div className="display" style={{ fontSize: 28, fontWeight: 700, margin: "2px 0 2px" }}>{euroPlain(proiezione.previsto)}</div>
              <div style={{ fontSize: 13, color: C.muted, marginBottom: 12 }}>di uscite, al ritmo di questi giorni</div>
              <Progress auto value={proiezione.previsto} max={Math.max(proiezione.mediaUscite, 1)} label="Rispetto alla vostra media" right={euroPlain(proiezione.mediaUscite)} />
              <div style={{ fontSize: 14, marginTop: 10, fontWeight: 600, color: proiezione.scostamento > 0.05 ? C.red : C.green }}>
                {proiezione.scostamento == null ? "Ancora pochi dati per un confronto" : proiezione.scostamento > 0.05 ? `${Math.round(proiezione.scostamento * 100)}% sopra la media` : proiezione.scostamento < -0.05 ? `${Math.round(-proiezione.scostamento * 100)}% sotto la media` : "In linea con la media"}
              </div>
              <Hint style={{ marginTop: 4 }}>Saldo previsto: <strong style={{ color: proiezione.saldoPrevisto >= 0 ? C.green : C.red }}>{euro(proiezione.saldoPrevisto)}</strong></Hint>
            </Slide>

            <Slide titolo="Tasso di risparmio">
              <div className="display" style={{ fontSize: 34, fontWeight: 700, margin: "2px 0 2px", color: tasso.dodiciMesi == null ? C.muted : tasso.dodiciMesi >= 0.2 ? C.green : tasso.dodiciMesi >= 0.1 ? C.amber : C.red }}>
                {tasso.dodiciMesi == null ? "—" : `${Math.round(tasso.dodiciMesi * 100)}%`}
              </div>
              <div style={{ fontSize: 13, color: C.muted, marginBottom: 12 }}>delle entrate messo da parte negli ultimi {tasso.mesiConsiderati} mesi</div>
              <Progress value={Math.max(0, tasso.dodiciMesi || 0)} max={0.3} color={(tasso.dodiciMesi || 0) >= 0.2 ? C.green : C.amber} label="Obiettivo consigliato" right="20%" />
              <Hint style={{ marginTop: 10 }}>
                Questo mese finora: <strong style={{ color: C.text }}>{tasso.meseCorrente == null ? "—" : `${Math.round(tasso.meseCorrente * 100)}%`}</strong>. Sotto il 10% basta un imprevisto per andare in difficoltà; sopra il 20% si costruisce davvero.
              </Hint>
            </Slide>

            <Slide titolo="Regola 50/30/20">
              {!regola ? <Hint>Servono almeno un mese completo con entrate.</Hint> : (
                <>
                  <Hint style={{ marginBottom: 12 }}>Ultimi {regola.mesi} mesi, in percentuale sulle entrate. Il riferimento: metà alle necessità, un terzo ai desideri, un quinto da parte.</Hint>
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <Progress value={regola.necessita} max={1} color={regola.necessita > 0.55 ? C.amber : C.sky} label="Necessità" right={`${Math.round(regola.necessita * 100)}% · max 50%`} />
                    <Progress value={regola.desideri} max={1} color={regola.desideri > 0.3 ? C.amber : C.violet} label="Desideri" right={`${Math.round(regola.desideri * 100)}% · max 30%`} />
                    <Progress value={Math.max(0, regola.risparmio)} max={1} color={regola.risparmio >= 0.2 ? C.green : C.red} label="Risparmio" right={`${Math.round(regola.risparmio * 100)}% · min 20%`} />
                    <Hint>Necessità: casa, spesa, salute, auto, scuola. Desideri: svago, ristoranti, bar, viaggi, regali.</Hint>
                    {regola.altro > 0.02 && <Hint>Non classificate: {Math.round(regola.altro * 100)}% (categorie dal nome non riconosciuto).</Hint>}
                  </div>
                </>
              )}
            </Slide>

            <Slide titolo="Cuscinetto per gli imprevisti">
              <div className="display" style={{ fontSize: 34, fontWeight: 700, margin: "2px 0 2px", color: mesiCuscinetto == null ? C.muted : mesiCuscinetto >= 6 ? C.green : mesiCuscinetto >= 3 ? C.sky : C.amber }}>
                {mesiCuscinetto == null ? "—" : `${mesiCuscinetto.toFixed(1).replace(".", ",")} mesi`}
              </div>
              <div style={{ fontSize: 13, color: C.muted, marginBottom: 12 }}>di spese coperte da quanto avete messo da parte</div>
              <Progress value={mesiCuscinetto || 0} max={6} color={(mesiCuscinetto || 0) >= 3 ? C.green : C.amber} label="Obiettivo 3-6 mesi" right="6 mesi" />
              <Hint style={{ marginTop: 10 }}>Calcolato sul saldo da sempre ({euroPlain(Math.max(0, saldoComplessivo))}) e su una spesa media di {euroPlain(media6.totale)} al mese negli ultimi {media6.mesi} mesi.</Hint>
            </Slide>

            <Slide titolo="Spese fisse ogni mese">
              {!fissi ? <Hint>Caricamento…</Hint> : fissi.voci.length === 0 ? (
                <>
                  <div style={{ fontSize: 16, fontWeight: 700, margin: "6px 0 8px" }}>Non ancora registrate</div>
                  <Hint>Affitto, bollette, abbonamenti, rate: inseritele come spese ricorrenti (Finanza → Categorie) o come scadenze che si ripetono. Qui vedrete quanto pesano sulle entrate (meglio sotto il 50%).</Hint>
                  <Button size="sm" variant="ghost" onClick={() => navigate("/app/finanza/categorie")} style={{ marginTop: 6, padding: 0 }}>Aggiungi spese ricorrenti</Button>
                </>
              ) : (
                <>
                  <div className="display" style={{ fontSize: 28, fontWeight: 700, margin: "2px 0 2px" }}>{euroPlain(fissi.totale)}</div>
                  <div style={{ fontSize: 13, color: C.muted, marginBottom: 12 }}>
                    {media6.entrate > 0 ? `il ${Math.round((fissi.totale / media6.entrate) * 100)}% delle entrate medie` : "abbonamenti e scadenze che si ripetono"}
                  </div>
                  {fissi.voci.slice(0, 4).map((v) => (
                    <div key={v.nome} className="flex justify-between" style={{ fontSize: 14, padding: "4px 0" }}>
                      <span className="truncate" style={{ minWidth: 0 }}>{v.nome}</span><span style={{ fontWeight: 700, flexShrink: 0, marginLeft: 8 }}>{euroPlain(v.mensile)}</span>
                    </div>
                  ))}
                </>
              )}
            </Slide>

            <Slide titolo="Ultimi 6 mesi">
              <GraficoMesi mesi={trend} inCorso={meseCorrenteStr} />
              <div className="flex" style={{ gap: 14, fontSize: 12, color: C.muted, marginTop: 8 }}>
                <span className="flex items-center gap-1.5"><span style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: C.green }} />Entrate</span>
                <span className="flex items-center gap-1.5"><span style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: C.red }} />Uscite</span>
              </div>
            </Slide>
          </Carousel>

          {/* ===== 3. Consigli ===== */}
          <SectionHeader title={`Consigli per voi · ${consigli.length}`} color={C.amber}
            action={tuttiConsigli.length > consigli.length ? `Nascosti · ${tuttiConsigli.length - consigli.length}` : null} onAction={mostraTuttiConsigli} />
          {consigli.length === 0 ? (
            <Hint style={{ marginBottom: 12 }}>Avete nascosto tutti i consigli di questo mese.</Hint>
          ) : (
            <Carousel label="Consigli" titoli={consigli.map((c) => c.titolo)} larghezza="86%">
              {consigli.map((c) => (
                <Slide key={c.id} accento={TONI[c.tono]} style={{ border: `1px solid ${tint(TONI[c.tono], 0.4)}`, display: "flex", flexDirection: "column" }}>
                  <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 9999, backgroundColor: TONI[c.tono], flexShrink: 0 }} />
                    <span style={{ fontSize: 16, fontWeight: 800 }}>{c.titolo}</span>
                  </div>
                  <div style={{ fontSize: 14, lineHeight: 1.5, color: C.text, flex: 1 }}>{c.testo}</div>
                  <div className="flex items-center justify-between" style={{ marginTop: 12, gap: 8 }}>
                    {c.azione ? <Button size="sm" onClick={() => navigate(c.azione.to)}>{c.azione.label}</Button> : <span />}
                    <Button size="sm" variant="ghost" onClick={() => nascondi(c.id)} style={{ color: C.muted }}>Nascondi</Button>
                  </div>
                </Slide>
              ))}
            </Carousel>
          )}

          <RiepilogoCard onClick={() => setRiepilogoAperto(true)} />
          {radar.attivi > 0 && (
            <button type="button" onClick={() => navigate("/app/finanza/abbonamenti")} className="w-full flex items-center gap-3 text-left"
              style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: 14, marginBottom: 16, color: C.text }}>
              <span style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: tint(C.violet, 0.16), display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Repeat size={18} style={{ color: C.violet }} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="block font-semibold" style={{ fontSize: 15 }}>Abbonamenti e bollette: {euroPlain(radar.alMese)} al mese</span>
                <span className="block truncate" style={{ fontSize: 13, color: radar.aumentati ? C.amber : C.muted }}>
                  {radar.aumentati ? `${radar.aumentati} ${radar.aumentati === 1 ? "è aumentato" : "sono aumentati"} · ` : ""}{radar.aBreve.length ? `in arrivo: ${radar.aBreve.map((r) => r.voce).join(", ")}` : `${radar.attivi} voci, ${euroPlain(radar.allAnno)} l'anno`}
                </span>
              </span>
              <ChevronRight size={18} style={{ color: C.muted }} />
            </button>
          )}

          {/* ===== 4. Budget per categoria ===== */}
          {budgetList.length > 0 && (
            <>
              <SectionHeader title="Budget del mese" color={C.amber} action="Modifica" onAction={() => navigate("/app/finanza/categorie")} />
              <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 16 }}>
                {budgetList.map((b) => (
                  <Progress key={b.macro} auto value={b.speso} max={b.limit}
                    label={b.speso > b.limit ? `${b.macro} · superato` : b.macro}
                    right={`${euroPlain(b.speso)} / ${euroPlain(b.limit)}`} />
                ))}
              </div>
            </>
          )}

          {/* ===== 5. Dove vanno i soldi (scorrendo di lato) ===== */}
          <SectionHeader title="Dove vanno i soldi" color={C.violet} />
          <Segmented value={periodo} onChange={setPeriodo} options={[{ key: "mese", label: "Questo mese" }, { key: "sempre", label: "Da sempre" }]} />
          <Hint style={{ margin: "8px 0 2px" }}>Tocca una voce per vedere i movimenti.</Hint>
          <Carousel label="Dove vanno i soldi" titoli={["Categorie", "Persone", "Metodi"]}>
            <Slide titolo="Categorie principali">
              <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 6 }}>
                {topCategorie.length === 0 && <Hint>Nessuna spesa {daSempre ? "registrata" : "questo mese"}.</Hint>}
                {topCategorie.map(([name, amount]) => (
                  <BarraToccabile key={name} onClick={() => setElenco({ titolo: name, colore: coloreCategoria[name], filtro: (t) => t.tipo === "uscita" && t.macro_categoria === name })}>
                    <Progress value={amount} max={totaleUscitePeriodo || 1} color={coloreCategoria[name]}
                      label={name} right={`${euroPlain(amount)} · ${Math.round((amount / (totaleUscitePeriodo || 1)) * 100)}%`} />
                  </BarraToccabile>
                ))}
              </div>
            </Slide>
            <Slide titolo="Per persona">
              {perPersona.righe.map((r) => (
                <button key={r.id} type="button" onClick={() => setElenco({ titolo: r.nome, colore: r.colore, filtro: (t) => t.member_id === r.id })}
                  className="w-full flex items-center text-left" style={{ gap: 12, margin: "4px 0", padding: "6px 0", background: "none", border: "none", color: C.text }}>
                  <Avatar name={r.nome} color={r.colore} size={36} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="flex justify-between" style={{ fontSize: 15, fontWeight: 600 }}><span>{r.nome}</span><span style={{ color: C.red }}>−{euroPlain(r.spese)}</span></div>
                    <div className="flex justify-between" style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>
                      <span>{perPersona.totaleSpese > 0 ? Math.round((r.spese / perPersona.totaleSpese) * 100) : 0}% delle uscite</span>
                      <span style={{ color: C.green }}>+{euroPlain(r.entrate)}</span>
                    </div>
                  </div>
                </button>
              ))}
            </Slide>
            <Slide titolo="Metodi di pagamento">
              <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 6 }}>
                {topModalita.length === 0 && <Hint>Nessun metodo registrato.</Hint>}
                {topModalita.map(([name, amount]) => (
                  <BarraToccabile key={name} onClick={() => setElenco({ titolo: name, colore: coloreModalita[name], filtro: (t) => t.modalita === name })}>
                    <Progress value={amount} max={totaleModalita} color={coloreModalita[name]} label={name} right={euroPlain(amount)} />
                  </BarraToccabile>
                ))}
              </div>
            </Slide>
          </Carousel>

          {/* ===== 6. Ultimi movimenti ===== */}
          {recenti.length > 0 && (
            <>
              <SectionHeader title="Ultimi movimenti" color={C.sky} action="Vedi tutti" onAction={() => navigate("/app/finanza/mesi")} />
              <ListGroup>
                {recenti.map((t) => (
                  <RigaTransazione key={t.id} t={t} onApri={setEditing} readOnly={isReader}
                    subtitle={t.micro_categoria || t.macro_categoria || "Senza categoria"} rightSub={dataBreve(t.date)} />
                ))}
              </ListGroup>
            </>
          )}

          <SectionHeader title="Anche qui" color={C.green} />
          <ListGroup>
            <ListRow icon={Receipt} color={C.amber} title="Scadenze e pagamenti" subtitle={scadenzeDaPagare > 0 ? `${scadenzeDaPagare} da pagare` : "Tutto pagato"}
              onClick={() => navigate("/app/scadenze")} right={scadenzeDaPagare > 0 ? scadenzeDaPagare : null} rightColor={C.amber} />
            <ListRow icon={PiggyBank} color={C.green} title="Obiettivi di risparmio" subtitle="Metti da parte per qualcosa" onClick={() => navigate("/app/risparmi")} />
          </ListGroup>
        </>
      )}

      {riepilogoAperto && (
        <RiepilogoMeseSheet workspace={workspace} meseIniziale={meseDaProporre(todayLocal())} onClose={() => setRiepilogoAperto(false)} readOnly={isReader} />
      )}
      {elenco && (
        <ElencoMovimentiSheet workspace={workspace} titolo={elenco.titolo} colore={elenco.colore} readOnly={isReader}
          sottotitolo={elenco.ambito === "oggi" ? "oggi" : (elenco.ambito ? elenco.ambito === "sempre" : daSempre) ? "da sempre" : nomeMeseBreve}
          movimenti={(elenco.ambito === "oggi" ? txOggi : (elenco.ambito ? elenco.ambito === "sempre" : daSempre) ? allTransactions : txMeseCorrente).filter(elenco.filtro).sort((a, b) => (b.date || "").localeCompare(a.date || ""))}
          onClose={() => setElenco(null)} onCambiata={() => bumpRefresh?.()} />
      )}
      {editing && (
        <TransactionModal workspace={workspace} existing={editing} zIndex={55} onClose={() => setEditing(null)} onSaved={handleEditDone} onDeleted={handleEditDone} readOnly={isReader} />
      )}
    </div>
  );
}

// Entrate e uscite in due righe a tutta larghezza: i numeri lunghi restano interi.
function RigheTotali({ entrate, uscite, onApri }) {
  return (
    <div style={{ backgroundColor: C.panel2, borderRadius: 16, padding: "4px 14px" }}>
      {[["Entrate", entrate, C.green, "+", "entrata"], ["Uscite", uscite, C.red, "−", "uscita"]].map(([l, v, col, segno, tipo], i) => {
        const Tag = onApri ? "button" : "div";
        return (
          <Tag key={l} type={onApri ? "button" : undefined} onClick={onApri ? () => onApri(tipo, l, col) : undefined} aria-label={onApri ? `${l}: vedi i movimenti` : undefined}
            className="flex justify-between items-center w-full text-left"
            style={{ minHeight: 44, borderTop: i ? `1px solid ${C.border}` : "none", fontSize: 15, background: "none", borderLeft: "none", borderRight: "none", borderBottom: "none", padding: 0, color: "inherit" }}>
            <span style={{ color: C.muted, fontWeight: 600 }}>{l}</span>
            <span style={{ color: col, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 4 }}>{segno}{euroPlain(v)}{onApri && <ChevronRight size={16} style={{ color: C.muted }} />}</span>
          </Tag>
        );
      })}
    </div>
  );
}

// Tabella "questo mese / da sempre" per i dettagli del calcolo.
function TabellaDettagli({ righe }) {
  return (
    <div style={{ borderRadius: 16, border: `1px solid ${C.border}`, overflow: "hidden" }}>
      <div className="flex" style={{ fontSize: 12, color: C.muted, fontWeight: 700, padding: "8px 12px", backgroundColor: C.panel2 }}>
        <span style={{ flex: 1.4 }}></span><span style={{ flex: 1, textAlign: "right" }}>Questo mese</span><span style={{ flex: 1, textAlign: "right" }}>Da sempre</span>
      </div>
      {righe.map(([label, mese, sempre, colore]) => (
        <div key={label} className="flex items-center" style={{ fontSize: 14, padding: "10px 12px", borderTop: `1px solid ${C.border}` }}>
          <span style={{ flex: 1.4, color: C.text }}>{label}</span>
          <span style={{ flex: 1, textAlign: "right", fontWeight: 700, color: colore || (mese >= 0 ? C.green : C.red) }}>{euroPlain(mese)}</span>
          <span style={{ flex: 1, textAlign: "right", fontWeight: 700, color: colore || (sempre >= 0 ? C.green : C.red) }}>{euroPlain(sempre)}</span>
        </div>
      ))}
    </div>
  );
}

/** Una barra di classifica che si può toccare per vedere i movimenti che la compongono. */
function BarraToccabile({ onClick, children }) {
  return (
    <button type="button" onClick={onClick} className="w-full text-left"
      style={{ display: "block", padding: "4px 0", margin: "-4px 0", background: "none", border: "none", color: "inherit", borderRadius: 12 }}>
      {children}
    </button>
  );
}
