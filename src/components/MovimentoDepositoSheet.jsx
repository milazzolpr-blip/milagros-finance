import React, { useState } from "react";
import { ArrowUpRight, ArrowDownRight, Trash2 } from "lucide-react";
import { C } from "../theme";
import { Sheet } from "./ui";
import { Field, TextInput, AmountInput, Segmented, Button, Notice } from "./ds";
import { supabase } from "../lib/supabase";
import { useToast } from "../contexts/ToastContext";
import { deleteWithUndo, segnalaDatiCambiati } from "../lib/deleteWithUndo";

/** Correggi un versamento (o prelievo) di un obiettivo di risparmio: tipo, importo, data, nota; oppure eliminalo. */
export default function MovimentoDepositoSheet({ movimento, onClose, onChanged }) {
  const showToast = useToast();
  const [tipo, setTipo] = useState(movimento.tipo);
  const [importo, setImporto] = useState(String(movimento.importo).replace(".", ","));
  const [data, setData] = useState(movimento.date);
  const [note, setNote] = useState(movimento.note || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const val = parseFloat(String(importo).replace(",", "."));

  const salva = async () => {
    if (!(val > 0) || !data) return;
    setSaving(true);
    const { data: righe, error: e } = await supabase.from("deposito_movimenti")
      .update({ tipo, importo: val, date: data, note: note.trim() || null }).eq("id", movimento.id).select();
    setSaving(false);
    if (e) { setError(e.message); return; }
    if (!righe?.length) { setError("Non hai i permessi per modificarlo."); return; }
    showToast("Movimento aggiornato");
    segnalaDatiCambiati();
    onChanged?.();
  };

  const elimina = async () => {
    setSaving(true);
    const { error: e } = await deleteWithUndo({ table: "deposito_movimenti", id: movimento.id, showToast, messaggio: "Movimento eliminato" });
    setSaving(false);
    if (e) { setError(e.message); return; }
    segnalaDatiCambiati();
    onChanged?.();
  };

  return (
    <Sheet onClose={onClose} title="Modifica movimento" zIndex={60}>
      <Segmented value={tipo} onChange={setTipo} options={[
        { key: "deposito", label: "Messo da parte", icon: ArrowUpRight, color: C.green },
        { key: "prelievo", label: "Preso", icon: ArrowDownRight, color: C.red },
      ]} />
      <AmountInput value={importo} onChange={setImporto} tono={tipo === "deposito" ? "entrata" : "uscita"} />
      <Field label="Data">
        <TextInput type="date" value={data} onChange={(e) => setData(e.target.value)} />
      </Field>
      <Field label="Nota" hint="facoltativo">
        <TextInput value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="primary" full onClick={salva} loading={saving} disabled={!(val > 0) || !data}>Salva le modifiche</Button>
      <Button variant="danger" full icon={Trash2} onClick={elimina} disabled={saving} style={{ marginTop: 10 }}>Elimina movimento</Button>
    </Sheet>
  );
}
