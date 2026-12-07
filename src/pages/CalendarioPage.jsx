import React, { useEffect, useMemo, useState } from "react";
import { useOutletContext, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Circle, Receipt, Clock, Baby, CalendarPlus, ChevronLeft, ChevronRight, Trash2, RefreshCw } from "lucide-react";
import { C, euroPlain, todayLocal, tint } from "../theme";
import { Sheet } from "../components/ui";
import { PageTitle, SectionHeader, Segmented, Chips, ListGroup, ListRow, Button, Hint, SkeletonList } from "../components/ds";
import { useSwipe } from "../lib/useSwipe";
import { deleteWithUndo } from "../lib/deleteWithUndo";
import { supabase } from "../lib/supabase";
import { toISODate, dataBreve } from "../lib/date";
import { pagaScadenza } from "../lib/pagaScadenza";
import ScadenzaSheet from "../components/ScadenzaSheet";
import EventoGenericoSheet from "../components/EventoGenericoSheet";
import TurnoSheet from "../components/TurnoSheet";
import AttivitaFiglioSheet from "../components/AttivitaFiglioSheet";

const COLORE_PER_TIPO = { scadenza: C.amber, turno: C.sky, figlio: C.orange, evento: C.violet };

import TransactionModal from "../components/TransactionModal";
import AddMenuSheet from "../components/AddMenuSheet";
import GoogleCalendarImportSheet from "../components/GoogleCalendarImportSheet";

const GIORNI_SETTIMANA = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"];
const GIORNI_FULL = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];
const MESI = ["", "Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];

function startOfWeek(dateStr, settimanaInizio) {
  const d = new Date(dateStr + "T00:00:00");
  const day = d.getDay();
  const diff = (day - settimanaInizio + 7) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}
const toISO = toISODate; // data locale, vedi lib/date.js
// Somma giorni di calendario (non 24h): corretto anche attraverso il cambio ora legale/solare.
function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }

function buildMonthGrid(dateStr, settimanaInizio) {
  const d = new Date(dateStr + "T00:00:00");
  const primoDelMese = new Date(d.getFullYear(), d.getMonth(), 1);
  const ultimoDelMese = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const inizioGriglia = startOfWeek(toISO(primoDelMese), settimanaInizio);
  const celle = [];
  let cursore = inizioGriglia;
  while (cursore <= ultimoDelMese || celle.length % 7 !== 0) {
    celle.push(toISO(cursore));
    cursore = addDays(cursore, 1);
    if (celle.length > 42) break;
  }
  return { celle, meseCorrente: d.getMonth() };
}

