import React, { useMemo, useState } from "react";
import { CalendarDays, RefreshCw, Plus, Pencil, Trash2, Clock, CalendarPlus, AlertTriangle, CheckCircle2, ListX, Undo2, ChevronRight } from "lucide-react";
import { C } from "../theme";
import { Sheet } from "./ui";
import { Field, Chips, Select, TextInput, Button, Notice, Hint, Stat, ListGroup, ListRow, Segmented, Toggle } from "./ds";
import { supabase } from "../lib/supabase";
import { addDaysISO, todayLocal, dataBreve } from "../lib/date";
import { normalizzaEventoGoogle, pianificaSync, sembraTurno, contaModifiche, filtraEventiGoogle } from "../lib/googleSync";
import { rimuoviSincronizzati, riammettiEsclusi } from "../lib/googleEsclusi";
import { segnalaDatiCambiati } from "../lib/deleteWithUndo";
import { useToast } from "../contexts/ToastContext";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const SCOPE = "https://www.googleapis.com/auth/calendar.readonly";

function caricaScriptGoogle() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) { resolve(); return; }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Impossibile caricare le librerie Google. Controlla la connessione."));
    document.head.appendChild(script);
  });
}

// Preferenze della sincronizzazione, per casa e persona (solo su questo dispositivo).
const chiave = (wsId, memberId) => `fam-gsync-${wsId}-${memberId}`;
function leggiPreferenze(wsId, memberId) {
  try { return JSON.parse(localStorage.getItem(chiave(wsId, memberId))) || {}; } catch { return {}; }
}
function salvaPreferenze(wsId, memberId, prefs) {
  try { localStorage.setItem(chiave(wsId, memberId), JSON.stringify(prefs)); } catch { /* storage non disponibile */ }
}

function quandoFa(iso) {
  if (!iso) return null;
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "adesso";
  if (min < 60) return `${min} min fa`;
  if (min < 1440) return `${Math.round(min / 60)} ore fa`;
  return `${Math.round(min / 1440)} giorni fa`;
}

/**
 * Sincronizzazione con Google Calendar (sola lettura da Google → app).
 * A ogni giro, nel periodo scelto, aggiunge gli eventi nuovi, aggiorna quelli cambiati e toglie
 * quelli cancellati su Google. Prima di applicare mostra esattamente cosa cambierà.
 */
