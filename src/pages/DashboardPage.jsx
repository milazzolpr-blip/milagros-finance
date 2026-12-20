import React, { useEffect, useState } from "react";
import { useOutletContext, useNavigate } from "react-router-dom";
import { Wallet, ListChecks, ChevronRight, ChevronLeft, Receipt, Clock, Baby, Square, CalendarPlus, CheckCircle2 } from "lucide-react";
import { C, euro, euroPlain, todayLocal, tint } from "../theme";
import { SectionHeader, ListGroup, ListRow, Avatar, Hint, Button, Carousel, Slide, SkeletonPage, Importo } from "../components/ds";
import { dataBreve } from "../lib/date";
import { supabase } from "../lib/supabase";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { calcolaCapacita } from "../lib/capacitaGiornaliera";
import { caricaEntrateFisse } from "../lib/entrateFisse";
import OrbitaGiorno from "../components/OrbitaGiorno";
import ConflittiSettimana from "../components/ConflittiSettimana";
import InvitaCard from "../components/InvitaCard";
import { useAuth } from "../contexts/AuthContext";
import { currentMonthLocal, addMonthsToMonth, addDaysISO } from "../lib/date";

const MODULO_COLOR = { calendario: C.violet, finanza: C.green, scadenze: C.amber, turni: C.sky, figli: C.orange, liste: C.fuchsia };
const MODULO_ICON = { scadenze: Receipt, turni: Clock, figli: Baby, calendario: CalendarPlus, finanza: Wallet };

const currentMonthStr = () => currentMonthLocal();
const addGiorni = addDaysISO;