export default function CalendarioPage() {
  const { workspace, member, refreshKey, bumpRefresh, isReader, showToast } = useOutletContext();
  const navigate = useNavigate();
  // ?giorno=YYYY-MM-DD (dalla ricerca) apre il calendario su quel giorno.
  const [params, setParams] = useSearchParams();
  const giornoParam = params.get("giorno");
  const [selectedDate, setSelectedDate] = useState(() => (/^\d{4}-\d{2}-\d{2}$/.test(giornoParam || "") ? giornoParam : todayLocal()));
  useEffect(() => {
    if (!giornoParam) return;
    if (/^\d{4}-\d{2}-\d{2}$/.test(giornoParam)) setSelectedDate(giornoParam);
    setParams((p) => { p.delete("giorno"); return p; }, { replace: true });
  }, [giornoParam, setParams]);
  const [filtroPersona, setFiltroPersona] = useState("tutti");
  const [members, setMembers] = useState([]);
  const [dati, setDati] = useState({ scadenze: [], turni: [], attivita: [], eventi: [] });
  const [loading, setLoading] = useState(true);
  const [apertura, setApertura] = useState(null);
  const [vista, setVista] = useState("mese");
  const [payingId, setPayingId] = useState(null);
  const [addMenuDate, setAddMenuDate] = useState(null);
  const [showGoogle, setShowGoogle] = useState(false); // data per cui si vuole aggiungere qualcosa
  const [nuovoTipo, setNuovoTipo] = useState(null); // tipo scelto dal menu, per la data sopra

  const settimanaInizio = workspace?.settimana_inizio ?? 1;
  const moduli = workspace?.moduli_attivi || {};
  const inizio = useMemo(() => startOfWeek(selectedDate, settimanaInizio), [selectedDate, settimanaInizio]);
  const giorniSettimana = useMemo(() => Array.from({ length: 7 }, (_, i) => toISO(addDays(inizio, i))), [inizio]);
  const meseGrid = useMemo(() => buildMonthGrid(selectedDate, settimanaInizio), [selectedDate, settimanaInizio]);

  const load = React.useCallback(() => {
    if (!workspace) return;
    setLoading(true);
    const da = vista === "mese" ? meseGrid.celle[0] : giorniSettimana[0];
    const a = vista === "mese" ? meseGrid.celle[meseGrid.celle.length - 1] : giorniSettimana[6];
    Promise.all([
      supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
      supabase.from("scadenze").select("*").eq("workspace_id", workspace.id).gte("data_scadenza", da).lte("data_scadenza", a),
      moduli.turni ? supabase.from("turni_assegnati").select("*, aziende(nome)").eq("workspace_id", workspace.id).gte("data", da).lte("data", a) : Promise.resolve({ data: [] }),
      moduli.figli ? supabase.from("entita_attivita").select("*, entita_familiari(nome, tipo, colore, icona)").eq("workspace_id", workspace.id).gte("data", da).lte("data", a) : Promise.resolve({ data: [] }),
      supabase.from("eventi_generici").select("*").eq("workspace_id", workspace.id).gte("data", da).lte("data", a),
    ]).then(([memRes, scadRes, turniRes, attRes, eventRes]) => {
      setMembers(memRes.data || []);
      setDati({ scadenze: scadRes.data || [], turni: turniRes.data || [], attivita: attRes.data || [], eventi: eventRes.data || [] });
      setLoading(false);
    });
  }, [workspace, giorniSettimana, meseGrid, vista, moduli.turni, moduli.figli]);

  useEffect(() => { load(); }, [load, refreshKey]);

  // Scorrendo col dito: sul calendario si cambia mese/settimana, sulla lista del giorno si cambia giorno.
  const swipeCalendario = useSwipe({ onSinistra: () => sposta(1), onDestra: () => sposta(-1) });
  const swipeGiorno = useSwipe({ onSinistra: () => spostaGiorno(1), onDestra: () => spostaGiorno(-1) });

  if (!workspace) return null;
  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));
  const oggi = todayLocal();

  const eventiPerGiorno = (data) => {
    const passaFiltro = (memberId) => filtroPersona === "tutti" || memberId === filtroPersona;
    const list = [
      ...dati.scadenze.filter((s) => s.data_scadenza === data && passaFiltro(s.member_id)).map((s) => ({ tipo: "scadenza", ora: s.stato === "pagato" ? "Pagata" : "", item: s })),
      ...dati.turni.filter((t) => t.data === data && passaFiltro(t.member_id)).map((t) => ({ tipo: "turno", ora: t.ora_inizio?.slice(0, 5), item: t })),
      ...dati.attivita.filter((a) => a.data === data && (filtroPersona === "tutti" || (a.chi_accompagna_ids || []).includes(filtroPersona) || (a.chi_riprende_ids || []).includes(filtroPersona))).map((a) => ({ tipo: "figlio", ora: a.ora?.slice(0, 5) || "", item: a })),
      ...dati.eventi.filter((e) => e.data === data && (filtroPersona === "tutti" || (e.member_ids || []).includes(filtroPersona))).map((e) => ({ tipo: "evento", ora: e.ora_inizio?.slice(0, 5) || "", item: e })),
    ];
    return list.sort((a, b) => (a.ora || "99:99").localeCompare(b.ora || "99:99"));
  };

  const eventiOggi = eventiPerGiorno(selectedDate);
  const dSel = new Date(selectedDate + "T00:00:00");

  const handleSegnaPagato = async (scadenza) => {
    setPayingId(scadenza.id);
    await pagaScadenza({ scadenza, workspace, member, showToast, onVedi: () => navigate("/app/finanza") });
    setPayingId(null);
    load();
    bumpRefresh?.();
  };

  const handleSheetSaved = () => { setApertura(null); load(); bumpRefresh?.(); };

  const ICONE_TIPO = { scadenza: Receipt, turno: Clock, figlio: Baby, evento: CalendarPlus };
  const COLORI_TIPO = { scadenza: C.amber, turno: C.sky, figlio: C.orange, evento: C.violet };

  // Spostamento per mesi veri (non di 28 giorni): si va al primo del mese precedente/successivo,
  // oppure a oggi se è il mese corrente.
  const spostaMese = (delta) => {
    const d = new Date(selectedDate + "T00:00:00");
    const target = new Date(d.getFullYear(), d.getMonth() + delta, 1);
    const isMeseOggi = target.getFullYear() === new Date().getFullYear() && target.getMonth() === new Date().getMonth();
    setSelectedDate(isMeseOggi ? oggi : toISO(target));
  };
  const spostaSettimana = (delta) => setSelectedDate(toISO(addDays(new Date(selectedDate + "T00:00:00"), 7 * delta)));
  const sposta = (delta) => (vista === "mese" ? spostaMese(delta) : spostaSettimana(delta));
  const spostaGiorno = (delta) => setSelectedDate(toISO(addDays(new Date(selectedDate + "T00:00:00"), delta)));
  const titoloGiorno = selectedDate === oggi ? "Oggi" : `${GIORNI_FULL[dSel.getDay()]} ${dSel.getDate()} ${MESI[dSel.getMonth() + 1].toLowerCase()}`;
  const tipiPresenti = [...new Set([...dati.scadenze.length ? ["scadenza"] : [], ...dati.turni.length ? ["turno"] : [], ...dati.attivita.length ? ["figlio"] : [], ...dati.eventi.length ? ["evento"] : []])];
  const NOMI_TIPO = { scadenza: "Scadenze", turno: "Turni", figlio: workspace.nome_modulo_figli || "Figli", evento: "Appuntamenti" };

  const cellaGiorno = (g, { fuoriMese = false, settimana = false } = {}) => {
    const d = new Date(g + "T00:00:00");
    const active = g === selectedDate;
    const isOggi = g === oggi;
    const tipiDelGiorno = [...new Set(eventiPerGiorno(g).map((e) => e.tipo))];
    return (
      <button key={g} onClick={() => setSelectedDate(g)} aria-pressed={active}
        aria-label={`${GIORNI_FULL[d.getDay()]} ${d.getDate()}${tipiDelGiorno.length ? `, ${tipiDelGiorno.length} tipi di impegni` : ""}`}
        className="flex flex-col items-center justify-center" style={{
          flex: settimana ? 1 : undefined, minHeight: settimana ? 68 : 46, gap: 3, borderRadius: 14,
          backgroundColor: active ? C.purple : "transparent",
          border: !active && isOggi ? `1.5px solid ${C.purple}` : "1.5px solid transparent",
          opacity: fuoriMese ? 0.35 : 1,
        }}>
        {settimana && <span style={{ fontSize: 11, color: active ? C.onFill : C.muted, fontWeight: 700 }}>{GIORNI_SETTIMANA[d.getDay()]}</span>}
        <span style={{ fontSize: 16, color: active ? C.onFill : isOggi ? C.purple : C.text, fontWeight: active || isOggi ? 800 : 600 }}>{d.getDate()}</span>
        <span className="flex" style={{ gap: 2, minHeight: 5 }}>
          {tipiDelGiorno.slice(0, 4).map((t) => <span key={t} style={{ width: 5, height: 5, borderRadius: 9999, backgroundColor: active ? C.onFill : COLORE_PER_TIPO[t] }} />)}
        </span>
      </button>
    );
  };

  return (
    <div>
      <PageTitle subtitle="Calendario" title={`${MESI[dSel.getMonth() + 1]} ${dSel.getFullYear()}`}
        action={selectedDate !== oggi ? <Button size="sm" onClick={() => setSelectedDate(oggi)}>Oggi</Button> : null} />

      {members.length > 1 && (
        <Chips style={{ marginBottom: 12 }} value={filtroPersona} onChange={(k) => setFiltroPersona(k || "tutti")}
          options={[{ key: "tutti", label: "Tutti" }, ...members.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || C.purple, dot: true }))]} />
      )}

      <Segmented value={vista} onChange={setVista} options={[{ key: "settimana", label: "Settimana" }, { key: "mese", label: "Mese" }]} />

      <div {...swipeCalendario} style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 24, padding: 8, marginBottom: 8, touchAction: "pan-y" }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 4 }}>
          <button onClick={() => (vista === "mese" ? spostaMese(-1) : spostaSettimana(-1))} aria-label={vista === "mese" ? "Mese precedente" : "Settimana precedente"}
            style={{ width: 44, height: 44, borderRadius: 9999, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <ChevronLeft size={20} style={{ color: C.text }} />
          </button>
          <span style={{ fontSize: 15, fontWeight: 700 }}>
            {vista === "mese" ? `${MESI[dSel.getMonth() + 1]} ${dSel.getFullYear()}` : `Settimana del ${new Date(giorniSettimana[0] + "T00:00:00").getDate()} ${MESI[new Date(giorniSettimana[0] + "T00:00:00").getMonth() + 1].toLowerCase()}`}
          </span>
          <button onClick={() => (vista === "mese" ? spostaMese(1) : spostaSettimana(1))} aria-label={vista === "mese" ? "Mese successivo" : "Settimana successiva"}
            style={{ width: 44, height: 44, borderRadius: 9999, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <ChevronRight size={20} style={{ color: C.text }} />
          </button>
        </div>
        {vista === "settimana" ? (
          <div className="flex" style={{ gap: 2 }}>{giorniSettimana.map((g) => cellaGiorno(g, { settimana: true }))}</div>
        ) : (
          <>
            <div className="grid grid-cols-7" style={{ marginBottom: 2 }}>
              {Array.from({ length: 7 }, (_, i) => GIORNI_SETTIMANA[(Number(settimanaInizio) + i) % 7]).map((g, i) => (
                <div key={i} className="text-center" style={{ fontSize: 12, color: C.muted, fontWeight: 700 }}>{g[0]}</div>
              ))}
            </div>
            <div className="grid grid-cols-7" style={{ gap: 2 }}>
              {meseGrid.celle.map((g) => cellaGiorno(g, { fuoriMese: new Date(g + "T00:00:00").getMonth() !== meseGrid.meseCorrente }))}
            </div>
          </>
        )}
      </div>
      {tipiPresenti.length > 0 && (
        <div className="flex flex-wrap justify-center" style={{ gap: "4px 14px", fontSize: 12, color: C.muted, marginBottom: 4 }}>
          {tipiPresenti.map((t) => (
            <span key={t} className="flex items-center gap-1.5"><span style={{ width: 8, height: 8, borderRadius: 9999, backgroundColor: COLORE_PER_TIPO[t] }} />{NOMI_TIPO[t]}</span>
          ))}
        </div>
      )}

      <SectionHeader title={`${titoloGiorno}${eventiOggi.length ? ` · ${eventiOggi.length}` : ""}`} color={C.purple}
        action={!isReader ? "+ Aggiungi" : null} onAction={() => setAddMenuDate(selectedDate)} />

      {loading && <SkeletonList righe={3} />}
      {!loading && (
        <div {...swipeGiorno} style={{ touchAction: "pan-y" }}>
        <ListGroup style={{ marginBottom: 12 }}>
          {eventiOggi.length === 0 && (
            <ListRow icon={CalendarPlus} color={C.muted} title="Giornata libera"
              subtitle={isReader ? "Nessun impegno" : "Tocca per aggiungere un impegno"} onClick={!isReader ? () => setAddMenuDate(selectedDate) : undefined} />
          )}
          {eventiOggi.map(({ tipo, ora, item }) => {
            const color = COLORI_TIPO[tipo];
            const isPaying = payingId === item.id;
            let titolo, sottotitolo;
            if (tipo === "scadenza") {
              titolo = item.titolo;
              sottotitolo = [item.stato === "pagato" ? "Pagata" : "Da pagare", memberById[item.member_id]?.display_name].filter(Boolean).join(" · ");
            } else if (tipo === "turno") {
              titolo = item.modalita === "ferie" ? "Ferie" : `Turno ${item.ora_inizio?.slice(0, 5)}–${item.ora_fine?.slice(0, 5)}`;
              sottotitolo = [memberById[item.member_id]?.display_name, item.modalita === "smart" ? "Smart working" : item.modalita === "ferie" ? null : item.aziende?.nome].filter(Boolean).join(" · ");
            } else if (tipo === "figlio") {
              titolo = item.titolo;
              sottotitolo = [item.entita_familiari?.nome, item.luogo].filter(Boolean).join(" · ");
            } else {
              titolo = item.titolo;
              const nomiPersone = (item.member_ids || []).map((id) => memberById[id]?.display_name).filter(Boolean).join(", ");
              sottotitolo = [nomiPersone, item.luogo].filter(Boolean).join(" · ");
            }
            const leading = tipo === "scadenza" ? (
              <button onClick={() => !isReader && item.stato === "da_pagare" && handleSegnaPagato(item)} disabled={isReader || item.stato !== "da_pagare" || isPaying}
                aria-label={item.stato === "pagato" ? "Già pagata" : "Segna come pagata"}
                style={{ width: 40, height: 40, borderRadius: 9999, border: "none", backgroundColor: tint(item.stato === "pagato" ? C.green : C.amber, 0.16), display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                {item.stato === "pagato" ? <CheckCircle2 size={20} style={{ color: C.green }} /> : <Circle size={20} style={{ color: C.amber }} />}
              </button>
            ) : null;
            return (
              <ListRow key={`${tipo}-${item.id}`} leading={leading} icon={tipo === "scadenza" ? null : ICONE_TIPO[tipo]} color={color}
                title={titolo} subtitle={sottotitolo || undefined}
                right={tipo === "scadenza" ? (item.importo != null ? euroPlain(item.importo) : null) : (ora || null)}
                onClick={() => setApertura({ tipo, item })} />
            );
          })}
        </ListGroup>
        </div>
      )}
      {!isReader && eventiOggi.some((e) => e.tipo === "scadenza" && e.item.stato === "da_pagare") && (
        <Hint style={{ textAlign: "center" }}>Tocca il cerchio di una scadenza per segnarla pagata: la spesa viene registrata in Finanza.</Hint>
      )}
      <Hint style={{ textAlign: "center", marginTop: 6 }}>Scorri col dito sul calendario per cambiare {vista === "mese" ? "mese" : "settimana"}, sulla lista per cambiare giorno.</Hint>

      {!isReader && (
        <ListGroup style={{ marginTop: 16 }}>
          <ListRow icon={RefreshCw} color={C.sky} title="Google Calendar"
            subtitle={(() => {
              try {
                const p = JSON.parse(localStorage.getItem(`fam-gsync-${workspace.id}-${member?.id}`) || "{}");
                if (!p.ultimaSync) return "Porta qui i tuoi eventi e tienili allineati";
                const ore = Math.round((Date.now() - new Date(p.ultimaSync).getTime()) / 3600000);
                return `Ultima sincronizzazione ${ore < 1 ? "meno di un'ora fa" : ore < 24 ? `${ore} ore fa` : `${Math.round(ore / 24)} giorni fa`}`;
              } catch { return "Porta qui i tuoi eventi e tienili allineati"; }
            })()}
            onClick={() => setShowGoogle(true)} />
        </ListGroup>
      )}
      {showGoogle && <GoogleCalendarImportSheet workspace={workspace} member={member} onClose={() => setShowGoogle(false)} onImported={() => load()} />}

      {apertura?.tipo === "scadenza" && (
        <ScadenzaSheet workspace={workspace} existing={apertura.item} onClose={() => setApertura(null)} onSaved={handleSheetSaved} />
      )}
      {apertura?.tipo === "evento" && (
        <EventoGenericoSheet workspace={workspace} existing={apertura.item} onClose={() => setApertura(null)} onSaved={handleSheetSaved} onDeleted={handleSheetSaved} />
      )}
      {apertura?.tipo === "turno" && !isReader && (
        <TurnoSheet workspace={workspace} member={member} existing={apertura.item} onClose={() => setApertura(null)} onSaved={handleSheetSaved} onDeleted={handleSheetSaved} />
      )}
      {apertura?.tipo === "turno" && isReader && (
        <Sheet title="Turno" onClose={() => setApertura(null)} zIndex={56}>
          <ListRow icon={Clock} color={C.sky}
            title={apertura.item.modalita === "ferie" ? "Ferie" : `${apertura.item.ora_inizio?.slice(0, 5)}–${apertura.item.ora_fine?.slice(0, 5)}`}
            subtitle={[memberById[apertura.item.member_id]?.display_name, apertura.item.aziende?.nome].filter(Boolean).join(" · ")} />
        </Sheet>
      )}
      {apertura?.tipo === "figlio" && !isReader && (
        <AttivitaFiglioSheet workspace={workspace} existing={apertura.item} zIndex={56} onClose={() => setApertura(null)}
          onSaved={() => { setApertura(null); load(); }} onDeleted={() => { setApertura(null); load(); }} />
      )}
      {apertura?.tipo === "figlio" && isReader && (
        <Sheet title={apertura.item.titolo} onClose={() => setApertura(null)} zIndex={56}>
          <ListRow icon={Baby} color={C.orange} title={apertura.item.entita_familiari?.nome || "Attività"}
            subtitle={[dataBreve(apertura.item.data), apertura.item.ora?.slice(0, 5), apertura.item.luogo].filter(Boolean).join(" · ")} />
          {!isReader && (
            <Button full variant="danger" icon={Trash2} style={{ marginTop: 12 }} onClick={async () => {
              const { error } = await deleteWithUndo({ table: "entita_attivita", id: apertura.item.id, showToast, messaggio: "Attività eliminata" });
              if (error) { showToast("Eliminazione non riuscita: " + error.message, "error"); return; }
              setApertura(null); load();
            }}>Elimina attività</Button>
          )}
        </Sheet>
      )}
      {addMenuDate && !nuovoTipo && (
        <AddMenuSheet
          moduli={moduli}
          onClose={() => setAddMenuDate(null)}
          onSelect={(key) => {
            if (key === "lista") { setAddMenuDate(null); navigate("/app/attivita"); return; }
            setNuovoTipo(key);
          }}
        />
      )}
      {nuovoTipo === "transazione" && workspace && member && (
        <TransactionModal workspace={workspace} member={member} defaultDate={addMenuDate} zIndex={56}
          onClose={() => { setNuovoTipo(null); setAddMenuDate(null); }}
          onSaved={() => { setNuovoTipo(null); setAddMenuDate(null); bumpRefresh?.(); }} />
      )}
      {nuovoTipo === "scadenza" && workspace && (
        <ScadenzaSheet workspace={workspace} defaultDate={addMenuDate}
          onClose={() => { setNuovoTipo(null); setAddMenuDate(null); }}
          onSaved={() => { setNuovoTipo(null); setAddMenuDate(null); load(); bumpRefresh?.(); }} />
      )}
      {nuovoTipo === "turno" && workspace && (
        <TurnoSheet workspace={workspace} member={member} defaultDate={addMenuDate}
          onClose={() => { setNuovoTipo(null); setAddMenuDate(null); }}
          onSaved={() => { setNuovoTipo(null); setAddMenuDate(null); load(); bumpRefresh?.(); showToast("Turno salvato"); }} />
      )}
      {nuovoTipo === "evento" && workspace && (
        <EventoGenericoSheet workspace={workspace} defaultDate={addMenuDate}
          onClose={() => { setNuovoTipo(null); setAddMenuDate(null); }}
          onSaved={() => { setNuovoTipo(null); setAddMenuDate(null); load(); bumpRefresh?.(); }} />
      )}
      {nuovoTipo === "figlio" && workspace && (
        <AttivitaFiglioSheet workspace={workspace} defaultDate={addMenuDate}
          onClose={() => { setNuovoTipo(null); setAddMenuDate(null); }}
          onSaved={() => { setNuovoTipo(null); setAddMenuDate(null); load(); bumpRefresh?.(); showToast("Attività salvata"); }} />
      )}
    </div>
  );
}
