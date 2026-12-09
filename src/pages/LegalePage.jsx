import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, AlertTriangle } from "lucide-react";
import { C } from "../theme";
import { LEGALE as L, legaleCompleto } from "../legale";

// Informativa privacy (GDPR) e termini d'uso. BOZZE: da far verificare a un professionista prima del lancio.

const PRIVACY = [
  ["Chi tratta i tuoi dati", `Il titolare del trattamento è ${L.titolare}, ${L.indirizzo}, P. IVA ${L.partitaIva}. Per qualunque richiesta sulla privacy scrivi a ${L.email}.`],
  ["Quali dati raccogliamo", "I dati del tuo account (nome, email, password cifrata, eventuale foto profilo) e quelli che tu e gli altri membri della tua casa inserite: movimenti di spesa ed entrata con categorie e note, scadenze, appuntamenti, turni di lavoro, liste, obiettivi di risparmio, attività dei figli o di altre persone seguite, foto di scontrini e allegati. Se lo attivi, anche gli eventi del tuo Google Calendar che scegli di importare e l'indirizzo del telefono per le notifiche."],
  ["Perché li trattiamo", "Solo per far funzionare l'app: mostrarti i dati della tua casa, condividerli con i membri che hai invitato, calcolare riepiloghi, previsioni e promemoria, inviarti le notifiche che hai attivato. La base giuridica è il contratto di servizio che accetti registrandoti (art. 6.1.b GDPR); per funzioni facoltative come le notifiche e Google Calendar, il tuo consenso, che puoi revocare in ogni momento dalle Impostazioni."],
  ["Dati dei minori", "Puoi inserire informazioni sui tuoi figli (nome, attività, appuntamenti). Le inserisci tu come genitore o tutore, solo per organizzare la vita familiare, e sono visibili solo ai membri della tua casa. L'app non è destinata a utenti sotto i 14 anni."],
  ["Dove sono i dati e chi li vede", "I dati sono conservati su server nell'Unione Europea (Irlanda) del nostro fornitore Supabase, che agisce come responsabile del trattamento; l'app è distribuita tramite Netlify. Li vedono solo i membri della tua casa, con i permessi che l'amministratore assegna. Non vendiamo i tuoi dati e non li usiamo per pubblicità. La lettura degli scontrini avviene sul tuo telefono: la foto non viene inviata a servizi di riconoscimento esterni."],
  ["Per quanto tempo", "Finché il tuo account è attivo. Se lo elimini, cancelliamo il tuo account e le case in cui eri l'unico membro con tutto il loro contenuto; nelle case condivise i dati restano agli altri membri e il tuo nome resta solo sui movimenti passati. Le copie di sicurezza vengono sovrascritte entro 30 giorni."],
  ["I tuoi diritti", `Puoi accedere ai tuoi dati, correggerli, scaricarne una copia (Impostazioni → I vostri dati), eliminare l'account (Impostazioni → Account), opporti o limitare il trattamento scrivendo a ${L.email}. Se ritieni che i tuoi dati siano trattati male puoi rivolgerti al Garante per la protezione dei dati personali (garanteprivacy.it).`],
  ["Sicurezza", "Le comunicazioni sono cifrate, le password non sono mai salvate in chiaro e ogni dato è protetto da regole di accesso che permettono di vederlo solo ai membri della casa a cui appartiene."],
  ["Cookie", "L'app non usa cookie di profilazione né strumenti pubblicitari. Usa solo la memoria del browser per tenerti collegato e ricordare preferenze come il tema."],
];