export default function GoogleCalendarImportSheet({ workspace, member, onClose, onImported }) {
  const showToast = useToast();
  const [membri, setMembri] = useState([]);
  const [perChi, setPerChi] = useState(member?.id || null);
  const prefsIniziali = leggiPreferenze(workspace.id, member?.id);
  const [giorniPassati, setGiorniPassati] = useState(prefsIniziali.giorniPassati ?? 7);
  const [giorniFuturi, setGiorniFuturi] = useState(prefsIniziali.giorniFuturi ?? 90);
  const [paroleTurno, setParoleTurno] = useState(prefsIniziali.paroleTurno ?? "");
  const [paroleEscluse, setParoleEscluse] = useState(prefsIniziali.paroleEscluse ?? "");
  const [escludiPrivati, setEscludiPrivati] = useState(prefsIniziali.escludiPrivati ?? false);
  const [calendari, setCalendari] = useState(prefsIniziali.calendari ?? null); // id dei calendari scelti (null = non ancora scelti)
  const [listaCalendari, setListaCalendari] = useState([]);
  const [scegliCalendari, setScegliCalendari] = useState(false);
  const [token, setToken] = useState(null);
  const [sincronizzati, setSincronizzati] = useState({ righe: [], esclusi: [] });
  const [confermaTutti, setConfermaTutti] = useState(false);
  const [idsSuGoogle, setIdsSuGoogle] = useState(new Set()); // tutti gli eventi presenti su Google, anche quelli filtrati
  const [fase, setFase] = useState("impostazioni"); // impostazioni | connessione | caricamento | anteprima | applicazione | fatto | errore
  const [errore, setErrore] = useState("");
  const [eventi, setEventi] = useState([]);
  const [esistenti, setEsistenti] = useState({ eventi: [], turni: [] });
  const [risultato, setRisultato] = useState(null);
  const [mostraTutti, setMostraTutti] = useState(false);

  const prefs = leggiPreferenze(workspace.id, perChi);
  const ultimaSync = prefs.ultimaSync;

  React.useEffect(() => {
    supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active")
      .then(({ data }) => setMembri(data || []));
  }, [workspace.id]);

  const piano = useMemo(() => {
    const p = pianificaSync({ eventiGoogle: eventi, esistentiEventi: esistenti.eventi, esistentiTurni: esistenti.turni, memberId: perChi });
    // Chi è ancora su Google ma non passa i filtri (calendario, parole, privati, tolti a mano) esce per quel motivo.
    const gid = (x) => (x.tabella === "eventi_generici" ? esistenti.eventi : esistenti.turni).find((r) => r.id === x.id)?.google_event_id;
    p.elimina = p.elimina.map((x) => (idsSuGoogle.has(gid(x)) ? { ...x, motivo: "escluso dai filtri scelti" } : x));
    return p;
  }, [eventi, esistenti, perChi, idsSuGoogle]);
  const nModifiche = contaModifiche(piano);

  const intervallo = () => ({ da: addDaysISO(todayLocal(), -giorniPassati), a: addDaysISO(todayLocal(), giorniFuturi) });

  const avvia = async () => {
    if (!CLIENT_ID || !perChi) return;
    setFase("connessione");
    setErrore("");
    try {
      await caricaScriptGoogle();
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPE,
        prompt: prefs.ultimaSync ? "" : "consent", // dalla seconda volta niente schermata di consenso, se Google lo permette
        callback: async (risposta) => {
          if (risposta.error) { setErrore("Accesso a Google negato o annullato."); setFase("impostazioni"); return; }
          setToken(risposta.access_token);
          await dopoAccesso(risposta.access_token);
        },
        error_callback: () => { setErrore("La finestra di Google è stata chiusa o bloccata dal browser."); setFase("impostazioni"); },
      });
      client.requestAccessToken();
    } catch (e) {
      setErrore(e.message);
      setFase("errore");
    }
  };

  // Dopo l'accesso: elenco dei calendari; la prima volta (o se richiesto) si scelgono quali sincronizzare.
  const dopoAccesso = async (accessToken) => {
    setFase("caricamento");
    try {
      const res = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader", { headers: { Authorization: `Bearer ${accessToken}` } });
      const lista = res.ok ? ((await res.json()).items || []).map((c) => ({ id: c.primary ? "primary" : c.id, nome: c.summaryOverride || c.summary || "Calendario", colore: c.backgroundColor, principale: !!c.primary })) : [];
      setListaCalendari(lista);
      if (lista.length > 1 && (!calendari || scegliCalendari)) {
        if (!calendari) setCalendari(["primary"]);
        setFase("calendari");
        return;
      }
      await caricaTutto(accessToken, calendari || ["primary"]);
    } catch (e) {
      setErrore(e.message);
      setFase("errore");
    }
  };

  const caricaTutto = async (accessToken, idsCalendari) => {
    setFase("caricamento");
    try {
      const { da, a } = intervallo();
      // Mezzanotte LOCALE del primo giorno e fine giornata dell'ultimo (non UTC).
      const timeMin = new Date(da + "T00:00:00").toISOString();
      const timeMax = new Date(a + "T23:59:59").toISOString();
      const grezzi = [];
      for (const cal of idsCalendari) {
        let pageToken = null;
        do {
          const params = new URLSearchParams({ timeMin, timeMax, singleEvents: "true", orderBy: "startTime", maxResults: "250" });
          if (pageToken) params.set("pageToken", pageToken);
          const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal)}/events?${params}`, { headers: { Authorization: `Bearer ${accessToken}` } });
          if (res.status === 401) throw new Error("L'accesso a Google è scaduto. Riprova.");
          if (res.status === 404) break; // calendario non più disponibile
          if (!res.ok) throw new Error(`Google ha risposto con un errore (${res.status}).`);
          const json = await res.json();
          grezzi.push(...(json.items || []));
          pageToken = json.nextPageToken || null;
        } while (pageToken && grezzi.length < 5000);
      }

      const { data: esclDb } = await supabase.from("google_sync_esclusi").select("google_event_id").eq("workspace_id", workspace.id).eq("member_id", perChi);
      const esclusi = new Set((esclDb || []).map((x) => x.google_event_id));

      const [{ data: evDb, error: e1 }, { data: tuDb, error: e2 }] = await Promise.all([
        supabase.from("eventi_generici").select("id, titolo, data, ora_inizio, ora_fine, luogo, member_ids, google_event_id").eq("workspace_id", workspace.id).gte("data", da).lte("data", a),
        supabase.from("turni_assegnati").select("id, member_id, data, ora_inizio, ora_fine, google_event_id").eq("workspace_id", workspace.id).gte("data", da).lte("data", a),
      ]);
      if (e1 || e2) throw new Error((e1 || e2).message);

      const idsTurno = new Set((tuDb || []).filter((t) => t.google_event_id).map((t) => t.google_event_id));
      const idsEvento = new Set((evDb || []).filter((e) => e.google_event_id).map((e) => e.google_event_id));
      const parole = paroleTurno.split(",").map((p) => p.trim()).filter(Boolean);
      setIdsSuGoogle(new Set(grezzi.map((g) => g.id)));
      const filtrati = filtraEventiGoogle(grezzi.map(normalizzaEventoGoogle).filter(Boolean), {
        esclusi, escludiPrivati, paroleEscluse: paroleEscluse.split(","),
      });
      const normalizzati = filtrati.map((ev) => ({
        ...ev,
        // tipo: quello scelto l'ultima volta, altrimenti riconosciuto dal titolo
        tipo: idsTurno.has(ev.id) ? "turno" : idsEvento.has(ev.id) ? "appuntamento" : (sembraTurno(ev, parole) ? "turno" : "appuntamento"),
      }));
      setEsistenti({ eventi: evDb || [], turni: tuDb || [] });
      setEventi(normalizzati);
      setFase("anteprima");
    } catch (e) {
      setErrore(e.message);
      setFase("errore");
    }
  };

  const cambiaTipo = (id, tipo) => setEventi((prev) => prev.map((e) => (e.id === id ? { ...e, tipo } : e)));

  const applica = async () => {
    setFase("applicazione");
    const pulisci = ({ titolo: _t, collegato: _c, ...r }) => r; // campi solo per l'anteprima
    try {
      const passi = [];
      if (piano.elimina.length) {
        const perTabella = { eventi_generici: [], turni_assegnati: [] };
        piano.elimina.forEach((x) => perTabella[x.tabella].push(x.id));
        for (const [tab, ids] of Object.entries(perTabella)) if (ids.length) passi.push(supabase.from(tab).delete().in("id", ids));
      }
      await Promise.all(passi).then((r) => { const err = r.find((x) => x.error); if (err) throw err.error; });

      const scritture = [];
      if (piano.nuoviEventi.length) scritture.push(supabase.from("eventi_generici").insert(piano.nuoviEventi.map((r) => ({ ...r, workspace_id: workspace.id }))));
      if (piano.nuoviTurni.length) scritture.push(supabase.from("turni_assegnati").insert(piano.nuoviTurni.map((r) => ({ ...pulisci(r), workspace_id: workspace.id }))));
      piano.aggiornaEventi.forEach(({ id, ...r }) => scritture.push(supabase.from("eventi_generici").update(r).eq("id", id)));
      piano.aggiornaTurni.forEach(({ id, ...r }) => scritture.push(supabase.from("turni_assegnati").update(pulisci(r)).eq("id", id)));
      const risposte = await Promise.all(scritture);
      const err = risposte.find((x) => x.error);
      if (err) throw err.error;

      salvaPreferenze(workspace.id, perChi, { giorniPassati, giorniFuturi, paroleTurno, paroleEscluse, escludiPrivati, calendari, ultimaSync: new Date().toISOString() });
      const r = {
        aggiunti: piano.nuoviEventi.length + piano.nuoviTurni.length,
        aggiornati: piano.aggiornaEventi.length + piano.aggiornaTurni.length,
        rimossi: piano.elimina.length,
      };
      setRisultato(r);
      setFase("fatto");
      segnalaDatiCambiati();
      onImported?.();
      showToast(nModifiche ? `Calendario sincronizzato: ${r.aggiunti} nuovi, ${r.aggiornati} aggiornati, ${r.rimossi} rimossi` : "Calendario già aggiornato");
    } catch (e) {
      setErrore("Sincronizzazione non riuscita: " + e.message);
      setFase("errore");
    }
  };

  // Gestione di quanto già arrivato da Google per questa persona: togliere uno a uno o tutto.
  const caricaSincronizzati = React.useCallback(async () => {
    if (!perChi) return;
    const [{ data: ev }, { data: tu }, { data: es }] = await Promise.all([
      supabase.from("eventi_generici").select("id, titolo, data, ora_inizio, member_ids, google_event_id").eq("workspace_id", workspace.id).not("google_event_id", "is", null).contains("member_ids", [perChi]),
      supabase.from("turni_assegnati").select("id, data, ora_inizio, ora_fine, member_id, google_event_id").eq("workspace_id", workspace.id).not("google_event_id", "is", null).eq("member_id", perChi),
      supabase.from("google_sync_esclusi").select("google_event_id, titolo, data").eq("workspace_id", workspace.id).eq("member_id", perChi).order("data"),
    ]);
    const righe = [
      ...(ev || []).map((e) => ({ tabella: "eventi_generici", id: e.id, google_event_id: e.google_event_id, member_id: perChi, titolo: e.titolo, data: e.data, ora: e.ora_inizio?.slice(0, 5), tipo: "appuntamento" })),
      ...(tu || []).map((t) => ({ tabella: "turni_assegnati", id: t.id, google_event_id: t.google_event_id, member_id: perChi, titolo: `Turno ${t.ora_inizio?.slice(0, 5) || ""}–${t.ora_fine?.slice(0, 5) || ""}`, data: t.data, ora: t.ora_inizio?.slice(0, 5), tipo: "turno" })),
    ].sort((a, b) => (a.data + (a.ora || "")).localeCompare(b.data + (b.ora || "")));
    setSincronizzati({ righe, esclusi: es || [] });
  }, [workspace.id, perChi]);

  React.useEffect(() => { caricaSincronizzati(); }, [caricaSincronizzati]);
  // Dopo un "Annulla" i dati cambiano: si rilegge l'elenco.
  React.useEffect(() => {
    const f = () => caricaSincronizzati();
    window.addEventListener("fam:dati-cambiati", f);
    return () => window.removeEventListener("fam:dati-cambiati", f);
  }, [caricaSincronizzati]);

  const togli = async (righe, messaggio) => {
    const { error } = await rimuoviSincronizzati({ workspaceId: workspace.id, righe, showToast, messaggio });
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    setConfermaTutti(false);
    onImported?.();
    caricaSincronizzati();
  };
  const riporta = async (ids) => {
    const { error } = await riammettiEsclusi(workspace.id, perChi, ids);
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    showToast(ids ? "Tornerà alla prossima sincronizzazione" : "Torneranno alla prossima sincronizzazione");
    caricaSincronizzati();
  };

  if (!CLIENT_ID) {
    return (
      <Sheet onClose={onClose} title="Google Calendar">
        <Notice tone="warning" icon={AlertTriangle}>Funzione non ancora configurata: manca il Client ID di Google Cloud (variabile VITE_GOOGLE_CLIENT_ID).</Notice>
      </Sheet>
    );
  }

  const nomePerChi = membri.find((m) => m.id === perChi)?.display_name;
  const daMostrare = eventi.filter((e) => mostraTutti
    || piano.nuoviEventi.some((x) => x.google_event_id === e.id) || piano.nuoviTurni.some((x) => x.google_event_id === e.id)
    || piano.aggiornaEventi.some((x) => esistenti.eventi.find((ee) => ee.id === x.id)?.google_event_id === e.id)
    || piano.aggiornaTurni.some((x) => x.google_event_id === e.id || esistenti.turni.find((tt) => tt.id === x.id)?.google_event_id === e.id));

  return (
    <Sheet onClose={onClose} title="Sincronizza Google Calendar">
      {fase === "impostazioni" && (
        <>
          <Hint style={{ marginBottom: 16, fontSize: 14 }}>
            Porta nell'app gli eventi del tuo Google Calendar e li tiene allineati: a ogni sincronizzazione aggiunge i nuovi,
            aggiorna quelli spostati e toglie quelli cancellati. Su Google non viene modificato nulla.
          </Hint>
          {ultimaSync && <Notice tone="ok" icon={CheckCircle2}>Ultima sincronizzazione di {nomePerChi || "questo calendario"}: {quandoFa(ultimaSync)}.</Notice>}

          <Field label="Di chi è il calendario" hint="turni e appuntamenti andranno a questa persona">
            <Chips value={perChi} onChange={(k) => k && setPerChi(k)} options={membri.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || C.purple, dot: true }))} />
          </Field>
          <Field label="Periodo">
            <div className="flex" style={{ gap: 8 }}>
              <Select value={giorniPassati} onChange={(e) => setGiorniPassati(Number(e.target.value))} aria-label="Giorni passati">
                <option value={0}>Da oggi</option><option value={7}>Da 1 settimana fa</option><option value={30}>Da 1 mese fa</option><option value={90}>Da 3 mesi fa</option>
              </Select>
              <Select value={giorniFuturi} onChange={(e) => setGiorniFuturi(Number(e.target.value))} aria-label="Giorni futuri">
                <option value={30}>Al prossimo mese</option><option value={90}>Ai prossimi 3 mesi</option><option value={180}>Ai prossimi 6 mesi</option><option value={365}>Al prossimo anno</option>
              </Select>
            </div>
          </Field>
          <Field label="Riconosci come turno" hint="parole nel titolo, separate da virgola">
            <TextInput value={paroleTurno} onChange={(e) => setParoleTurno(e.target.value)} placeholder="IKEA, mattina, notte" />
            <Hint style={{ marginTop: 6 }}>"Turno" e "lavoro" sono già riconosciuti. Potrai comunque cambiare tipo a ogni evento prima di confermare.</Hint>
          </Field>
          <Field label="Non portare" hint="eventi con queste parole nel titolo, separate da virgola">
            <TextInput value={paroleEscluse} onChange={(e) => setParoleEscluse(e.target.value)} placeholder="psicoterapia, visita, privato" />
          </Field>
          <div style={{ marginBottom: 12 }}>
            <Toggle checked={escludiPrivati} onChange={setEscludiPrivati} label="Salta gli eventi privati" hint="Quelli segnati come «Privato» su Google restano solo lì" />
          </div>
          {calendari && listaCalendari.length > 1 && (
            <Hint style={{ marginBottom: 10 }}>Calendari: {listaCalendari.filter((c) => calendari.includes(c.id)).map((c) => c.nome).join(", ") || "principale"}</Hint>
          )}
          {ultimaSync && (
            <div style={{ marginBottom: 12 }}>
              <Toggle checked={scegliCalendari} onChange={setScegliCalendari} label="Scegli di nuovo i calendari" hint="Al prossimo accesso potrai cambiare quali calendari sincronizzare" />
            </div>
          )}
          {(sincronizzati.righe.length > 0 || sincronizzati.esclusi.length > 0) && (
            <ListGroup style={{ marginBottom: 14 }}>
              <ListRow icon={ListX} color={C.red} title="Già arrivati da Google"
                subtitle={`${sincronizzati.righe.length} nell'app${sincronizzati.esclusi.length ? ` · ${sincronizzati.esclusi.length} tolti a mano` : ""} · togli uno o tutti`}
                onClick={() => setFase("gestione")} />
            </ListGroup>
          )}
          {errore && <Notice tone="danger">{errore}</Notice>}
          <Button variant="primary" full icon={RefreshCw} onClick={avvia} disabled={!perChi}>
            {ultimaSync ? "Sincronizza ora" : "Collega Google Calendar"}
          </Button>
        </>
      )}

      {fase === "calendari" && (
        <>
          <Hint style={{ marginBottom: 12, fontSize: 14 }}>Scegli quali calendari di Google portare nell'app per {nomePerChi}. Gli altri restano solo su Google.</Hint>
          <ListGroup style={{ marginBottom: 16 }}>
            {listaCalendari.map((c) => {
              const scelto = (calendari || []).includes(c.id);
              return (
                <ListRow key={c.id} title={c.nome} subtitle={c.principale ? "Calendario principale" : undefined}
                  leading={<span style={{ width: 14, height: 14, borderRadius: 9999, backgroundColor: c.colore || C.purple, flexShrink: 0, marginLeft: 4 }} />}
                  right={<span aria-hidden style={{ width: 26, height: 26, borderRadius: 8, border: `2px solid ${scelto ? C.purple : C.border}`, backgroundColor: scelto ? C.purple : "transparent", color: C.onFill, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 800 }}>{scelto ? "✓" : ""}</span>}
                  chevron={false}
                  onClick={() => setCalendari((prev) => (prev || []).includes(c.id) ? prev.filter((x) => x !== c.id) : [...(prev || []), c.id])} />
              );
            })}
          </ListGroup>
          <Button variant="primary" full icon={ChevronRight} disabled={!calendari?.length} onClick={() => { setScegliCalendari(false); caricaTutto(token, calendari); }}>Continua</Button>
        </>
      )}

      {fase === "gestione" && (
        <>
          <Hint style={{ marginBottom: 12, fontSize: 14 }}>
            Eventi e turni di {nomePerChi} arrivati da Google. Quelli che togli non tornano con le prossime sincronizzazioni; su Google restano dove sono.
          </Hint>
          {sincronizzati.righe.length === 0 && <Notice tone="ok" icon={CheckCircle2}>Nessun evento di Google nell'app.</Notice>}
          {sincronizzati.righe.length > 0 && (
            <>
              <Button full variant={confermaTutti ? "danger-solid" : "danger"} icon={Trash2} style={{ marginBottom: 6 }}
                onClick={() => confermaTutti ? togli(sincronizzati.righe, `${sincronizzati.righe.length} eventi tolti`) : setConfermaTutti(true)}>
                {confermaTutti ? `Conferma: togli tutti i ${sincronizzati.righe.length}` : `Togli tutti (${sincronizzati.righe.length})`}
              </Button>
              {confermaTutti && <Hint style={{ textAlign: "center", marginBottom: 10 }}>Potrai annullare subito dopo.</Hint>}
              <ListGroup style={{ margin: "10px 0 16px" }}>
                {sincronizzati.righe.map((r) => (
                  <ListRow key={`${r.tabella}-${r.id}`} icon={r.tipo === "turno" ? Clock : CalendarPlus} color={r.tipo === "turno" ? C.sky : C.violet}
                    title={r.titolo} subtitle={`${dataBreve(r.data)}${r.ora ? ` · ${r.ora}` : ""}`}
                    right={<button onClick={() => togli([r], `"${r.titolo}" tolto`)} aria-label={`Togli ${r.titolo}`}
                      style={{ width: 40, height: 40, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center" }}><Trash2 size={17} style={{ color: C.red }} /></button>} />
                ))}
              </ListGroup>
            </>
          )}
          {sincronizzati.esclusi.length > 0 && (
            <>
              <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>Tolti a mano · {sincronizzati.esclusi.length}</span>
                <Button size="sm" variant="ghost" icon={Undo2} onClick={() => riporta(null)}>Riporta tutti</Button>
              </div>
              <ListGroup style={{ marginBottom: 16 }}>
                {sincronizzati.esclusi.map((x) => (
                  <ListRow key={x.google_event_id} icon={ListX} color={C.muted} title={x.titolo || "Evento"} subtitle={x.data ? dataBreve(x.data) : undefined}
                    right={<Button size="sm" variant="ghost" onClick={() => riporta([x.google_event_id])}>Riporta</Button>} />
                ))}
              </ListGroup>
            </>
          )}
          <Button full onClick={() => { setConfermaTutti(false); setFase("impostazioni"); }}>Indietro</Button>
        </>
      )}

      {(fase === "connessione" || fase === "caricamento" || fase === "applicazione") && (
        <div style={{ textAlign: "center", padding: "40px 0", color: C.muted, fontSize: 15 }}>
          <RefreshCw size={28} className="animate-spin" style={{ color: C.purple, marginBottom: 12 }} />
          <div>{fase === "connessione" ? "Autorizza l'accesso nella finestra di Google…" : fase === "caricamento" ? "Confronto Google con l'app…" : "Applico le modifiche…"}</div>
        </div>
      )}

      {fase === "errore" && (
        <>
          <Notice tone="danger" icon={AlertTriangle}>{errore}</Notice>
          <Button full onClick={() => setFase("impostazioni")}>Riprova</Button>
        </>
      )}

      {fase === "anteprima" && (
        <>
          <div className="flex" style={{ gap: 8, marginBottom: 8 }}>
            <Stat label="Nuovi" value={piano.nuoviEventi.length + piano.nuoviTurni.length} color={C.green} />
            <Stat label="Aggiornati" value={piano.aggiornaEventi.length + piano.aggiornaTurni.length} color={C.sky} />
            <Stat label="Da togliere" value={piano.elimina.length} color={piano.elimina.length ? C.red : C.muted} />
          </div>
          <Hint style={{ marginBottom: 16 }}>{eventi.length} eventi su Google nel periodo · {piano.invariati} già allineati</Hint>

          {nModifiche === 0 && <Notice tone="ok" icon={CheckCircle2}>Tutto già allineato: non c'è niente da cambiare.</Notice>}

          {daMostrare.length > 0 && (
            <>
              <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{mostraTutti ? "Tutti gli eventi" : "Da aggiungere o aggiornare"}</span>
                <Button size="sm" variant="ghost" onClick={() => setMostraTutti((v) => !v)}>{mostraTutti ? "Solo le modifiche" : "Mostra tutti"}</Button>
              </div>
              <ListGroup style={{ marginBottom: 16 }}>
                {daMostrare.map((e) => (
                  <div key={e.id} style={{ padding: "10px 12px", borderBottom: `1px solid ${C.border}` }}>
                    <div className="flex items-start" style={{ gap: 10 }}>
                      {e.tipo === "turno" ? <Clock size={18} style={{ color: C.sky, marginTop: 2, flexShrink: 0 }} /> : <CalendarPlus size={18} style={{ color: C.violet, marginTop: 2, flexShrink: 0 }} />}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="truncate" style={{ fontSize: 15, fontWeight: 600 }}>{e.titolo}</div>
                        <div style={{ fontSize: 13, color: C.muted }}>{dataBreve(e.data)}{e.ora ? ` · ${e.ora}${e.oraFine ? `–${e.oraFine}` : ""}` : " · tutto il giorno"}{e.luogo ? ` · ${e.luogo}` : ""}</div>
                      </div>
                    </div>
                    {e.ora && e.oraFine && (
                      <Segmented style={{ marginTop: 8, marginBottom: 0 }} value={e.tipo} onChange={(t) => cambiaTipo(e.id, t)}
                        options={[{ key: "appuntamento", label: "Appuntamento", color: C.violet }, { key: "turno", label: "Turno", color: C.sky }]} />
                    )}
                  </div>
                ))}
              </ListGroup>
            </>
          )}

          {piano.elimina.length > 0 && (
            <>
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>Da togliere dall'app</div>
              <ListGroup style={{ marginBottom: 16 }}>
                {piano.elimina.map((x) => (
                  <ListRow key={`${x.tabella}-${x.id}`} icon={Trash2} color={C.red} title={x.titolo} subtitle={x.motivo} />
                ))}
              </ListGroup>
            </>
          )}

          <Button variant="primary" full icon={nModifiche ? RefreshCw : CheckCircle2} onClick={nModifiche ? applica : onClose}>
            {nModifiche ? `Applica ${nModifiche} ${nModifiche === 1 ? "modifica" : "modifiche"}` : "Chiudi"}
          </Button>
          {nModifiche > 0 && <Button full variant="ghost" style={{ marginTop: 8 }} onClick={() => setFase("impostazioni")}>Torna indietro</Button>}
        </>
      )}

      {fase === "fatto" && risultato && (
        <>
          <Notice tone="ok" icon={CheckCircle2}>Calendario di {nomePerChi} sincronizzato.</Notice>
          <ListGroup style={{ marginBottom: 16 }}>
            <ListRow icon={Plus} color={C.green} title="Aggiunti" right={risultato.aggiunti} />
            <ListRow icon={Pencil} color={C.sky} title="Aggiornati" right={risultato.aggiornati} />
            <ListRow icon={Trash2} color={C.red} title="Tolti" right={risultato.rimossi} />
          </ListGroup>
          <Hint style={{ marginBottom: 12 }}>Per tenerlo allineato, ripeti la sincronizzazione quando cambi qualcosa su Google: basta un tocco su "Sincronizza ora".</Hint>
          <Button full variant="primary" icon={CalendarDays} onClick={onClose}>Fatto</Button>
        </>
      )}
    </Sheet>
  );
}
