// Nomi ufficiali dei metodi di pagamento. Nel database si salva sempre `key`;
// `label` è la versione corta mostrata nei pulsanti.
export const METODI_PAGAMENTO = [
  { key: "Contanti", label: "Contanti" },
  { key: "Bancomat", label: "Bancomat" },
  { key: "Bonifico", label: "Bonifico" },
  { key: "PayPal", label: "PayPal" },
  { key: "Google Pay", label: "G Pay" },
  { key: "Conto Corrente", label: "C/C" },
];

// Varianti trovate nei dati (minuscolo, senza spazi ai bordi) -> nome ufficiale.
const ALIAS = {
  contanti: "Contanti", cash: "Contanti", contati: "Contanti",
  bancomat: "Bancomat", bancomt: "Bancomat",
  bonifico: "Bonifico", bonificio: "Bonifico", "bonifico bancario": "Bonifico",
  paypal: "PayPal",
  "google pay": "Google Pay", "g pay": "Google Pay", gpay: "Google Pay",
  "conto corrente": "Conto Corrente", "c/c": "Conto Corrente", cc: "Conto Corrente",
};

/** Riporta un metodo di pagamento al nome ufficiale. Valori sconosciuti (es. "F24") restano com'erano. */
export function normalizzaMetodo(valore) {
  if (valore == null) return null;
  const pulito = String(valore).trim();
  if (!pulito) return null;
  return ALIAS[pulito.toLowerCase()] || pulito;
}