export default function DashboardPage() {
  const { workspace, member, refreshKey, isReader } = useOutletContext();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [nastroOggi, setNastroOggi] = useState([]);
  const [capacita, setCapacita] = useState(null);
  const [settimana, setSettimana] = useState([]);
  const [settimanaAncora, setSettimanaAncora] = useState(todayLocal());
  const [caricandoSettimana, setCaricandoSettimana] = useState(false);
  const [eventiPerGiornoMap, setEventiPerGiornoMap] = useState({});
  const [giornoAnteprima, setGiornoAnteprima] = useState(null);
  const [saldoMese, setSaldoMese] = useState(0);
  const [deltaSaldo, setDeltaSaldo] = useState(null);
  const [saldoComplessivo, setSaldoComplessivo] = useState(null);
  const [listeCount, setListeCount] = useState(0);
  const [listeAnteprima, setListeAnteprima] = useState([]);
  const [articoliDaFare, setArticoliDaFare] = useState(0);
  const [scadenzeDaPagare, setScadenzeDaPagare] = useState(0);
  const [prossimeScadenze, setProssimeScadenze] = useState([]);
  const [turniOggiPerPersona, setTurniOggiPerPersona] = useState([]);
  const [entitaCount, setEntitaCount] = useState(0);
  const [attivitaProssime, setAttivitaProssime] = useState(0);
  const [prossimeAttivitaFigli, setProssimeAttivitaFigli] = useState([]);

  const moduli = workspace?.moduli_attivi || {};
  const oggi = todayLocal();
  const fineSettimana = addGiorni(oggi, 6);

  const caricaAnteprimaListe = React.useCallback(async () => {
    const [{ data }, { count }] = await Promise.all([
      supabase
        .from("liste_articoli")
        .select("id, testo, completato, liste!inner(workspace_id, nome)")
        .eq("liste.workspace_id", workspace.id)
        .eq("completato", false)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("liste_articoli")
        .select("id, liste!inner(workspace_id)", { count: "exact", head: true })
        .eq("liste.workspace_id", workspace.id)
        .eq("completato", false),
    ]);
    setListeAnteprima(data || []);
    setArticoliDaFare(count || 0);
  }, [workspace, refreshKey]);

  const toggleAnteprimaArticolo = async (id) => {
    setListeAnteprima((prev) => prev.filter((a) => a.id !== id));
    setArticoliDaFare((prev) => Math.max(0, prev - 1));
    const { error } = await supabase.from("liste_articoli").update({ completato: true }).eq("id", id);
    if (error) caricaAnteprimaListe();
  };

  useEffect(() => {
    if (!workspace) return;
    let cancelled = false;

    async function load() {
      const jobs = [];

      // ---------- Nastro del giorno + settimana a colpo d'occhio: un'unica finestra di 7 giorni ----------
      if (moduli.calendario !== false) {
        jobs.push(
          Promise.all([
            supabase.from("scadenze").select("id, titolo, data_scadenza, importo, member_id, stato").eq("workspace_id", workspace.id).eq("stato", "da_pagare").gte("data_scadenza", oggi).lte("data_scadenza", fineSettimana),
            moduli.turni ? supabase.from("turni_assegnati").select("id, data, ora_inizio, ora_fine, modalita, member_id, aziende(nome)").eq("workspace_id", workspace.id).gte("data", oggi).lte("data", fineSettimana) : Promise.resolve({ data: [] }),
            supabase.from("eventi_generici").select("id, titolo, data, ora_inizio, member_ids").eq("workspace_id", workspace.id).gte("data", oggi).lte("data", fineSettimana),
            moduli.figli ? supabase.from("entita_attivita").select("id, titolo, data, ora, chi_accompagna_ids, chi_riprende_ids, entita_familiari(nome)").eq("workspace_id", workspace.id).gte("data", oggi).lte("data", fineSettimana) : Promise.resolve({ data: [] }),
            supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
          ]).then(([scadRes, turniRes, eventiRes, attRes, memRes]) => {
            if (cancelled) return;
            const membriById = Object.fromEntries((memRes.data || []).map((m) => [m.id, m]));

            const tuttiConAutore = [
              ...(scadRes.data || []).map((s) => ({ tipo: "scadenze", data: s.data_scadenza, ora: "", titolo: s.titolo, sotto: [membriById[s.member_id]?.display_name, s.importo != null ? euroPlain(s.importo) : null].filter(Boolean).join(" · "), autori: [s.member_id].filter(Boolean) })),
              ...(turniRes.data || []).map((t) => ({ tipo: "turni", data: t.data, ora: t.ora_inizio?.slice(0, 5) || "", oraFine: t.ora_fine?.slice(0, 5) || "", titolo: t.modalita === "ferie" ? "Ferie" : `Turno ${t.ora_inizio?.slice(0, 5)}–${t.ora_fine?.slice(0, 5)}`, sotto: [membriById[t.member_id]?.display_name, t.modalita === "smart" ? "Smart working" : t.modalita === "ferie" ? null : t.aziende?.nome].filter(Boolean).join(" · "), autori: [t.member_id].filter(Boolean) })),
              ...(eventiRes.data || []).map((e) => ({ tipo: "calendario", data: e.data, ora: e.ora_inizio?.slice(0, 5) || "", titolo: e.titolo, sotto: (e.member_ids || []).map((id) => membriById[id]?.display_name).filter(Boolean).join(", "), autori: e.member_ids || [] })),
              ...(attRes.data || []).map((a) => ({ tipo: "figli", data: a.data, ora: a.ora?.slice(0, 5) || "", titolo: a.titolo, sotto: a.entita_familiari?.nome || "", autori: [...(a.chi_accompagna_ids || []), ...(a.chi_riprende_ids || [])] })),
            ];

            // preferenza personale, indipendente per ciascun account: mostro anche gli
            // elementi degli altri membri, oppure solo i miei (in cui compaio come autore)
            const mostraAltri = member?.nastro_mostra_altri !== false;
            const tutti = mostraAltri ? tuttiConAutore : tuttiConAutore.filter((e) => e.autori.length === 0 || e.autori.includes(member?.id));

            setNastroOggi(tutti.filter((e) => e.data === oggi).sort((a, b) => (a.ora || "99:99").localeCompare(b.ora || "99:99")));

            const idsDaMostrare = [member?.id, ...(member?.turni_visibili_ids || [])].filter(Boolean);
            const turniDiOggi = (turniRes.data || []).filter((t) => t.data === oggi);
            const perPersona = idsDaMostrare.map((id) => ({
              memberId: id,
              nome: id === member?.id ? "Tu" : (membriById[id]?.display_name || "?"),
              colore: id === member?.id ? (member?.colore || C.purple) : (membriById[id]?.colore || C.purple),
              turno: turniDiOggi.find((t) => t.member_id === id) || null,
            }));
            setTurniOggiPerPersona(perPersona);
          })
        );
      }

      if (moduli.finanza !== false) {
        jobs.push(
          Promise.all([
            fetchAllTransactions(workspace.id, { mese: currentMonthStr() }),
            fetchAllTransactions(workspace.id, { mese: addMonthsToMonth(currentMonthLocal(), -1) }),
            fetchAllTransactions(workspace.id),
            caricaEntrateFisse(workspace.id),
          ]).then(([tx, txPrev, txTutte, fisse]) => {
            if (cancelled) return;
            const entrate = tx.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0);
            const spese = tx.filter((t) => t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0);
            setSaldoMese(entrate - spese);
            if (txPrev.length > 0) {
              const entratePrev = txPrev.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0);
              const spesePrev = txPrev.filter((t) => t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0);
              setDeltaSaldo((entrate - spese) - (entratePrev - spesePrev));
            }
            const entrateTutte = txTutte.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0);
            const speseTutte = txTutte.filter((t) => t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0);
            setSaldoComplessivo(entrateTutte - speseTutte);
            setCapacita(calcolaCapacita(txTutte, oggi, fisse));
          })
        );
      }
      if (moduli.liste) {
        jobs.push(
          supabase.from("liste").select("id", { count: "exact", head: true }).eq("workspace_id", workspace.id)
            .then(({ count }) => { if (!cancelled) setListeCount(count || 0); })
        );
        jobs.push(caricaAnteprimaListe());
      }
      if (moduli.scadenzePagamenti !== false) {
        jobs.push(
          Promise.all([
            supabase.from("scadenze").select("id", { count: "exact", head: true }).eq("workspace_id", workspace.id).eq("stato", "da_pagare"),
            supabase.from("scadenze").select("id, titolo, data_scadenza, importo, member_id, workspace_members(display_name)").eq("workspace_id", workspace.id).eq("stato", "da_pagare").order("data_scadenza", { ascending: true }).limit(5),
          ]).then(([countRes, nextRes]) => {
            if (cancelled) return;
            setScadenzeDaPagare(countRes.count || 0);
            setProssimeScadenze(nextRes.data || []);
          })
        );
      }
      if (moduli.figli) {
        jobs.push(
          Promise.all([
            supabase.from("entita_familiari").select("id", { count: "exact", head: true }).eq("workspace_id", workspace.id),
            supabase.from("entita_attivita").select("id", { count: "exact", head: true }).eq("workspace_id", workspace.id).gte("data", oggi),
            supabase.from("entita_attivita").select("id, titolo, data, ora, entita_familiari(nome)").eq("workspace_id", workspace.id).gte("data", oggi).order("data", { ascending: true }).order("ora", { ascending: true }).limit(5),
          ]).then(([e, a, lista]) => { if (!cancelled) { setEntitaCount(e.count || 0); setAttivitaProssime(a.count || 0); setProssimeAttivitaFigli(lista.data || []); } })
        );
      }

      await Promise.all(jobs);
      if (!cancelled) setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [workspace, member, refreshKey]); // eslint-disable-line

  // ---------- La settimana a colpo d'occhio: finestra indipendente, navigabile avanti/indietro ----------
  useEffect(() => {
    if (!workspace || moduli.calendario === false) return;
    let cancelled = false;
    const fineFinestra = addGiorni(settimanaAncora, 6);

    async function caricaSettimana() {
      setCaricandoSettimana(true);
      const [scadRes, turniRes, eventiRes, attRes, memRes] = await Promise.all([
        supabase.from("scadenze").select("id, titolo, data_scadenza, importo, member_id, stato").eq("workspace_id", workspace.id).eq("stato", "da_pagare").gte("data_scadenza", settimanaAncora).lte("data_scadenza", fineFinestra),
        moduli.turni ? supabase.from("turni_assegnati").select("id, data, ora_inizio, ora_fine, modalita, member_id, aziende(nome)").eq("workspace_id", workspace.id).gte("data", settimanaAncora).lte("data", fineFinestra) : Promise.resolve({ data: [] }),
        supabase.from("eventi_generici").select("id, titolo, data, ora_inizio, member_ids").eq("workspace_id", workspace.id).gte("data", settimanaAncora).lte("data", fineFinestra),
        moduli.figli ? supabase.from("entita_attivita").select("id, titolo, data, ora, chi_accompagna_ids, chi_riprende_ids, entita_familiari(nome)").eq("workspace_id", workspace.id).gte("data", settimanaAncora).lte("data", fineFinestra) : Promise.resolve({ data: [] }),
        supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
      ]);
      if (cancelled) return;

      const membriById = Object.fromEntries((memRes.data || []).map((m) => [m.id, m]));
      const tuttiConAutore = [
        ...(scadRes.data || []).map((s) => ({ tipo: "scadenze", data: s.data_scadenza, ora: "", titolo: s.titolo, sotto: [membriById[s.member_id]?.display_name, s.importo != null ? euroPlain(s.importo) : null].filter(Boolean).join(" · "), autori: [s.member_id].filter(Boolean) })),
        ...(turniRes.data || []).map((t) => ({ tipo: "turni", data: t.data, ora: t.ora_inizio?.slice(0, 5) || "", oraFine: t.ora_fine?.slice(0, 5) || "", titolo: t.modalita === "ferie" ? "Ferie" : `Turno ${t.ora_inizio?.slice(0, 5)}–${t.ora_fine?.slice(0, 5)}`, sotto: [membriById[t.member_id]?.display_name, t.modalita === "smart" ? "Smart working" : t.modalita === "ferie" ? null : t.aziende?.nome].filter(Boolean).join(" · "), autori: [t.member_id].filter(Boolean) })),
        ...(eventiRes.data || []).map((e) => ({ tipo: "calendario", data: e.data, ora: e.ora_inizio?.slice(0, 5) || "", titolo: e.titolo, sotto: (e.member_ids || []).map((id) => membriById[id]?.display_name).filter(Boolean).join(", "), autori: e.member_ids || [] })),
        ...(attRes.data || []).map((a) => ({ tipo: "figli", data: a.data, ora: a.ora?.slice(0, 5) || "", titolo: a.titolo, sotto: a.entita_familiari?.nome || "", autori: [...(a.chi_accompagna_ids || []), ...(a.chi_riprende_ids || [])] })),
      ];

      const mostraAltri = member?.nastro_mostra_altri !== false;
      const tutti = mostraAltri ? tuttiConAutore : tuttiConAutore.filter((e) => e.autori.length === 0 || e.autori.includes(member?.id));

      const perGiorno = {};
      tutti.forEach((e) => { if (!perGiorno[e.data]) perGiorno[e.data] = []; perGiorno[e.data].push(e); });
      Object.values(perGiorno).forEach((lista) => lista.sort((a, b) => (a.ora || "99:99").localeCompare(b.ora || "99:99")));
      setEventiPerGiornoMap(perGiorno);
      const giorni = Array.from({ length: 7 }, (_, i) => addGiorni(settimanaAncora, i));
      setSettimana(giorni.map((data) => ({ data, tipi: [...new Set((perGiorno[data] || []).map((e) => e.tipo))] })));
      setCaricandoSettimana(false);
    }
    caricaSettimana();
    return () => { cancelled = true; };
  }, [settimanaAncora, workspace, member, refreshKey]); // eslint-disable-line

  const settimanaPrecedente = () => { setGiornoAnteprima(null); setSettimanaAncora((a) => addGiorni(a, -7)); };
  const settimanaSuccessiva = () => { setGiornoAnteprima(null); setSettimanaAncora((a) => addGiorni(a, 7)); };
  const tornaSettimanaOggi = () => { setGiornoAnteprima(null); setSettimanaAncora(todayLocal()); };

  if (!workspace) return null;

  return (
    <div>
      <div style={{ fontSize: 14, color: C.muted, fontWeight: 500 }}>Ciao{member?.display_name ? ` ${member.display_name}` : ""}, oggi è</div>
      <h1 style={{ fontSize: 26, fontWeight: 700, margin: "2px 0 0" }}>
        {(() => { const t = new Date(oggi + "T00:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }); return t[0].toUpperCase() + t.slice(1); })()}
      </h1>

      {loading ? (
        <SkeletonPage righe={3} />
      ) : (
        <>
          <InvitaCard workspace={workspace} member={member} userId={user?.id} />
          <OrbitaGiorno
            impegni={moduli.calendario !== false ? nastroOggi.map((it) => ({ ...it, colore: MODULO_COLOR[it.tipo] })) : []}
            capacita={moduli.finanza !== false ? capacita : null}
            onCentro={() => navigate("/app/finanza")}
          />

          {moduli.calendario !== false && (
            <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: "6px 6px", marginBottom: 8 }}>
              {nastroOggi.length === 0 && (
                <div style={{ padding: "14px 12px", fontSize: 14, color: C.muted }}>
                  Giornata libera: nessun impegno oggi. Usa il <strong style={{ color: C.purple }}>+</strong> per aggiungerne uno.
                </div>
              )}
              {nastroOggi.map((item, i) => {
                const colore = MODULO_COLOR[item.tipo];
                const Icon = MODULO_ICON[item.tipo];
                const dest = item.tipo === "finanza" ? "/app/finanza" : item.tipo === "figli" ? "/app/attivita" : item.tipo === "scadenze" ? "/app/scadenze" : "/app/calendario";
                return (
                  <button key={i} onClick={() => navigate(dest)} className="w-full flex items-center gap-3 text-left"
                    style={{ minHeight: 56, padding: "8px 10px", borderRadius: 16, border: "none", background: "none" }}>
                    <span style={{ width: 46, flexShrink: 0, fontSize: 14, fontWeight: 700, color: item.ora ? C.text : C.muted }}>{item.ora || "Oggi"}</span>
                    <span style={{ width: 34, height: 34, borderRadius: 9999, backgroundColor: tint(colore, 0.16), display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Icon size={16} style={{ color: colore }} />
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="block truncate" style={{ fontSize: 15, fontWeight: 600, color: C.text }}>{item.titolo}</span>
                      {item.sotto && <span className="block truncate" style={{ fontSize: 13, color: C.muted }}>{item.sotto}</span>}
                    </span>
                    <ChevronRight size={16} style={{ color: C.muted, flexShrink: 0 }} />
                  </button>
                );
              })}
            </div>
          )}

          {moduli.calendario !== false && <ConflittiSettimana workspace={workspace} moduli={moduli} refreshKey={refreshKey} readOnly={isReader} />}

          {/* ---------- La settimana ---------- */}
          {moduli.calendario !== false && (
            <>
              <SectionHeader title="La settimana" color={C.sky}
                action={settimanaAncora !== oggi ? "Torna a oggi" : "Calendario"}
                onAction={settimanaAncora !== oggi ? tornaSettimanaOggi : () => navigate("/app/calendario")} />
              <div className="flex items-center" style={{ gap: 4, backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: 6, opacity: caricandoSettimana ? 0.55 : 1, transition: "opacity 0.15s" }}>
                <button onClick={settimanaPrecedente} aria-label="Settimana precedente" style={{ width: 36, height: 64, borderRadius: 14, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <ChevronLeft size={20} style={{ color: C.muted }} />
                </button>
                <div className="flex" style={{ flex: 1, justifyContent: "space-between", gap: 2 }}>
                  {settimana.map((g) => {
                    const d = new Date(g.data + "T00:00:00");
                    const isOggi = g.data === oggi;
                    const isAperto = g.data === giornoAnteprima;
                    return (
                      <button key={g.data} onClick={() => setGiornoAnteprima(isAperto ? null : g.data)} aria-pressed={isAperto}
                        aria-label={`${["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"][d.getDay()]} ${d.getDate()}, ${g.tipi.length} tipi di impegni`}
                        className="flex flex-col items-center" style={{ flex: 1, minHeight: 64, gap: 3, justifyContent: "center", borderRadius: 14, border: isOggi && !isAperto ? `1.5px solid ${C.purple}` : "1.5px solid transparent", backgroundColor: isAperto ? C.purple : "transparent" }}>
                        <span style={{ fontSize: 11, color: isAperto ? C.onFill : isOggi ? C.purple : C.muted, fontWeight: 700 }}>{["D", "L", "M", "M", "G", "V", "S"][d.getDay()]}</span>
                        <span style={{ fontSize: 16, color: isAperto ? C.onFill : C.text, fontWeight: isOggi || isAperto ? 800 : 600 }}>{d.getDate()}</span>
                        <span className="flex" style={{ gap: 2, minHeight: 5 }}>
                          {g.tipi.slice(0, 3).map((t, i) => <span key={i} style={{ width: 5, height: 5, borderRadius: 9999, backgroundColor: isAperto ? C.onFill : MODULO_COLOR[t] }} />)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button onClick={settimanaSuccessiva} aria-label="Settimana successiva" style={{ width: 36, height: 64, borderRadius: 14, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <ChevronRight size={20} style={{ color: C.muted }} />
                </button>
              </div>
              {!giornoAnteprima && <Hint style={{ marginTop: 8, textAlign: "center" }}>Tocca un giorno per vedere cosa c'è</Hint>}

              {giornoAnteprima && (() => {
                const eventiGiorno = eventiPerGiornoMap[giornoAnteprima] || [];
                const dAnt = new Date(giornoAnteprima + "T00:00:00");
                return (
                  <ListGroup style={{ marginTop: 8 }}>
                    <div className="flex items-center justify-between" style={{ padding: "6px 12px 4px" }}>
                      <span style={{ fontSize: 15, fontWeight: 700 }}>{["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"][dAnt.getDay()]} {dAnt.getDate()}</span>
                      <Button size="sm" variant="ghost" onClick={() => navigate("/app/calendario")}>Apri nel calendario</Button>
                    </div>
                    {eventiGiorno.length === 0 && <Hint style={{ padding: "4px 12px 12px" }}>Nessun impegno in questo giorno.</Hint>}
                    {eventiGiorno.map((e, i) => (
                      <ListRow key={i} icon={MODULO_ICON[e.tipo]} color={MODULO_COLOR[e.tipo]} title={e.titolo} subtitle={e.sotto || undefined} right={e.ora || null} />
                    ))}
                  </ListGroup>
                );
              })()}
            </>
          )}

          {/* ---------- In casa adesso: una scheda per sezione, scorrendo di lato ---------- */}
          {(() => {
            const schede = [];
            const titoli = [];
            if (moduli.finanza !== false && saldoMese !== null) {
              titoli.push("Soldi");
              schede.push(
                <Slide key="soldi" titolo="Soldi" azione="Finanza" onAzione={() => navigate("/app/finanza")} accento={saldoMese >= 0 ? C.green : C.red}>
                  <div style={{ fontSize: 13, color: C.muted }}>Saldo del mese</div>
                  <div style={{ lineHeight: 1.15 }}><Importo valore={saldoMese} segno="piu-meno" size={30} color={saldoMese >= 0 ? C.green : C.red} /></div>
                  {deltaSaldo !== null && <div style={{ fontSize: 13, color: deltaSaldo >= 0 ? C.green : C.red, fontWeight: 600, marginBottom: 10 }}>{euro(deltaSaldo)} sul mese scorso</div>}
                  {saldoComplessivo !== null && (
                    <div className="flex justify-between" style={{ fontSize: 14, paddingTop: 10, borderTop: `1px solid ${C.border}` }}>
                      <span style={{ color: C.muted }}>Saldo da sempre</span>
                      <span style={{ fontWeight: 800, color: saldoComplessivo >= 0 ? C.green : C.red }}>{euro(saldoComplessivo)}</span>
                    </div>
                  )}
                </Slide>
              );
            }
            if (moduli.turni && turniOggiPerPersona.length > 0) {
              titoli.push("Turni di oggi");
              schede.push(
                <Slide key="turni" titolo="Turni di oggi" azione="Calendario" onAzione={() => navigate("/app/calendario")}>
                  {turniOggiPerPersona.map((p) => (
                    <ListRow key={p.memberId} style={{ padding: "6px 0" }} leading={<Avatar name={p.nome} color={p.colore} size={36} />} title={p.nome}
                      subtitle={p.turno ? (p.turno.modalita === "ferie" ? "In ferie" : p.turno.modalita === "smart" ? "Smart working" : (p.turno.aziende?.nome || "In sede")) : "Nessun turno"}
                      right={p.turno ? (p.turno.modalita === "ferie" ? "Ferie" : `${p.turno.ora_inizio?.slice(0, 5)}–${p.turno.ora_fine?.slice(0, 5)}`) : "Libero"}
                      rightColor={p.turno ? (p.turno.modalita === "ferie" ? C.amber : C.text) : C.green} />
                  ))}
                </Slide>
              );
            }
            if (moduli.scadenzePagamenti !== false) {
              titoli.push("Da pagare");
              schede.push(
                <Slide key="scadenze" titolo={scadenzeDaPagare > 0 ? `Da pagare · ${scadenzeDaPagare}` : "Da pagare"} azione="Scadenze" onAzione={() => navigate("/app/scadenze")}>
                  {prossimeScadenze.length === 0 && <ListRow style={{ padding: "6px 0" }} icon={CheckCircle2} color={C.green} title="Tutto pagato" subtitle="Nessuna scadenza in sospeso" />}
                  {prossimeScadenze.slice(0, 4).map((x) => {
                    const scaduta = x.data_scadenza < oggi;
                    return (
                      <ListRow key={x.id} style={{ padding: "6px 0" }} icon={Receipt} color={scaduta ? C.red : C.amber}
                        title={x.titolo} subtitle={`${scaduta ? "Scaduta · " : ""}${dataBreve(x.data_scadenza)}`}
                        right={x.importo != null ? euroPlain(x.importo) : null} rightColor={scaduta ? C.red : C.text} />
                    );
                  })}
                </Slide>
              );
            }
            if (moduli.figli) {
              titoli.push(workspace.nome_modulo_figli || "Figli");
              schede.push(
                <Slide key="figli" titolo={workspace.nome_modulo_figli || "Figli"} azione={attivitaProssime > 0 ? `Tutte · ${attivitaProssime}` : "Apri"} onAzione={() => navigate("/app/attivita")}>
                  {entitaCount === 0 && <ListRow style={{ padding: "6px 0" }} icon={Baby} color={C.orange} title="Aggiungi il primo" subtitle="Figli, animali o chiunque segui" />}
                  {entitaCount > 0 && prossimeAttivitaFigli.length === 0 && <ListRow style={{ padding: "6px 0" }} icon={Baby} color={C.orange} title="Niente in programma" subtitle="Aggiungi un'attività con il +" />}
                  {prossimeAttivitaFigli.slice(0, 4).map((x) => (
                    <ListRow key={x.id} style={{ padding: "6px 0" }} icon={Baby} color={C.orange} title={x.titolo} subtitle={x.entita_familiari?.nome || undefined}
                      right={dataBreve(x.data)} rightSub={x.ora?.slice(0, 5) || null} />
                  ))}
                </Slide>
              );
            }
            if (moduli.liste) {
              titoli.push("Liste");
              schede.push(
                <Slide key="liste" titolo={articoliDaFare > 0 ? `Da fare · ${articoliDaFare}` : "Liste"} azione={listeCount > 0 ? "Apri" : "Crea"} onAzione={() => navigate("/app/attivita")}>
                  {listeCount === 0 && <ListRow style={{ padding: "6px 0" }} icon={ListChecks} color={C.fuchsia} title="Nessuna lista ancora" subtitle="Spesa, regali, cose da fare" />}
                  {listeCount > 0 && listeAnteprima.length === 0 && <ListRow style={{ padding: "6px 0" }} icon={CheckCircle2} color={C.green} title="Tutto fatto" subtitle="Niente in sospeso" />}
                  {listeAnteprima.slice(0, 4).map((x) => (
                    <ListRow key={x.id} style={{ padding: "4px 0" }}
                      leading={
                        <button onClick={() => toggleAnteprimaArticolo(x.id)} aria-label={`Segna "${x.testo}" come fatto`}
                          style={{ width: 40, height: 40, borderRadius: 12, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginLeft: -8 }}>
                          <Square size={22} style={{ color: C.fuchsia }} />
                        </button>
                      }
                      title={x.testo} subtitle={x.liste?.nome} />
                  ))}
                </Slide>
              );
            }
            if (!schede.length) return null;
            return (
              <>
                <SectionHeader title="In casa adesso" color={C.purple} />
                <Carousel label="In casa adesso" titoli={titoli}>{schede}</Carousel>
              </>
            );
          })()}
        </>
      )}
    </div>
  );
}
