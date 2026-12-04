import React from "react";
import { ArrowDownRight, ArrowUpRight, Pencil, Trash2 } from "lucide-react";
import { C, euroPlain } from "../theme";
import { ListRow, SwipeRow } from "./ds";
import { deleteWithUndo, segnalaDatiCambiati } from "../lib/deleteWithUndo";
import { useToast } from "../contexts/ToastContext";

/**
 * Riga di un movimento: tocco = apri; scorri a sinistra = Modifica / Elimina (con Annulla).
 * onCambiata: chiamata dopo l'eliminazione, per ricaricare la lista.
 */
export default function RigaTransazione({ t, onApri, onCambiata, readOnly, subtitle, rightSub }) {
  const showToast = useToast();
  const uscita = t.tipo === "uscita";
  const elimina = async () => {
    const { error } = await deleteWithUndo({ table: "transactions", id: t.id, showToast, messaggio: `"${t.voce}" eliminata` });
    if (error) { showToast("Eliminazione non riuscita: " + error.message, "error"); return; }
    segnalaDatiCambiati();
    onCambiata?.();
  };
  return (
    <SwipeRow disabled={readOnly} azioni={[
      { label: "Modifica", icon: Pencil, color: C.sky, onClick: () => onApri(t) },
      { label: "Elimina", icon: Trash2, color: C.red, onClick: elimina },
    ]}>
      <ListRow onClick={() => onApri(t)} chevron={false}
        icon={uscita ? ArrowDownRight : ArrowUpRight} color={uscita ? C.red : C.green}
        title={t.voce} subtitle={subtitle}
        right={`${uscita ? "−" : "+"}${euroPlain(t.importo)}`} rightSub={rightSub} rightColor={uscita ? C.red : C.green} />
    </SwipeRow>
  );
}
