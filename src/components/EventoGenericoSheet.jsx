import React, { useEffect, useState } from "react";
import { Clock, MapPin, Trash2 } from "lucide-react";
import { C, todayLocal } from "../theme";
import { Sheet } from "./ui";
import { Field, TextInput, TextArea, Chips, Button, Notice, Hint } from "./ds";
import { dataBreve } from "../lib/date";
import { supabase } from "../lib/supabase";
import { deleteWithUndo } from "../lib/deleteWithUndo";
import { rimuoviSincronizzati } from "../lib/googleEsclusi";
import { useToast } from "../contexts/ToastContext";
import { useAuth } from "../contexts/AuthContext";
import { notificaAltriMembri } from "../lib/notificaAltriMembri";

export default function EventoGenericoSheet({ workspace, existing, defaultDate, onClose, onSaved, onDeleted }) {
  const showToast = useToast();
  const { user } = useAuth();
  const isEdit = !!existing;
  const [members, setMembers] = useState([]);
  const [titolo, setTitolo] = useState(existing?.titolo || "");
  const [data, setData] = useState(existing?.data || defaultDate || todayLocal());
  const [oraInizio, setOraInizio] = useState(existing?.ora_inizio || "");
  const [oraFine, setOraFine] = useState(existing?.ora_fine || "");
  const [personaIds, setPersonaIds] = useState(existing?.member_ids || []);
  const [luogo, setLuogo] = useState(existing?.luogo || "");
  const [note, setNote] = useState(existing?.note || "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    supabase.from("workspace_members").select("id, user_id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active")
      .then(({ data }) => setMembers(data || []));
  }, [workspace.id]);

  const valido = titolo.trim().length > 0 && data;

  const handleSave = async () => {
    if (!valido) return;
    setSaving(true);
    setError("");
    const payload = {
      workspace_id: workspace.id,
      titolo: titolo.trim(),
      data,
      ora_inizio: oraInizio || null,
      ora_fine: oraFine || null,
      member_ids: personaIds,
      luogo: luogo.trim() || null,
      note: note.trim() || null,
    };
    const result = isEdit
      ? await supabase.from("eventi_generici").update(payload).eq("id", existing.id)
      : await supabase.from("eventi_generici").insert(payload);
    setSaving(false);
    if (result.error) { setError(result.error.message); return; }
    if (!isEdit) {
      const mioNome = members.find((m) => m.user_id === user.id)?.display_name || "Qualcuno";
      notificaAltriMembri({
        workspaceId: workspace.id, escludiUserId: user.id, entityType: "evento",
        title: `${mioNome} ha aggiunto un appuntamento`,
        body: `${payload.titolo} · ${payload.data}${payload.ora_inizio ? ` alle ${payload.ora_inizio.slice(0, 5)}` : ""}`,
        navigateTo: "/app/calendario",
      });
    }
    showToast(isEdit ? "Appuntamento aggiornato" : "Appuntamento salvato");
    onSaved();
  };

  const handleDelete = async () => {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    // Se arriva da Google, lo si toglie anche dalle prossime sincronizzazioni.
    const { error: delError } = existing.google_event_id
      ? await rimuoviSincronizzati({ workspaceId: workspace.id, righe: (existing.member_ids || [existing.member_ids?.[0]]).filter(Boolean).map((m, i) => ({ tabella: "eventi_generici", id: i === 0 ? existing.id : null, google_event_id: existing.google_event_id, member_id: m, titolo: existing.titolo || "Appuntamento", data: existing.data })).map((r) => r.id ? r : { ...r, tabella: "nessuna" }), showToast, messaggio: "Appuntamento eliminato: non tornerà da Google" })
      : await deleteWithUndo({ table: "eventi_generici", id: existing.id, showToast, messaggio: "Appuntamento eliminato" });
    if (delError) { setError(delError.message); return; }
    onDeleted ? onDeleted() : onSaved();
  };

  return (
    <Sheet onClose={onClose} title={isEdit ? "Modifica appuntamento" : "Nuovo appuntamento"} zIndex={56}>
      <Field label="Cosa">
        <TextInput value={titolo} onChange={(e) => setTitolo(e.target.value)} placeholder="Visita dal dentista, cena dai nonni" autoFocus={!isEdit} />
      </Field>
      <Field label="Quando" hint={data ? dataBreve(data) : undefined}>
        <TextInput type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} aria-label="Data" />
      </Field>
      <Field label="Orario" hint="facoltativo">
        <div className="flex items-center" style={{ gap: 8 }}>
          <TextInput type="time" icon={Clock} value={oraInizio} onChange={(e) => setOraInizio(e.target.value)} aria-label="Ora di inizio" />
          <span style={{ color: C.muted, fontWeight: 700 }}>–</span>
          <TextInput type="time" icon={Clock} value={oraFine} onChange={(e) => setOraFine(e.target.value)} aria-label="Ora di fine" />
        </div>
        {oraInizio && oraFine && oraFine <= oraInizio && <Hint tone="danger" style={{ marginTop: 6 }}>La fine viene prima dell'inizio.</Hint>}
      </Field>
      <Field label="Chi" hint="anche più persone">
        <Chips multi value={personaIds} onChange={setPersonaIds}
          options={members.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || C.purple, dot: true }))} />
      </Field>
      <Field label="Dove" hint="facoltativo">
        <TextInput icon={MapPin} value={luogo} onChange={(e) => setLuogo(e.target.value)} placeholder="Studio medico, via Roma 1" />
      </Field>
      <Field label="Note" hint="facoltativo">
        <TextArea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Portare la tessera sanitaria" rows={2} />
      </Field>

      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="primary" full onClick={handleSave} disabled={!valido} loading={saving}>
        {saving ? "Salvataggio…" : isEdit ? "Salva modifiche" : "Salva appuntamento"}
      </Button>
      {!valido && <Hint style={{ textAlign: "center", marginTop: 8 }}>Scrivi cosa e scegli il giorno per salvare.</Hint>}
      {isEdit && (
        <Button full icon={Trash2} variant={confirmDelete ? "danger-solid" : "danger"} onClick={handleDelete} style={{ marginTop: 12 }}>
          {confirmDelete ? "Conferma eliminazione" : "Elimina appuntamento"}
        </Button>
      )}
    </Sheet>
  );
}
