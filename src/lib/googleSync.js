// Sincronizzazione con Google Calendar: logica pura (senza rete né database), così si può testare.
//
// Ogni evento Google diventa un appuntamento (eventi_generici) o un turno (turni_assegnati),
// legato tramite google_event_id. A ogni sincronizzazione, nel periodo scelto:
// - eventi nuovi → inseriti
// - eventi cambiati (titolo, data, orari, luogo) → aggiornati
// - eventi spariti da Google → rimossi dall'app (solo quelli importati da Google, mai quelli creati a mano)
// - evento che cambia tipo (appuntamento ↔ turno) → spostato, senza lasciare il doppione
// - turno creato a mano identico (stessa persona, giorno, ora) → collegato, non duplicato

const pad = (n) => String(n).padStart(2, "0");

/** Data e ora locali da una data/ora ISO di Google (che può essere in UTC o con offset). */
export function dataOraLocale(dateTimeIso) {
  const d = new Date(dateTimeIso);
  return {
    data: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    ora: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** Evento dell'API Google → forma interna. null se annullato o senza data. */
export function normalizzaEventoGoogle(e) {
  if (!e || e.status === "cancelled" || !(e.start?.date || e.start?.dateTime)) return null;
  const tuttoIlGiorno = !!e.start.date;
  let data, ora = null, oraFine = null;
  if (tuttoIlGiorno) {
    data = e.start.date;
  } else {
    const inizio = dataOraLocale(e.start.dateTime);
    data = inizio.data;
    ora = inizio.ora;
    if (e.end?.dateTime) oraFine = dataOraLocale(e.end.dateTime).ora;
  }
  return { id: e.id, titolo: (e.summary || "").trim() || "(Senza titolo)", data, ora, oraFine, luogo: e.location || null, privato: e.visibility === "private" || e.visibility === "confidential" };
}

/**
 * Toglie gli eventi da non portare nell'app: quelli tolti a mano (esclusi), quelli con
 * certe parole nel titolo e, se richiesto, quelli segnati come privati su Google.
 * Toglie anche i doppioni (stesso evento presente in più calendari).
 */
export function filtraEventiGoogle(eventi, { esclusi = new Set(), paroleEscluse = [], escludiPrivati = false } = {}) {
  const parole = paroleEscluse.map((p) => p.trim().toLowerCase()).filter(Boolean);
  const visti = new Set();
  return eventi.filter((e) => {
    if (!e || visti.has(e.id)) return false;
    visti.add(e.id);
    if (esclusi.has(e.id)) return false;
    if (escludiPrivati && e.privato) return false;
    const t = e.titolo.toLowerCase();
    return !parole.some((p) => t.includes(p));
  });
}

/** Parole che fanno riconoscere un evento come turno di lavoro. */
export function sembraTurno(ev, paroleTurno = []) {
  if (!ev.ora || !ev.oraFine) return false;
  const t = ev.titolo.toLowerCase();
  return ["turno", "lavoro", "shift", ...paroleTurno.map((p) => p.toLowerCase())].some((p) => p && t.includes(p));
}

const hhmm = (v) => (v ? String(v).slice(0, 5) : null);

/**
 * Confronta gli eventi Google con quelli già nell'app e restituisce le operazioni da fare.
 *
 * @param eventiGoogle  eventi normalizzati (normalizzaEventoGoogle), con `tipo`: "appuntamento" | "turno"
 * @param esistentiEventi  righe eventi_generici del periodo (con google_event_id)
 * @param esistentiTurni   righe turni_assegnati del periodo (anche quelli creati a mano)
 * @param memberId         persona a cui appartiene il calendario (turni e appuntamenti)
 */
export function pianificaSync({ eventiGoogle, esistentiEventi, esistentiTurni, memberId }) {
  const op = { nuoviEventi: [], aggiornaEventi: [], nuoviTurni: [], aggiornaTurni: [], elimina: [], invariati: 0 };
  const evPerGid = new Map(esistentiEventi.filter((e) => e.google_event_id).map((e) => [e.google_event_id, e]));
  const tuPerGid = new Map(esistentiTurni.filter((t) => t.google_event_id).map((t) => [t.google_event_id, t]));
  const idsGoogle = new Set(eventiGoogle.map((e) => e.id));
  const turniManualiUsati = new Set();

  for (const ev of eventiGoogle) {
    const comeEvento = evPerGid.get(ev.id);
    const comeTurno = tuPerGid.get(ev.id);

    if (ev.tipo === "turno") {
      if (comeEvento) op.elimina.push({ tabella: "eventi_generici", id: comeEvento.id, titolo: ev.titolo, motivo: "diventato turno" });
      const riga = { member_id: memberId, data: ev.data, ora_inizio: ev.ora, ora_fine: ev.oraFine };
      if (comeTurno) {
        const cambiato = comeTurno.data !== ev.data || hhmm(comeTurno.ora_inizio) !== ev.ora || hhmm(comeTurno.ora_fine) !== ev.oraFine || comeTurno.member_id !== memberId;
        if (cambiato) op.aggiornaTurni.push({ id: comeTurno.id, ...riga, titolo: ev.titolo });
        else op.invariati++;
        continue;
      }
      // turno già inserito a mano, uguale: lo colleghiamo invece di duplicarlo
      const manuale = esistentiTurni.find((t) => !t.google_event_id && !turniManualiUsati.has(t.id) && t.member_id === memberId && t.data === ev.data && hhmm(t.ora_inizio) === ev.ora);
      if (manuale) {
        turniManualiUsati.add(manuale.id);
        op.aggiornaTurni.push({ id: manuale.id, ...riga, google_event_id: ev.id, titolo: ev.titolo, collegato: true });
        continue;
      }
      op.nuoviTurni.push({ ...riga, modalita: "sede", azienda_id: null, google_event_id: ev.id, titolo: ev.titolo });
    } else {
      if (comeTurno) op.elimina.push({ tabella: "turni_assegnati", id: comeTurno.id, titolo: ev.titolo, motivo: "diventato appuntamento" });
      const riga = { titolo: ev.titolo, data: ev.data, ora_inizio: ev.ora, ora_fine: ev.oraFine, luogo: ev.luogo };
      if (comeEvento) {
        const cambiato = comeEvento.titolo !== ev.titolo || comeEvento.data !== ev.data || hhmm(comeEvento.ora_inizio) !== ev.ora
          || hhmm(comeEvento.ora_fine) !== ev.oraFine || (comeEvento.luogo || null) !== ev.luogo;
        if (cambiato) op.aggiornaEventi.push({ id: comeEvento.id, ...riga });
        else op.invariati++;
        continue;
      }
      op.nuoviEventi.push({ ...riga, member_ids: memberId ? [memberId] : [], google_event_id: ev.id });
    }
  }

  // Spariti da Google nel periodo: rimossi (solo quelli importati, e per i turni solo di questa persona).
  for (const e of esistentiEventi) {
    // solo appuntamenti importati dal calendario di questa persona (non quelli di un altro membro)
    if (e.google_event_id && !idsGoogle.has(e.google_event_id) && (e.member_ids || []).includes(memberId)) op.elimina.push({ tabella: "eventi_generici", id: e.id, titolo: e.titolo, motivo: "cancellato su Google" });
  }
  for (const t of esistentiTurni) {
    if (t.google_event_id && !idsGoogle.has(t.google_event_id) && t.member_id === memberId) {
      op.elimina.push({ tabella: "turni_assegnati", id: t.id, titolo: `Turno ${hhmm(t.ora_inizio)}–${hhmm(t.ora_fine)}`, motivo: "cancellato su Google" });
    }
  }
  return op;
}

export function contaModifiche(op) {
  return op.nuoviEventi.length + op.nuoviTurni.length + op.aggiornaEventi.length + op.aggiornaTurni.length + op.elimina.length;
}
