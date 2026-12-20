// Chi deve cosa a chi (funzioni pure, testabili).
// Ogni spesa divisa la paga chi la registra (member_id); il totale si divide secondo le quote
// (in parti uguali se non dette). Le spese segnate "personale" non si dividono.
// I pareggi (soldi dati da uno all'altro) sistemano i conti.

const tondo = (n) => Math.round(n * 100) / 100;

/** Le quote in frazioni che sommano a 1: { member_id: 0.5, ... }. Quote mancanti o a zero = parti uguali. */
export function normalizzaQuote(membri, quote = {}) {
  const ids = membri.map((m) => m.id);
  const valori = ids.map((id) => Math.max(0, Number(quote?.[id]) || 0));
  const somma = valori.reduce((s, v) => s + v, 0);
  if (!somma) return Object.fromEntries(ids.map((id) => [id, ids.length ? 1 / ids.length : 0]));
  return Object.fromEntries(ids.map((id, i) => [id, valori[i] / somma]));
}

/**
 * Il saldo di ognuno dalla data `da`. Positivo = deve ricevere, negativo = deve dare.
 * Restituisce { righe: [{ id, nome, pagato, quota, dovuto, dato, ricevuto, saldo }], totale, spese }.
 */
export function calcolaSaldi({ tx = [], pareggi = [], membri = [], quote = {}, da }) {
  const fr = normalizzaQuote(membri, quote);
  const ids = new Set(membri.map((m) => m.id));
  const spese = tx.filter((t) => t.tipo === "uscita" && !t.personale && t.date >= da && ids.has(t.member_id));
  const totale = spese.reduce((s, t) => s + Number(t.importo), 0);
  const righe = membri.map((m) => {
    const pagato = spese.filter((t) => t.member_id === m.id).reduce((s, t) => s + Number(t.importo), 0);
    const dovuto = totale * fr[m.id];
    const dato = pareggi.filter((p) => p.da_member_id === m.id && p.data >= da).reduce((s, p) => s + Number(p.importo), 0);
    const ricevuto = pareggi.filter((p) => p.a_member_id === m.id && p.data >= da).reduce((s, p) => s + Number(p.importo), 0);
    return { id: m.id, nome: m.display_name, pagato: tondo(pagato), quota: fr[m.id], dovuto: tondo(dovuto), dato: tondo(dato), ricevuto: tondo(ricevuto), saldo: tondo(pagato - dovuto + dato - ricevuto) };
  });
  return { righe, totale: tondo(totale), spese: spese.length };
}

/**
 * Il minor numero di passaggi per pareggiare: [{ da, a, importo }] (id dei membri).
 * Sotto i 50 centesimi si considera pari.
 */
export function passaggiPerPareggiare(righe, soglia = 0.5) {
  const deb = righe.filter((r) => r.saldo < -soglia).map((r) => ({ id: r.id, v: -r.saldo })).sort((a, b) => b.v - a.v);
  const cre = righe.filter((r) => r.saldo > soglia).map((r) => ({ id: r.id, v: r.saldo })).sort((a, b) => b.v - a.v);
  const out = [];
  let i = 0, j = 0;
  while (i < deb.length && j < cre.length) {
    const x = Math.min(deb[i].v, cre[j].v);
    if (x >= soglia) out.push({ da: deb[i].id, a: cre[j].id, importo: tondo(x) });
    deb[i].v -= x; cre[j].v -= x;
    if (deb[i].v < 0.005) i++;
    if (cre[j].v < 0.005) j++;
  }
  return out;
}
