import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { C, todayLocal } from "../theme";
import { Sheet } from "./ui";
import CategoriaPicker from "./CategoriaPicker";
import { Field, Label, TextInput, AmountInput, Segmented, Chips, Button, Notice, Hint } from "./ds";
import { supabase } from "../lib/supabase";
import { deleteWithUndo } from "../lib/deleteWithUndo";
import { useToast } from "../contexts/ToastContext";

export default function ScadenzaSheet({ workspace, existing, defaultDate, onClose, onSaved, onDeleted }) {
  const showToast = useToast();
  const isEdit = !!existing;
  const [members, setMembers] = useState([]);
  const [categorie, setCategorie] = useState([]);
  const [loadingRefs, setLoadingRefs] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [titolo, setTitolo] = useState(existing?.titolo || "");
  const [importo, setImporto] = useState(existing?.importo != null ? String(existing.importo).replace(".", ",") : "");
  const [personaId, setPersonaId] = useState(existing?.member_id || null);
  const [dataScadenza, setDataScadenza] = useState(existing?.data_scadenza || defaultDate || todayLocal());
  const [ricorrenza, setRicorrenza] = useState(existing?.ricorrenza || "nessuna");
  const [categoriaSel, setCategoriaSel] = useState(
    existing?.macro_categoria ? { macro: existing.macro_categoria, micro: existing.micro_categoria || null, color: C.amber } : null
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!workspace) return;
    let cancelled = false;
    Promise.all([
      supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
      supabase.from("category_mappings").select("macro_categoria, micro_categoria, color").eq("workspace_id", workspace.id),
    ]).then(([{ data: mem }, { data: cats }]) => {
      if (cancelled) return;
      setMembers(mem || []);
      const grouped = {};
      (cats || []).forEach((c) => {
        if (!grouped[c.macro_categoria]) grouped[c.macro_categoria] = { macro: c.macro_categoria, color: c.color || C.amber, micro: [] };
        if (c.micro_categoria && !grouped[c.macro_categoria].micro.includes(c.micro_categoria)) {
          grouped[c.macro_categoria].micro.push(c.micro_categoria);
        }
      });
      setCategorie(Object.values(grouped));
      setLoadingRefs(false);
    });
    return () => { cancelled = true; };
  }, [workspace]);


  const valido = titolo.trim().length > 0 && dataScadenza;

  const handleSave = async () => {
    if (!valido) return;
    setSaving(true);
    setError("");
    const payload = {
      workspace_id: workspace.id,
      titolo: titolo.trim(),
      importo: importo ? Math.abs(parseFloat(String(importo).replace(",", "."))) || null : null,
      member_id: personaId,
      data_scadenza: dataScadenza,
      ricorrenza,
      macro_categoria: categoriaSel?.macro || null,
      micro_categoria: categoriaSel?.micro || null,
    };
    const result = isEdit
      ? await supabase.from("scadenze").update(payload).eq("id", existing.id)
      : await supabase.from("scadenze").insert(payload);
    setSaving(false);
    if (result.error) { setError(result.error.message); return; }
    showToast(isEdit ? "Scadenza aggiornata" : "Scadenza creata");
    onSaved();
  };

  const handleDelete = async () => {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setDeleting(true);
    setError("");
    const { error: delError } = await deleteWithUndo({ table: "scadenze", id: existing.id, showToast, messaggio: "Scadenza eliminata" });
    setDeleting(false);
    if (delError) { setError(delError.message); return; }
    onDeleted ? onDeleted() : onSaved();
  };

  const giorniAllaScadenza = dataScadenza ? Math.round((new Date(dataScadenza + "T00:00:00") - new Date(todayLocal() + "T00:00:00")) / 86400000) : null;
  const quandoTesto = giorniAllaScadenza == null ? "" : giorniAllaScadenza === 0 ? "scade oggi" : giorniAllaScadenza === 1 ? "scade domani" : giorniAllaScadenza > 0 ? `tra ${giorniAllaScadenza} giorni` : `scaduta da ${-giorniAllaScadenza} giorni`;

  return (
    <Sheet onClose={onClose} title={isEdit ? "Modifica scadenza" : "Nuova scadenza"}>
      <Field label="Cosa devi pagare">
        <TextInput value={titolo} onChange={(e) => setTitolo(e.target.value)} placeholder="Bolletta luce, assicurazione auto" autoFocus={!isEdit} />
      </Field>

      <Label hint="facoltativo">Importo</Label>
      <AmountInput value={importo} onChange={setImporto} tono="uscita" label="Importo della scadenza" />

      <Field label="Entro il" hint={quandoTesto}>
        <TextInput type="date" value={dataScadenza} onChange={(e) => e.target.value && setDataScadenza(e.target.value)} aria-label="Data di scadenza" />
      </Field>

      <Field label="Si ripete">
        <Segmented value={ricorrenza} onChange={setRicorrenza} style={{ marginBottom: 0 }} options={[
          { key: "nessuna", label: "Una volta" }, { key: "mensile", label: "Ogni mese" }, { key: "annuale", label: "Ogni anno" },
        ]} />
      </Field>

      <Field label="Chi se ne occupa" hint="facoltativo">
        <Chips value={personaId} onChange={setPersonaId}
          options={members.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || C.purple, dot: true }))} />
      </Field>

      <Field label="Categoria" hint="serve per registrare la spesa quando la paghi">
        <CategoriaPicker categorie={categorie} value={categoriaSel} onChange={setCategoriaSel} loading={loadingRefs} />
      </Field>

      {error && <Notice tone="danger">{error}</Notice>}

      <Button variant="primary" full onClick={handleSave} disabled={!valido} loading={saving}>
        {saving ? "Salvataggio…" : isEdit ? "Salva modifiche" : "Crea scadenza"}
      </Button>
      {!valido && <Hint style={{ textAlign: "center", marginTop: 8 }}>Scrivi cosa devi pagare per salvare.</Hint>}

      {isEdit && (
        <>
          {existing.transaction_id && !confirmDelete && (
            <Hint style={{ marginTop: 14 }}>È già pagata e collegata a una spesa in Finanza: se elimini la scadenza, la spesa resta.</Hint>
          )}
          <Button full icon={Trash2} variant={confirmDelete ? "danger-solid" : "danger"} onClick={handleDelete} loading={deleting} style={{ marginTop: 12 }}>
            {confirmDelete ? "Conferma eliminazione" : "Elimina scadenza"}
          </Button>
        </>
      )}
    </Sheet>
  );
}