const TERMINI = [
  ["Il servizio", `${L.nomeApp} è un'app per organizzare la vita di casa: spese, scadenze, calendario, liste e risparmi, condivisi con le persone che inviti. È fornita da ${L.titolare}.`],
  ["Il tuo account", "Per usare l'app serve un account con un'email valida. Sei responsabile della password e di ciò che fai con il tuo account. Chi crea una casa ne è amministratore e decide chi invitare e con quali permessi."],
  ["I tuoi contenuti", "I dati che inserisci restano tuoi e della tua casa. Ci concedi solo ciò che serve per conservarli e mostrarli a te e ai membri che hai invitato. Puoi scaricarli o eliminarli quando vuoi."],
  ["Uso corretto", "Non usare l'app per attività illecite, per inserire dati di persone senza averne titolo o per tentare di accedere ai dati di altre case."],
  ["Stime e consigli", "Previsioni, stime di detrazioni (730), consigli e riepiloghi sono calcoli indicativi basati sui tuoi dati: non sono consulenza finanziaria, fiscale o legale. Per decisioni importanti e per la dichiarazione dei redditi rivolgiti a un professionista o a un CAF."],
  ["Disponibilità", "Facciamo il possibile perché l'app funzioni sempre e i dati siano al sicuro, ma non possiamo garantire che il servizio sia privo di interruzioni o errori. Ti consigliamo di scaricare ogni tanto una copia dei tuoi dati."],
  ["Abbonamenti", "Alcune funzioni potranno richiedere un abbonamento. Prezzi, durata e rinnovo ti verranno mostrati chiaramente prima dell'acquisto, che avviene tramite App Store o Google Play secondo le loro regole di pagamento e rimborso."],
  ["Modifiche e chiusura", "Possiamo aggiornare questi termini: ti avviseremo nell'app delle modifiche importanti. Puoi smettere di usare l'app ed eliminare l'account in ogni momento."],
  ["Legge applicabile", "Si applica la legge italiana. Restano salvi i diritti che la legge riconosce ai consumatori, compreso il foro del luogo in cui risiedi."],
  ["Contatti", `Per domande, problemi o segnalazioni scrivi a ${L.email}.`],
];

export default function LegalePage({ tipo }) {
  const navigate = useNavigate();
  const privacy = tipo === "privacy";
  const sezioni = privacy ? PRIVACY : TERMINI;
  return (
    <div style={{ maxWidth: 640, margin: "0 auto", padding: "calc(20px + env(safe-area-inset-top)) 20px 60px", color: C.text }}>
      <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/login"))} className="flex items-center gap-1"
        style={{ background: "none", border: "none", color: C.purple, fontWeight: 700, fontSize: 15, padding: "8px 0", minHeight: 44 }}>
        <ArrowLeft size={18} /> Indietro
      </button>
      <h1 style={{ fontSize: 28, fontWeight: 700, margin: "8px 0 4px" }}>{privacy ? "Informativa sulla privacy" : "Termini d'uso"}</h1>
      <div style={{ fontSize: 13, color: C.muted, marginBottom: 20 }}>Ultimo aggiornamento: {L.aggiornamento}</div>
      {!legaleCompleto() && (
        <div className="flex" style={{ gap: 10, padding: 14, borderRadius: 16, border: `1px solid ${C.amber}`, backgroundColor: "color-mix(in srgb, var(--c-amber) 12%, transparent)", marginBottom: 20, fontSize: 14, lineHeight: 1.5 }}>
          <AlertTriangle size={18} style={{ color: C.amber, flexShrink: 0, marginTop: 2 }} />
          <span>Bozza: mancano i dati del titolare. Da completare e far verificare prima della pubblicazione.</span>
        </div>
      )}
      {sezioni.map(([titolo, testo]) => (
        <section key={titolo} style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 17, fontWeight: 600, margin: "0 0 6px" }}>{titolo}</h2>
          <p style={{ fontSize: 15, lineHeight: 1.65, color: C.muted, margin: 0, maxWidth: "70ch" }}>{testo}</p>
        </section>
      ))}
      <div style={{ fontSize: 14, marginTop: 28 }}>
        {privacy ? <Link to="/termini" style={{ color: C.purple }}>Leggi i termini d'uso</Link> : <Link to="/privacy" style={{ color: C.purple }}>Leggi l'informativa sulla privacy</Link>}
      </div>
    </div>
  );
}
