import React, { useEffect, useState } from "react";
import { useOutletContext, useNavigate } from "react-router-dom";
import { ArrowUpRight, ArrowDownRight, ChevronRight, TrendingUp, TrendingDown, PiggyBank, Receipt, CalendarCheck, Wallet } from "lucide-react";
import { C, euro, euroPlain, todayLocal, meseLabelFull, tint } from "../theme";
import { PageTitle, SectionHeader, Segmented, Stat, Progress, ListGroup, ListRow, Avatar, EmptyState, Hint } from "../components/ds";
import { supabase } from "../lib/supabase";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { currentMonthLocal, addMonthsToMonth, dataBreve } from "../lib/date";
import TransactionModal from "../components/TransactionModal";
import RiepilogoMeseSheet from "../components/RiepilogoMeseSheet";
import { meseDaProporre } from "../lib/riepilogoMese";
import { calcolaCapacita } from "../lib/capacitaGiornaliera";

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

  useEffect(() => {
    if (!workspace) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      const [tx, prevTx, allTx, { data: mem }, { data: cats }] = await Promise.all([
        fetchAllTransactions(workspace.id, { mese: currentMonthStr() }),
        fetchAllTransactions(workspace.id, { mese: prevMonthStr() }),
        fetchAllTransactions(workspace.id),
        supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
        supabase.from("category_mappings").select("macro_categoria, monthly_limit, alert_thresholds_monthly").eq("workspace_id", workspace.id),
      ]);

      if (cancelled) return;
      setTransactions(tx || []);
      setPrevTransactions(prevTx || []);
      setAllTransactions(allTx || []);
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

  // ---------- Metriche di spesa/capacità giornaliera (formule verificate contro il file Excel personale) ----------
  // "Standard" = entrate ricorrenti riconosciute dal testo della voce (stipendio, assegno unico).
  // Non usiamo categoria_entrata: nei dati reali importati da Base44 quel campo non è mai stato
  // valorizzato, quindi si riconosce dal testo — copre "Stipendio Luca", "Stipendio Febbraio 2025",
  // "Assegno Unico"/"Assegno unico", ecc. Tutto il resto (Vendite, Trovati, Rimborsi, lezioni
  // occasionali...) è considerato non-standard.
  const isStandard = (t) => {
    if (t.tipo !== "entrata") return false;
    const voce = (t.voce || "").toLowerCase();
    return voce.includes("stipendio") || voce.includes("assegno unico");
  };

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
  const { baseGiornaliera, budgetMese, giorniRimanenti, residuoMese, perGiornoDaQui } = calcolaCapacita(allTransactions, todayLocal());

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

  return (
    <div>
      <PageTitle title="Finanza" subtitle={nomeMese} />

      {loading ? (
        <div style={{ color: C.muted, fontSize: 14, padding: "40px 0", textAlign: "center" }}>Caricamento…</div>
      ) : allTransactions.length === 0 ? (
        <EmptyState icon={Wallet} title="Inizia a registrare"
          text="Aggiungi la prima spesa o entrata con il + in basso, oppure importa il tuo file Excel da Categorie." />
      ) : (
        <>
          {/* 0. Consuntivo complessivo: il bilancio da quando usate l'app */}
          <button onClick={() => navigate("/app/finanza/storico")} className="w-full text-left" aria-label="Consuntivo complessivo, apri lo storico"
            style={{ borderRadius: 26, padding: 20, marginBottom: 12, border: `1px solid ${C.border}`, color: C.text,
              backgroundColor: C.panel, backgroundImage: `radial-gradient(130% 100% at 0% 0%, ${tint(C.purple, 0.16)}, transparent 60%)` }}>
            <div className="flex items-center justify-between" style={{ gap: 8 }}>
              <span style={{ fontSize: 14, color: C.muted, fontWeight: 600 }}>Consuntivo complessivo</span>
              <span className="flex items-center gap-1" style={{ fontSize: 13, color: C.purple, fontWeight: 700 }}>Storico <ChevronRight size={15} /></span>
            </div>
            <div className="display" style={{ fontSize: 38, fontWeight: 700, color: saldoComplessivo >= 0 ? C.green : C.red, lineHeight: 1.1, margin: "4px 0 2px" }}>{euro(saldoComplessivo)}</div>
            <div style={{ fontSize: 13, color: C.muted, marginBottom: 14 }}>
              {mesiStorici} {mesiStorici === 1 ? "mese" : "mesi"}{primaData ? ` dal ${dataBreve(primaData).toLowerCase()}` : ""}
              {entrateComplessive > 0 && <> · messo da parte il <strong style={{ color: C.text }}>{Math.round((saldoComplessivo / entrateComplessive) * 100)}%</strong> delle entrate</>}
            </div>
            <div className="flex" style={{ gap: 8 }}>
              <Stat label="Entrate" value={euroPlain(entrateComplessive)} color={C.green} style={{ backgroundColor: C.panel2 }} />
              <Stat label="Uscite" value={euroPlain(speseComplessive)} color={C.red} style={{ backgroundColor: C.panel2 }} />
            </div>
            <div className="flex justify-between" style={{ fontSize: 13, marginTop: 10, color: C.muted }}>
              <span>Media al mese</span>
              <span style={{ fontWeight: 700, color: saldoComplessivo >= 0 ? C.green : C.red }}>{euro(mesiStorici ? saldoComplessivo / mesiStorici : 0)}</span>
            </div>
          </button>

          {/* 1. Il mese: saldo, entrate, uscite */}
          <div style={{ borderRadius: 26, padding: 20, marginBottom: 12, backgroundColor: C.panel, border: `1px solid ${C.border}`,
            backgroundImage: `radial-gradient(120% 90% at 100% 0%, ${tint(saldo >= 0 ? C.green : C.red, 0.14)}, transparent 60%)` }}>
            <div style={{ fontSize: 14, color: C.muted, fontWeight: 600 }}>Saldo di {nomeMese.split(" ")[0].toLowerCase()}</div>
            <div className="display" style={{ fontSize: 38, fontWeight: 700, color: saldo >= 0 ? C.green : C.red, lineHeight: 1.1, margin: "4px 0 6px" }}>{euro(saldo)}</div>
            {hasPrevData && (
              <div className="flex items-center gap-1.5" style={{ fontSize: 13, color: C.muted, marginBottom: 14 }}>
                {deltaSaldo >= 0 ? <TrendingUp size={15} style={{ color: C.green }} /> : <TrendingDown size={15} style={{ color: C.red }} />}
                <span><strong style={{ color: deltaSaldo >= 0 ? C.green : C.red }}>{euro(deltaSaldo)}</strong> rispetto a {meseLabelFull(prevMonthStr()).split(" ")[0].toLowerCase()}</span>
              </div>
            )}
            <div className="flex" style={{ gap: 8 }}>
              <Stat label="Entrate" value={euroPlain(entrate)} color={C.green} style={{ backgroundColor: C.panel2 }} />
              <Stat label="Uscite" value={euroPlain(spese)} color={C.red} style={{ backgroundColor: C.panel2 }} />
            </div>
          </div>

          {/* 2. Quanto si può spendere: il numero che guida le scelte di ogni giorno */}
          <div style={{ borderRadius: 22, padding: 18, marginBottom: 12, backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 14, color: C.muted, fontWeight: 600 }}>
              {perGiornoDaQui >= 0 ? "Da oggi a fine mese puoi spendere" : "Questo mese sei oltre la media delle entrate di"}
            </div>
            <div className="display" style={{ fontSize: 30, fontWeight: 700, color: perGiornoDaQui >= 0 ? C.text : C.red, margin: "4px 0 12px" }}>
              {perGiornoDaQui >= 0 ? <>{euroPlain(perGiornoDaQui)} <span style={{ fontSize: 16, color: C.muted, fontWeight: 600 }}>al giorno</span></> : euroPlain(Math.abs(residuoMese))}
            </div>
            <Progress auto value={speseMese} max={budgetMese} label={`Speso ${euroPlain(speseMese)}`} right={`su ${euroPlain(budgetMese)}`} />
            <Hint style={{ marginTop: 8 }}>
              {giorniRimanenti} {giorniRimanenti === 1 ? "giorno rimasto" : "giorni rimasti"} · in media spendete {euroPlain(spesaMediaMese)} al giorno e ne entrano {euroPlain(baseGiornaliera)}
            </Hint>

            <button onClick={() => setDettagliCapacita((v) => !v)} aria-expanded={dettagliCapacita}
              className="w-full flex items-center justify-center gap-1"
              style={{ marginTop: 10, minHeight: 44, fontSize: 14, fontWeight: 700, color: C.purple, background: "none", border: "none" }}>
              {dettagliCapacita ? "Nascondi i dettagli del calcolo" : "Come è calcolato"}
              <ChevronRight size={16} style={{ transform: dettagliCapacita ? "rotate(-90deg)" : "rotate(90deg)", transition: "transform 0.15s" }} />
            </button>

            {dettagliCapacita && (
              <div style={{ marginTop: 6 }}>
                <Hint style={{ marginBottom: 12 }}>
                  Il budget del mese è la media giornaliera delle entrate fisse (stipendi, assegno unico) per i giorni del mese:
                  così non dipende da quando arriva lo stipendio. Vendite, rimborsi e altre entrate occasionali non contano.
                </Hint>
                <TabellaDettagli righe={[
                  ["Spesa media al giorno", spesaMediaMese, spesaMediaComplessiva, C.red],
                  ["Entrate al giorno", capacitaMese, capacitaComplessiva, C.green],
                  ["Entrate fisse al giorno", capacitaStandardMese, capacitaStandardComplessiva, C.sky],
                  ["Margine al giorno", rapportoMese, rapportoComplessivo, null],
                ]} />
                <Hint style={{ marginTop: 8 }}>Margine da sempre calcolato sulle sole entrate fisse: <strong style={{ color: rapportoStandardComplessivo >= 0 ? C.green : C.red }}>{euro(rapportoStandardComplessivo)}</strong> al giorno.</Hint>
              </div>
            )}
          </div>

          <RiepilogoCard onClick={() => setRiepilogoAperto(true)} />

          {/* 3. Budget per categoria */}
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

          {/* 4. Classifiche: persone, categorie, metodi */}
          <SectionHeader title="Dove vanno i soldi" color={C.violet} />
          <Segmented value={periodo} onChange={setPeriodo} options={[{ key: "mese", label: "Questo mese" }, { key: "sempre", label: "Da sempre" }]} />

          <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: "16px 18px", marginBottom: 12 }}>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Per persona</div>
            {perPersona.righe.map((r) => (
              <div key={r.nome} className="flex items-center" style={{ gap: 12, marginBottom: 12 }}>
                <Avatar name={r.nome} color={r.colore} size={36} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="flex justify-between" style={{ fontSize: 15, fontWeight: 600 }}>
                    <span>{r.nome}</span>
                    <span style={{ color: C.red }}>−{euroPlain(r.spese)}</span>
                  </div>
                  <div className="flex justify-between" style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>
                    <span>{perPersona.totaleSpese > 0 ? Math.round((r.spese / perPersona.totaleSpese) * 100) : 0}% delle uscite</span>
                    <span style={{ color: C.green }}>+{euroPlain(r.entrate)}</span>
                  </div>
                </div>
              </div>
            ))}
            <div className="flex justify-between" style={{ fontSize: 14, fontWeight: 700, borderTop: `1px solid ${C.border}`, paddingTop: 10 }}>
              <span>Totale</span>
              <span><span style={{ color: C.red }}>−{euroPlain(perPersona.totaleSpese)}</span> <span style={{ color: C.green, marginLeft: 8 }}>+{euroPlain(perPersona.totaleEntrate)}</span></span>
            </div>
          </div>

          <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: "16px 18px", marginBottom: 12, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Categorie principali</div>
            {topCategorie.length === 0 && <Hint>Nessuna spesa {daSempre ? "registrata" : "questo mese"}.</Hint>}
            {topCategorie.map(([name, amount]) => (
              <Progress key={name} value={amount} max={totaleUscitePeriodo || 1} color={coloreCategoria[name]}
                label={name} right={`${euroPlain(amount)} · ${Math.round((amount / (totaleUscitePeriodo || 1)) * 100)}%`} />
            ))}
          </div>

          {topModalita.length > 0 && (
            <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: "16px 18px", marginBottom: 12, display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>Metodi di pagamento</div>
                <Hint style={{ marginTop: 2 }}>Entrate e uscite passate da ciascun metodo</Hint>
              </div>
              {topModalita.map(([name, amount]) => (
                <Progress key={name} value={amount} max={totaleModalita} color={coloreModalita[name]}
                  label={name} right={euroPlain(amount)} />
              ))}
            </div>
          )}

          {/* 5. Ultimi movimenti */}
          {recenti.length > 0 && (
            <>
              <SectionHeader title="Ultimi movimenti" color={C.sky} action="Vedi tutti" onAction={() => navigate("/app/finanza/mesi")} />
              <ListGroup>
                {recenti.map((t) => (
                  <ListRow key={t.id} onClick={() => setEditing(t)} chevron={false}
                    icon={t.tipo === "uscita" ? ArrowDownRight : ArrowUpRight} color={t.tipo === "uscita" ? C.red : C.green}
                    title={t.voce} subtitle={t.micro_categoria || t.macro_categoria || "Senza categoria"}
                    right={`${t.tipo === "uscita" ? "−" : "+"}${euroPlain(t.importo)}`} rightSub={dataBreve(t.date)} rightColor={t.tipo === "uscita" ? C.red : C.green} />
                ))}
              </ListGroup>
            </>
          )}

          {/* 6. Altre sezioni della finanza */}
          <SectionHeader title="Anche qui" color={C.green} />
          <ListGroup>
            <ListRow icon={Receipt} color={C.amber} title="Scadenze e pagamenti" subtitle={scadenzeDaPagare > 0 ? `${scadenzeDaPagare} da pagare` : "Tutto pagato"}
              onClick={() => navigate("/app/scadenze")} right={scadenzeDaPagare > 0 ? scadenzeDaPagare : null} rightColor={C.amber} />
            <ListRow icon={PiggyBank} color={C.green} title="Obiettivi di risparmio" subtitle="Metti da parte per qualcosa"
              onClick={() => navigate("/app/risparmi")} />
          </ListGroup>
        </>
      )}

      {riepilogoAperto && (
        <RiepilogoMeseSheet workspace={workspace} meseIniziale={meseDaProporre(todayLocal())} onClose={() => setRiepilogoAperto(false)} />
      )}
      {editing && (
        <TransactionModal workspace={workspace} existing={editing} zIndex={55} onClose={() => setEditing(null)} onSaved={handleEditDone} onDeleted={handleEditDone} readOnly={isReader} />
      )}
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
