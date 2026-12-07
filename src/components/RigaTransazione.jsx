import React from "react";
import { ArrowDownRight, ArrowUpRight, Pencil, Trash2 } from "lucide-react";
import { C, euroPlain } from "../theme";
import { ListRow, SwipeRow, IconBubble } from "./ds";
import { useMembro, useNumeroMembri } from "../lib/membri";
import { deleteWithUndo, segnalaDatiCambiati } from "../lib/deleteWithUndo";
import { useToast } from "../contexts/ToastContext";

/**
 * Riga di un movimento: tocco = apri; scorri a sinistra = Modifica / Elimina (con Annulla).
 * onCambiata: chiamata dopo l'eliminazione, per ricaricare la lista.
 */
export default function RigaTransazione({ t, onApri, onCambiata, readOnly, subtitle, rightSub }) {
  const showToast = useToast();
  const uscita = t.tipo === "uscita";
  const membro = useMembro(t.member_id);
  const piuMembri = useNumeroMembri() > 1;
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
        leading={<IconaConMembro icona={uscita ? ArrowDownRight : ArrowUpRight} colore={uscita ? C.red : C.green} membro={piuMembri ? membro : null} />}
        title={t.voce} subtitle={membro && piuMembri && !String(subtitle || "").toLowerCase().includes(String(membro.display_name || "").toLowerCase()) ? `${membro.display_name} · ${subtitle}` : subtitle}
        right={`${uscita ? "−" : "+"}${euroPlain(t.importo)}`} rightSub={rightSub} rightColor={uscita ? C.red : C.green} />
    </SwipeRow>
  );
}

/** Icona del movimento con, in basso a destra, il pallino di chi l'ha registrato (nel suo colore). */
function IconaConMembro({ icona, colore, membro }) {
  return (
    <span style={{ position: "relative", flexShrink: 0, display: "inline-flex" }}>
      <IconBubble icon={icona} color={colore} />
      {membro && (
        <span aria-hidden="true" style={{
          position: "absolute", right: -3, bottom: -3, width: 18, height: 18, borderRadius: 9999,
          backgroundColor: membro.colore || C.purple, color: C.onFill, border: `2px solid ${C.panel}`,
          fontSize: 9, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          {(membro.display_name || "?").trim()[0]?.toUpperCase()}
        </span>
      )}
    </span>
  );
}
