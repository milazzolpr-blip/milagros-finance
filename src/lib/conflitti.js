// Conflitti della settimana (funzioni pure, testabili).
// Trova quello che non torna nei prossimi giorni, prima che diventi un problema:
// - un'attività dei figli senza nessuno che accompagna o che riprende;
// - chi accompagna o riprende è di turno o ha un altro impegno a quell'ora;
// - la stessa persona ha due impegni sovrapposti (turno ed evento, due eventi).
// Quando può, suggerisce chi è libero.

const DURATA_ATTIVITA = 90;   // minuti: un'attività senza orario di fine dura circa un'ora e mezza
const DURATA_EVENTO = 60;     // un evento senza fine dura circa un'ora
const PRIMA_ACCOMPAGNA = 30;  // per accompagnare bisogna partire un po' prima
const MARGINE_RIPRENDE = 15;

const minuti = (ora) => {
  if (!ora) return null;
  const [h, m] = String(ora).split(":").map(Number);
  return h * 60 + (m || 0);
};
const hhmm = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const siSovrappongono = (a, b) => a.inizio < b.fine && b.inizio < a.fine;

/**
 * Gli impegni di ogni persona, giorno per giorno: turni (non ferie, non smart working) ed eventi.
 * Un turno che finisce dopo mezzanotte occupa fino a fine giornata.
 */
export function impegniPerPersona({ turni = [], eventi = [] }) {
  const out = [];
  turni.forEach((t) => {
    if (!t.member_id || !t.data || t.modalita === "ferie" || t.modalita === "smart") return;
    const inizio = minuti(t.ora_inizio), fineGrezza = minuti(t.ora_fine);
    if (inizio == null) return;
    const fine = fineGrezza == null ? inizio + 8 * 60 : fineGrezza <= inizio ? 24 * 60 : fineGrezza;
    out.push({ member: t.member_id, data: t.data, inizio, fine, titolo: `turno ${hhmm(inizio)}–${hhmm(fine % (24 * 60))}`, kind: "turno", id: t.id });
  });
  eventi.forEach((e) => {
    const inizio = minuti(e.ora_inizio);
    if (inizio == null || !e.data) return;
    const f = minuti(e.ora_fine);
    const fine = f != null && f > inizio ? f : inizio + DURATA_EVENTO;
    (e.member_ids || []).forEach((m) => out.push({ member: m, data: e.data, inizio, fine, titolo: e.titolo, kind: "evento", id: e.id }));
  });
  return out;
}

/**
 * I conflitti tra `da` e `a` (date ISO comprese).
 * Ognuno: { chiave, gravita: "alta"|"media", data, ora, titolo, testo, suggerimento, rif: { kind, id } }.
 */
