// I membri della casa a portata di mano (nome e colore), per mostrare "chi" in ogni riga
// senza che ogni lista debba caricarli. Li carica Layout quando cambia la casa.
import { useSyncExternalStore } from "react";

let perId = {};
const ascoltatori = new Set();

export function impostaMembri(lista) {
  perId = Object.fromEntries((lista || []).map((m) => [m.id, m]));
  ascoltatori.forEach((f) => f());
}

const iscriviti = (f) => { ascoltatori.add(f); return () => ascoltatori.delete(f); };
const istantanea = () => perId;

/** Il membro con questo id ({ id, display_name, colore }) o null. */
export function useMembro(id) {
  const mappa = useSyncExternalStore(iscriviti, istantanea, istantanea);
  return id ? mappa[id] || null : null;
}

/** Quanti membri ci sono: con uno solo non serve dire "chi". */
export function useNumeroMembri() {
  return Object.keys(useSyncExternalStore(iscriviti, istantanea, istantanea)).length;
}
