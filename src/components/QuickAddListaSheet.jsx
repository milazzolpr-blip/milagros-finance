import React, { useEffect, useState } from "react";
import { C } from "../theme";
import { Sheet } from "./ui";
import { Field, TextInput, Chips, Button, Hint, EmptyState } from "./ds";
import { ListChecks, MapPin } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useToast } from "../contexts/ToastContext";

export default function QuickAddListaSheet({ workspace, onClose, onSaved }) {
  const showToast = useToast();
  const [liste, setListe] = useState([]);
  const [listaId, setListaId] = useState(null);
  const [testo, setTesto] = useState("");
  const [luogo, setLuogo] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.from("liste").select("id, nome").eq("workspace_id", workspace.id).order("created_at", { ascending: false })
      .then(({ data }) => {
        setListe(data || []);
        if (data?.length) setListaId(data[0].id);
        setLoading(false);
      });
  }, [workspace.id]);

  const valido = listaId && testo.trim().length > 0;

  const handleSave = async () => {
    if (!valido) return;
    setSaving(true);
    const { error } = await supabase.from("liste_articoli").insert({ lista_id: listaId, testo: testo.trim(), luogo: luogo.trim() || null });
    setSaving(false);
    if (error) { showToast("Salvataggio non riuscito: " + error.message, "error"); return; }
    const nomeLista = liste.find((l) => l.id === listaId)?.nome || "";
    showToast(`Aggiunto a "${nomeLista}"`);
    onSaved?.();
    onClose();
  };

  return (
    <Sheet onClose={onClose} title="Aggiungi alla lista">
      {loading && <Hint style={{ textAlign: "center", padding: "20px 0" }}>Caricamento…</Hint>}
      {!loading && liste.length === 0 && (
        <EmptyState icon={ListChecks} color={C.fuchsia} title="Ancora nessuna lista" text="Creane una da Attività → Liste, poi potrai aggiungere da qui in un tocco." />
      )}
      {!loading && liste.length > 0 && (
        <>
          <Field label="Quale lista">
            <Chips value={listaId} onChange={(k) => k && setListaId(k)} options={liste.map((l) => ({ key: l.id, label: l.nome, color: C.fuchsia }))} />
          </Field>
          <Field label="Cosa">
            <TextInput value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Latte, regalo per Noah…" autoFocus onKeyDown={(e) => e.key === "Enter" && handleSave()} />
          </Field>
          <Field label="Dove" hint="facoltativo">
            <TextInput icon={MapPin} value={luogo} onChange={(e) => setLuogo(e.target.value)} placeholder="Esselunga, farmacia" onKeyDown={(e) => e.key === "Enter" && handleSave()} />
          </Field>
          <Button variant="primary" full onClick={handleSave} disabled={!valido} loading={saving}>Aggiungi</Button>
        </>
      )}
    </Sheet>
  );
}
