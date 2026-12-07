import React, { useState } from "react";
import { Trash2 } from "lucide-react";
import { C, todayLocal } from "../theme";
import { Sheet } from "./ui";
import { Field, Label, TextInput, AmountInput, Button, Notice, Hint } from "./ds";
import { supabase } from "../lib/supabase";
import { useToast } from "../contexts/ToastContext";
import { deleteWithUndo, segnalaDatiCambiati } from "../lib/deleteWithUndo";

const ICONE = ["🐷", "🏖️", "🎓", "🏠", "🚗", "🎁", "💍", "🩺", "✈️", "🛟", "👶", "💻"];
const numero = (v) => (v === "" || v == null ? null : parseFloat(String(v).replace(",", ".")) || null);

/**
 * Crea o modifica un obiettivo di risparmio. Con `existing` mostra anche "Elimina obiettivo"
 * (i versamenti si cancellano insieme; "Annulla" rimette tutto).
 */
export default function ContoFormSheet({ workspace, existing, onClose, onSaved, onDeleted, zIndex }) {
  const showToast = useToast();
  const [nome, setNome] = useState(existing?.nome || "");
  const [icona, setIcona] = useState(existing?.icona || "🐷");
  const [descrizione, setDescrizione] = useState(existing?.descrizione || "");
  const [targetAmount, setTargetAmount] = useState(existing?.target_amount != null ? String(existing.target_amount).replace(".", ",") : "");
  const [targetDate, setTargetDate] = useState(existing?.target_date || "");
  const [saving, setSaving] = useState(false);
  const [confermaElimina, setConfermaElimina] = useState(false);
  const [error, setError] = useState("");

  const valido = nome.trim().length > 0;

  const handleSave = async () => {
    if (!valido) return;
    setSaving(true);
    setError("");
    const campi = {
      nome: nome.trim(),
      icona,
      descrizione: descrizione.trim() || null,
      target_amount: numero(targetAmount),
      target_date: targetDate || null,
    };
    const { error: e } = existing
      ? await supabase.from("conti_deposito").update(campi).eq("id", existing.id)
      : await supabase.from("conti_deposito").insert({ ...campi, workspace_id: workspace.id, colore: C.green });
    setSaving(false);
    if (e) { setError(e.message); return; }
    showToast(existing ? "Obiettivo aggiornato" : "Obiettivo creato");
    segnalaDatiCambiati();
    onSaved?.({ ...existing, ...campi });
  };

  const handleDelete = async () => {
    setSaving(true);
    const { error: e } = await deleteWithUndo({
      table: "conti_deposito", id: existing.id, showToast, messaggio: `"${existing.nome}" eliminato`,
      figli: [{ table: "deposito_movimenti", fk: "conto_id" }],
    });
    setSaving(false);
    if (e) { setError(e.message); return; }
    segnalaDatiCambiati();
    onDeleted?.();
  };

  return (
    <Sheet onClose={onClose} title={existing ? "Modifica obiettivo" : "Nuovo obiettivo"} zIndex={zIndex}>
      <Field label="Per cosa">
        <TextInput value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Vacanza d'estate, fondo emergenze" autoFocus={!existing} />
      </Field>
      <Label>Icona</Label>
      <div className="flex flex-wrap" style={{ gap: 6, marginBottom: 18 }} role="radiogroup" aria-label="Icona">
        {ICONE.map((i) => (
          <button key={i} type="button" role="radio" aria-checked={icona === i} onClick={() => setIcona(i)}
            style={{ width: 44, height: 44, borderRadius: 14, fontSize: 22, border: `2px solid ${icona === i ? C.green : "transparent"}`, backgroundColor: C.panel2 }}>{i}</button>
        ))}
      </div>
      <Label hint="facoltativo">Quanto vuoi mettere da parte</Label>
      <AmountInput value={targetAmount} onChange={setTargetAmount} tono="entrata" label="Obiettivo" />
      <Field label="Entro quando" hint="facoltativo: così ti diciamo quanto mettere da parte al mese">
        <TextInput type="date" value={targetDate} min={existing ? undefined : todayLocal()} onChange={(e) => setTargetDate(e.target.value)} />
      </Field>
      {existing && targetDate && <Button size="sm" variant="ghost" onClick={() => setTargetDate("")} style={{ marginTop: -10, marginBottom: 12 }}>Togli la data</Button>}
      <Field label="Note" hint="facoltativo">
        <TextInput value={descrizione} onChange={(e) => setDescrizione(e.target.value)} placeholder="Due settimane in Sardegna" />
      </Field>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="primary" full onClick={handleSave} disabled={!valido} loading={saving && !confermaElimina}>
        {existing ? "Salva le modifiche" : "Crea obiettivo"}
      </Button>

      {existing && (
        <div style={{ marginTop: 20, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          {!confermaElimina ? (
            <Button variant="danger" full icon={Trash2} onClick={() => setConfermaElimina(true)}>Elimina obiettivo</Button>
          ) : (
            <>
              <Hint style={{ marginBottom: 10 }}>Si cancellano anche tutti i versamenti di questo obiettivo. Subito dopo potrai ancora annullare.</Hint>
              <div className="flex" style={{ gap: 8 }}>
                <Button full onClick={() => setConfermaElimina(false)}>No, tienilo</Button>
                <Button full variant="danger-solid" icon={Trash2} onClick={handleDelete} loading={saving}>Elimina</Button>
              </div>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
