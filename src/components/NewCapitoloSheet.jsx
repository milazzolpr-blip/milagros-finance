import React, { useState } from "react";
import { C } from "../theme";
import { Sheet } from "./ui";
import { Field, TextInput, Button, Notice } from "./ds";
import { supabase } from "../lib/supabase";
import { useToast } from "../contexts/ToastContext";

// Colori salvati come esadecimali (restano validi in qualunque tema).
const COLORI = ["#C3A6FF", "#7FA8FF", "#FFC56B", "#5EE6B8", "#F28BE0", "#FF9F5C"];
const ICONE = ["✈️", "🏖️", "🏠", "🎉", "🚗", "🎓", "🛠️", "📁"];

export default function NewCapitoloSheet({ workspaceId, onClose, onCreated }) {
  const showToast = useToast();
  const [nome, setNome] = useState("");
  const [descrizione, setDescrizione] = useState("");
  const [dataInizio, setDataInizio] = useState("");
  const [dataFine, setDataFine] = useState("");
  const [icona, setIcona] = useState("✈️");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const valido = nome.trim().length > 0;

  const handleSave = async () => {
    if (!valido) return;
    setSaving(true);
    setError("");
    const colore = COLORI[Math.floor(Math.random() * COLORI.length)];
    const { error: insertError } = await supabase.from("capitoli_spesa").insert({
      workspace_id: workspaceId,
      nome: nome.trim(),
      descrizione: descrizione.trim() || null,
      data_inizio: dataInizio || null,
      data_fine: dataFine || null,
      colore,
      icona,
    });
    setSaving(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    showToast("Capitolo creato");
    onCreated();
  };

  return (
    <Sheet onClose={onClose} title="Nuovo capitolo">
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
      <Button variant="primary" full onClick={handleSave} disabled={!valido} loading={saving}>Crea capitolo</Button>
    </Sheet>
  );
}