export function trovaConflitti({ turni = [], eventi = [], attivita = [], membri = [], da, a }) {
  const nome = (id) => membri.find((m) => m.id === id)?.display_name || "qualcuno";
  const dentro = (d) => d && d >= da && d <= a;
  const impegni = impegniPerPersona({ turni, eventi });
  const occupato = (member, data, finestra, escludi) =>
    impegni.find((i) => i.member === member && i.data === data && siSovrappongono(i, finestra) && !(escludi && i.kind === escludi.kind && i.id === escludi.id));
  // Chi accompagna o riprende un'altra attività alla stessa ora è occupato anche lui.
  const accompagnamenti = attivita.flatMap((x) => {
    const o = minuti(x.ora);
    if (o == null) return [];
    return [...(x.chi_accompagna_ids || []).map((m) => ({ member: m, data: x.data, inizio: o - PRIMA_ACCOMPAGNA, fine: o, id: x.id, titolo: x.titolo })),
      ...(x.chi_riprende_ids || []).map((m) => ({ member: m, data: x.data, inizio: o + DURATA_ATTIVITA - MARGINE_RIPRENDE, fine: o + DURATA_ATTIVITA + MARGINE_RIPRENDE, id: x.id, titolo: x.titolo }))];
  });
  const liberi = (data, finestra, escludiIds) => membri
    .filter((m) => !escludiIds.includes(m.id) && !occupato(m.id, data, finestra) && !accompagnamenti.some((c) => c.member === m.id && c.data === data && siSovrappongono(c, finestra)))
    .map((m) => m.display_name);
  const suggerisci = (data, finestra, escludiIds, azione) => {
    const l = liberi(data, finestra, escludiIds);
    return l.length ? `${l.join(" o ")} ${l.length === 1 ? "è" : "sono"} ${l.length === 1 ? "libero" : "liberi"}: ${azione}` : null;
  };

  const out = [];
  attivita.filter((x) => dentro(x.data)).forEach((x) => {
    const o = minuti(x.ora);
    const chi = x.entita_familiari?.nome ? ` (${x.entita_familiari.nome})` : "";
    const base = { data: x.data, ora: x.ora ? x.ora.slice(0, 5) : "", rif: { kind: "attivita", id: x.id } };
    const acc = x.chi_accompagna_ids || [], rip = x.chi_riprende_ids || [];
    const finAcc = o != null ? { inizio: o - PRIMA_ACCOMPAGNA, fine: o } : null;
    const finRip = o != null ? { inizio: o + DURATA_ATTIVITA - MARGINE_RIPRENDE, fine: o + DURATA_ATTIVITA + MARGINE_RIPRENDE } : null;

    if (!acc.length) {
      out.push({ ...base, chiave: `acc-${x.id}`, gravita: "alta", titolo: `${x.titolo}${chi}`, testo: "Nessuno accompagna",
        suggerimento: finAcc ? suggerisci(x.data, finAcc, [], "potrebbe accompagnare") : null });
    } else if (finAcc) {
      const occ = acc.map((m) => [m, occupato(m, x.data, finAcc) || accompagnamenti.find((c) => c.member === m && c.data === x.data && c.id !== x.id && siSovrappongono(c, finAcc))]).filter(([, i]) => i);
      if (occ.length === acc.length) {
        const [m, i] = occ[0];
        out.push({ ...base, chiave: `accocc-${x.id}`, gravita: "alta", titolo: `${x.titolo}${chi}`, testo: `${nome(m)} dovrebbe accompagnare ma ha ${i.titolo}`,
          suggerimento: suggerisci(x.data, finAcc, acc, "potrebbe accompagnare") });
      }
    }
    if (!rip.length) {
      out.push({ ...base, chiave: `rip-${x.id}`, gravita: "media", titolo: `${x.titolo}${chi}`, testo: "Nessuno riprende",
        suggerimento: finRip ? suggerisci(x.data, finRip, [], `potrebbe riprendere verso le ${hhmm(o + DURATA_ATTIVITA)}`) : null });
    } else if (finRip) {
      const occ = rip.map((m) => [m, occupato(m, x.data, finRip) || accompagnamenti.find((c) => c.member === m && c.data === x.data && c.id !== x.id && siSovrappongono(c, finRip))]).filter(([, i]) => i);
      if (occ.length === rip.length) {
        const [m, i] = occ[0];
        out.push({ ...base, chiave: `ripocc-${x.id}`, gravita: "alta", titolo: `${x.titolo}${chi}`, testo: `${nome(m)} dovrebbe riprendere verso le ${hhmm(o + DURATA_ATTIVITA)} ma ha ${i.titolo}`,
          suggerimento: suggerisci(x.data, finRip, rip, "potrebbe riprendere") });
      }
    }
  });

  // La stessa persona in due posti: turno + evento o due eventi sovrapposti (non due turni: li gestisce chi li inserisce).
  const visti = new Set();
  impegni.filter((i) => i.kind === "evento" && dentro(i.data)).forEach((e) => {
    const altro = impegni.find((i) => i !== e && i.member === e.member && i.data === e.data && siSovrappongono(i, e) && !(i.kind === "evento" && i.id === e.id));
    if (!altro) return;
    const k = [e.member, ...[`${e.kind}${e.id}`, `${altro.kind}${altro.id}`].sort()].join("|");
    if (visti.has(k)) return;
    visti.add(k);
    out.push({ data: e.data, ora: hhmm(Math.min(e.inizio, altro.inizio)), chiave: `dop-${k}`, gravita: "media", rif: { kind: "evento", id: e.id },
      titolo: e.titolo, testo: `${nome(e.member)} ha anche ${altro.kind === "turno" ? "il " : ""}${altro.titolo} alla stessa ora`, suggerimento: null });
  });

  return out.sort((x, y) => x.data.localeCompare(y.data) || (x.ora || "99").localeCompare(y.ora || "99") || (x.gravita === y.gravita ? 0 : x.gravita === "alta" ? -1 : 1));
}
