# Quadra — la casa che quadra

App di famiglia (PWA, React + Vite + Supabase) per finanza, calendario, turni, attività, liste e scadenze.
Fino a dicembre 2026 si chiamava F.A.M.: alcune chiavi interne (`milagros-…`, `fam-…` in localStorage) restano così apposta, per non far perdere preferenze e accesso a chi la usa già.

## Marchio

I disegni sorgente sono in `brand/` (SVG, `viewBox` 100×100):

- `quadra-icona.svg` — icona con angoli arrotondati (web, favicon);
- `quadra-icona-piena.svg` — a tutto quadrato, per iPhone e store (gli angoli li arrotonda il sistema);
- `quadra-icona-maschera.svg` — Android "maskable", segno nell'area sicura;
- `quadra-logo.svg` — segno + nome in Unbounded Bold (per usi esterni, convertire il testo in tracciati);
- `quadra-store-1024.png` — icona 1024×1024 per gli store (l'App Store la vuole senza trasparenza: da appiattire in fase di pubblicazione).

Le icone in `public/` si rigenerano su macOS con `qlmanage -t -s <lato> -o <cartella> brand/<file>.svg`.
Colori: Notte `#15123A`, Sole `#FF8A3D`, Menta `#5EE6B8`, Cielo `#9DB8FF`, Latte `#F3F1FF`. Caratteri: Unbounded (titoli, numeri) e Manrope (testi).

## Avvio locale

```bash
npm install
npm run dev
```

Le chiavi Supabase stanno in `.env` (non va su git). Per ricrearlo copia `.env.example` e inserisci URL e anon key del progetto.

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm run dev` | server di sviluppo |
| `npm run build` | build di produzione in `dist/` |
| `npm test` | test (Vitest, con fuso orario `Europe/Rome`) |
| `npm run lint` | controllo del codice (oxlint) |

## Moduli

- **Home**: nastro del giorno, settimana, conflitti dei prossimi 7 giorni, saldi, turno di oggi, scadenze.
- **Finanza**: Home con "quanto puoi spendere al giorno"; Mesi; Futuro (30 giorni, 3 / 6 / 12 mesi, mesi pesanti, abbonamenti);
  Analisi (Storico, Capitoli e Patrimonio); Categorie con budget e spese ricorrenti; Altro (Tra voi e 730); import ed export Excel.
- **Calendario**: scadenze, turni, appuntamenti, attività dei figli; import da Google Calendar.
- **Attività**: figli e animali, liste (con "registra la spesa" a lista completata), luoghi, scadenze.
- **Impostazioni**: profilo, workspace, membri e ruoli, moduli attivi, tema, notifiche.

## Regole del codice da ricordare

- **Date**: usa sempre `src/lib/date.js` (`todayLocal`, `addDaysISO`, ...). Mai `toISOString()` per ottenere una
  data: converte in UTC e in Italia, dopo mezzanotte, dà il giorno prima.
- **Transazioni**: leggile con `fetchAllTransactions` (pagina oltre il limite di 1000 righe di Supabase e tiene
  una cache condivisa). Dopo una scrittura chiama `invalidateTransactions()` oppure `bumpRefresh()`.
- **Metodi di pagamento**: salva sempre il nome ufficiale di `src/lib/metodiPagamento.js` (`normalizzaMetodo`).
- **Eliminazioni**: usa `deleteWithUndo` per avere il toast con "Annulla".

## Logiche automatiche (girano all'apertura dell'app)

- **Spese ricorrenti** (`lib/generateRecurring.js`): mensili, annuali, settimanali; recupera le occorrenze
  arretrate. I doppioni sono impediti dall'indice unico `(recurring_id, date)` sul database.
- **Promemoria** (`lib/checkUpcomingReminders.js`): notifiche in-app 24h / 8h / 1h prima.
- **Avvisi budget** (`lib/checkBudgetAlerts.js`): soglie 70% / 100% per categoria, una volta al mese.

Sono notifiche **in-app** (campanella): non arrivano ad app chiusa.

## Database

`supabase/migrations/` contiene le modifiche allo schema e ai dati fatte da qui (già applicate al progetto).
`supabase/diagnostica/` contiene query di sola lettura utili per controllare i saldi.
