import React, { useState } from "react";
import { C } from "../theme";
import { Sheet } from "./ui";
import { Field, TextInput, Button, Notice, Hint } from "./ds";
import { Trash2 } from "lucide-react";
import { deleteWithUndo, segnalaDatiCambiati } from "../lib/deleteWithUndo";
import { supabase } from "../lib/supabase";
import { useToast } from "../contexts/ToastContext";

// Colori salvati come esadecimali (restano validi in qualunque tema).
const COLORI = ["#C3A6FF", "#7FA8FF", "#FFC56B", "#5EE6B8", "#F28BE0", "#FF9F5C"];
const ICONE = ["✈️", "🏖️", "🏠", "🎉", "🚗", "🎓", "🛠️", "📁"];

/** Crea un capitolo; con `existing` lo modifica o lo elimina (i movimenti restano, solo scollegati). */
export default function NewCapitoloSheet({ workspaceId, existing, onClose, onCreated, onDeleted, zIndex }) {
  const showToast = useToast();
  const [nome, setNome] = useState(existing?.nome || "");
  const [descrizione, setDescrizione] = useState(existing?.descrizione || "");
  const [dataInizio, setDataInizio] = useState(existing?.data_inizio || "");
  const [dataFine, setDataFine] = useState(existing?.data_fine || "");
  const [icona, setIcona] = useState(existing?.icona || "✈️");
  const [conferma, setConferma] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const valido = nome.trim().length > 0;

  const handleSave = async () => {
    if (!valido) return;
    setSaving(true);
    setError("");
    const campi = {
      nome: nome.trim(),
      descrizione: descrizione.trim() || null,
      data_inizio: dataInizio || null,
      data_fine: dataFine || null,
      icona,
    };
    const { error: insertError } = existing
      ? await supabase.from("capitoli_spesa").update(campi).eq("id", existing.id)
      : await supabase.from("capitoli_spesa").insert({ ...campi, workspace_id: workspaceId, colore: COLORI[Math.floor(Math.random() * COLORI.length)] });
    setSaving(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    showToast(existing ? "Capitolo aggiornato" : "Capitolo creato");
    if (existing) segnalaDatiCambiati();
    onCreated({ ...existing, ...campi });
  };

  const handleDelete = async () => {
    setSaving(true);
    const { error: e } = await deleteWithUndo({ table: "capitoli_spesa", id: existing.id, showToast, messaggio: `"${existing.nome}" eliminato`, collegati: [{ table: "transactions", fk: "capitolo_id" }] });
    setSaving(false);
    if (e) { setError(e.message); return; }
    segnalaDatiCambiati();
    onDeleted?.();
  };

  return (
    <Sheet onClose={onClose} title={existing ? "Modifica capitolo" : "Nuovo capitolo"} zIndex={zIndex}>
      <Field label="Nome">
        <TextInput value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Tropea 2026, trasloco" autoFocus />
      </Field>
      <Field label="Icona">
        <div className="flex flex-wrap" style={{ gap: 8 }}>
          {ICONE.map((ic) => (
            <button key={ic} type="button" onClick={() => setIcona(ic)} aria-pressed={icona === ic} aria-label={`Icona ${ic}`}
              style={{ width: 48, height: 48, borderRadius: 14, fontSize: 24, backgroundColor: icona === ic ? C.purpleSoft : C.panel2, border: `1.5px solid ${icona === ic ? C.purple : C.border}` }}>{ic}</button>
          ))}
        </div>
      </Field>
      <Field label="Periodo" hint="facoltativo: le spese di quei giorni ti verranno proposte">
        <div className="flex" style={{ gap: 8 }}>
          <TextInput type="date" value={dataInizio} onChange={(e) => { setDataInizio(e.target.value); if (dataFine && e.target.value > dataFine) setDataFine(e.target.value); }} aria-label="Inizio" />
          <TextInput type="date" value={dataFine} min={dataInizio || undefined} onChange={(e) => setDataFine(e.target.value)} aria-label="Fine" />
        </div>
      </Field>
      <Field label="Descrizione" hint="facoltativo">
        <TextInput value={descrizione} onChange={(e) => setDescrizione(e.target.value)} placeholder="Viaggio in Calabria con i nonni" />
      </Field>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="primary" full onClick={handleSave} disabled={!valido} loading={saving && !conferma}>{existing ? "Salva le modifiche" : "Crea capitolo"}</Button>
      {existing && (
        <div style={{ marginTop: 20, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          {!conferma ? (
            <Button variant="danger" full icon={Trash2} onClick={() => setConferma(true)}>Elimina capitolo</Button>
          ) : (
            <>
              <Hint style={{ marginBottom: 10 }}>I movimenti non vengono cancellati: restano nei loro mesi, solo fuori da questo capitolo. Subito dopo potrai ancora annullare.</Hint>
              <div className="flex" style={{ gap: 8 }}>
                <Button full onClick={() => setConferma(false)}>No</Button>
                <Button full variant="danger-solid" icon={Trash2} onClick={handleDelete} loading={saving}>Elimina</Button>
              </div>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
