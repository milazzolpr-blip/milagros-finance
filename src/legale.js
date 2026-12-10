// Dati legali dell'app: chi è il titolare del trattamento e come contattarlo.
// Da completare prima della pubblicazione (finché ci sono "[da completare]" le pagine Privacy e
// Termini mostrano un avviso di bozza). I testi vanno fatti rivedere da un professionista.
export const LEGALE = {
  nomeApp: "Quadra",
  titolare: "[da completare: nome e cognome o ragione sociale]",
  indirizzo: "[da completare: indirizzo]",
  partitaIva: "[da completare]",
  email: "[da completare: email per privacy e supporto]",
  aggiornamento: "9 dicembre 2026",
};

export const legaleCompleto = () => !Object.values(LEGALE).some((v) => String(v).includes("[da completare"));
