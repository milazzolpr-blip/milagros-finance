import React, { useEffect, useState } from "react";
import { MapPin, Clock, X, Plus, Pencil, FileText, Upload, Trash2 } from "lucide-react";
import { C, todayLocal } from "../theme";
import { Sheet } from "./ui";
import { Field, TextInput, TextArea, Chips, Button, Notice, Hint } from "./ds";
import { dataBreve } from "../lib/date";
import { supabase } from "../lib/supabase";
import { useToast } from "../contexts/ToastContext";
import { useAuth } from "../contexts/AuthContext";
import { notificaAltriMembri } from "../lib/notificaAltriMembri";
import { deleteWithUndo } from "../lib/deleteWithUndo";

/** Nuova attività per un figlio (o un'altra persona seguita); con `existing` la modifica o la elimina. */
export default function AttivitaFiglioSheet({ workspace, defaultDate, existing, onClose, onSaved, onDeleted, zIndex }) {
  const showToast = useToast();
  const { user } = useAuth();
  const [entita, setEntita] = useState([]);
  const [members, setMembers] = useState([]);
  const [suggerimenti, setSuggerimenti] = useState([]);
  const [entitaId, setEntitaId] = useState(existing?.entita_id || null);
  const [titolo, setTitolo] = useState(existing?.titolo || "");
  const [data, setData] = useState(existing?.data || defaultDate || todayLocal());
  const [ora, setOra] = useState(existing?.ora ? existing.ora.slice(0, 5) : "");
  const [accompagnaIds, setAccompagnaIds] = useState(existing?.chi_accompagna_ids || []);
  const [riprendeIds, setRiprendeIds] = useState(existing?.chi_riprende_ids || []);
  const [luogo, setLuogo] = useState(existing?.luogo || "");
  const [note, setNote] = useState(existing?.note || "");
  const [togliAllegato, setTogliAllegato] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [modificaSuggerimenti, setModificaSuggerimenti] = useState(false);
  const [nuovoSuggerimento, setNuovoSuggerimento] = useState("");

  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    Promise.all([
      supabase.from("entita_familiari").select("*").eq("workspace_id", workspace.id).order("nome"),
      supabase.from("workspace_members").select("id, user_id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
    ]).then(([entRes, memRes]) => {
      setEntita(entRes.data || []);
      setMembers(memRes.data || []);
      if (entRes.data?.length) setEntitaId((id) => id || entRes.data[0].id);
    });
  }, [workspace.id]);

  const entitaSel = entita.find((e) => e.id === entitaId);

  const caricaSuggerimenti = React.useCallback(() => {
    if (!entitaSel) return;
    supabase.from("attivita_suggerite").select("*").eq("workspace_id", workspace.id).eq("tipo", entitaSel.tipo).order("nome")
      .then(({ data }) => setSuggerimenti(data || []));
  }, [workspace.id, entitaSel?.tipo]); // eslint-disable-line

  useEffect(() => { caricaSuggerimenti(); }, [caricaSuggerimenti]);

  const valido = entitaId && titolo.trim().length > 0 && data;

  const toggleAccompagna = (id) => setAccompagnaIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleRiprende = (id) => setRiprendeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const handleAggiungiSuggerimento = async () => {
    if (!nuovoSuggerimento.trim() || !entitaSel) return;
    const { error: err } = await supabase.from("attivita_suggerite").insert({ workspace_id: workspace.id, tipo: entitaSel.tipo, nome: nuovoSuggerimento.trim() });
    if (err) { showToast("Salvataggio non riuscito: " + err.message, "error"); return; }
    setNuovoSuggerimento("");
    caricaSuggerimenti();
  };
  const handleEliminaSuggerimento = async (id) => {
    const { error: err } = await supabase.from("attivita_suggerite").delete().eq("id", id);
    if (err) { showToast("Eliminazione non riuscita: " + err.message, "error"); return; }
    caricaSuggerimenti();
  };

  const handleSave = async () => {
    if (!valido) return;
    setSaving(true);
    setError("");

    let allegatoUrl = existing && !togliAllegato ? existing.allegato_url || null : null;
    let allegatoNome = existing && !togliAllegato ? existing.allegato_nome || null : null;
    if (file) {
      setUploading(true);
      const path = `${workspace.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error: upErr } = await supabase.storage.from("attivita-allegati").upload(path, file);
      setUploading(false);
      if (upErr) { setSaving(false); setError("Upload allegato fallito: " + upErr.message); return; }
      allegatoUrl = path;
      allegatoNome = file.name;
    }

    const campi = {
      entita_id: entitaId,
      titolo: titolo.trim(),
      data,
      ora: ora || null,
      chi_accompagna_ids: accompagnaIds,
      chi_riprende_ids: riprendeIds,
      luogo: luogo.trim() || null,
      note: note.trim() || null,
      allegato_url: allegatoUrl,
      allegato_nome: allegatoNome,
    };
    const { error: insError } = existing
      ? await supabase.from("entita_attivita").update(campi).eq("id", existing.id)
      : await supabase.from("entita_attivita").insert({ ...campi, workspace_id: workspace.id });
    setSaving(false);
    if (insError) { setError(insError.message); return; }
    if (existing) { showToast("Attività aggiornata"); onSaved(); return; }
    const mioNome = members.find((m) => m.user_id === user.id)?.display_name || "Qualcuno";
    notificaAltriMembri({
      workspaceId: workspace.id, escludiUserId: user.id, entityType: "figlio",
      title: `${mioNome} ha aggiunto un'attività per ${entitaSel?.nome || "un membro della famiglia"}`,
      body: `${titolo.trim()} · ${dataBreve(data)}${ora ? ` alle ${ora}` : ""}`,
      navigateTo: "/app/attivita",
    });
    showToast("Attività salvata");
    onSaved();
  };

  const handleDelete = async () => {
    setSaving(true);
    const { error: e } = await deleteWithUndo({ table: "entita_attivita", id: existing.id, showToast, messaggio: "Attività eliminata" });
    setSaving(false);
    if (e) { setError(e.message); return; }
    (onDeleted || onSaved)();
  };

  if (entita.length === 0) {
    return (
      <Sheet onClose={onClose} title="Attività" zIndex={zIndex}>
        <div className="text-sm mb-4" style={{ color: C.muted }}>Non hai ancora aggiunto nessuno (figlio, animale...). Crealo prima da Attività → Figli.</div>
      </Sheet>
    );
  }

  return (
    <Sheet onClose={onClose} title={existing ? "Modifica attività" : "Nuova attività"} zIndex={zIndex}>
      <Field label="Per chi">
        <Chips value={entitaId} onChange={(k) => k && setEntitaId(k)} options={entita.map((e) => ({ key: e.id, label: `${e.icona || "👤"} ${e.nome}`, color: e.colore || C.orange }))} />
      </Field>

      <Field label="Cosa">
        {(suggerimenti.length > 0 || modificaSuggerimenti) && (
          <div className="flex flex-wrap items-center" style={{ gap: 8, marginBottom: 10 }}>
            {suggerimenti.map((x) => (
              <button key={x.id} type="button" onClick={() => (modificaSuggerimenti ? handleEliminaSuggerimento(x.id) : setTitolo(x.nome))} className="flex items-center gap-1"
                style={{ minHeight: 40, padding: "0 14px", borderRadius: 9999, fontSize: 14, backgroundColor: modificaSuggerimenti ? C.redSoft : C.panel2, color: modificaSuggerimenti ? C.red : C.text, border: `1px solid ${modificaSuggerimenti ? C.red : C.border}` }}>
                {modificaSuggerimenti && <X size={14} />} {x.nome}
              </button>
            ))}
            <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setModificaSuggerimenti((v) => !v)}>{modificaSuggerimenti ? "Fatto" : "Modifica"}</Button>
          </div>
        )}
        {modificaSuggerimenti && (
          <div className="flex" style={{ gap: 8, marginBottom: 10 }}>
            <TextInput value={nuovoSuggerimento} onChange={(e) => setNuovoSuggerimento(e.target.value)} placeholder="Nuovo suggerimento: Dentista" onKeyDown={(e) => e.key === "Enter" && handleAggiungiSuggerimento()} />
            <Button icon={Plus} onClick={handleAggiungiSuggerimento} aria-label="Aggiungi suggerimento" style={{ flexShrink: 0, padding: "0 16px" }} />
          </div>
        )}
        <TextInput value={titolo} onChange={(e) => setTitolo(e.target.value)} placeholder="Visita pediatrica, nuoto" />
      </Field>

      <Field label="Quando" hint={data ? dataBreve(data) : undefined}>
        <div className="flex" style={{ gap: 8 }}>
          <TextInput type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} aria-label="Data" />
          <TextInput type="time" icon={Clock} value={ora} onChange={(e) => setOra(e.target.value)} aria-label="Ora" />
        </div>
      </Field>

      <Field label="Chi accompagna" hint="anche più persone">
        <Chips multi value={accompagnaIds} onChange={setAccompagnaIds} options={members.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || C.purple, dot: true }))} />
      </Field>
      <Field label="Chi riprende" hint="anche più persone">
        <Chips multi value={riprendeIds} onChange={setRiprendeIds} options={members.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || C.purple, dot: true }))} />
      </Field>
      <Field label="Dove" hint="facoltativo">
        <TextInput icon={MapPin} value={luogo} onChange={(e) => setLuogo(e.target.value)} placeholder="Palestra comunale" />
      </Field>
      <Field label="Note" hint="facoltativo">
        <TextArea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Portare l'accappatoio" />
      </Field>
      {existing?.allegato_nome && !file && (
        <div className="flex items-center justify-between" style={{ gap: 8, marginBottom: 8, fontSize: 14 }}>
          <span className="flex items-center gap-2 truncate" style={{ color: togliAllegato ? C.muted : C.text, textDecoration: togliAllegato ? "line-through" : "none" }}>
            <FileText size={16} style={{ color: C.purple, flexShrink: 0 }} />{existing.allegato_nome}
          </span>
          <Button size="sm" variant="ghost" onClick={() => setTogliAllegato((v) => !v)}>{togliAllegato ? "Tienilo" : "Togli"}</Button>
        </div>
      )}
      <Field label={existing?.allegato_nome ? "Sostituisci allegato" : "Allegato"} hint="facoltativo">
        <label className="flex items-center gap-2" style={{ minHeight: 52, backgroundColor: C.panel2, border: `1.5px dashed ${C.border}`, borderRadius: 16, padding: "0 16px", cursor: "pointer" }}>
          <input type="file" accept=".pdf,image/*" style={{ display: "none" }} onChange={(e) => setFile(e.target.files?.[0] || null)} />
          {file ? <FileText size={18} style={{ color: C.purple }} /> : <Upload size={18} style={{ color: C.muted }} />}
          <span style={{ fontSize: 15, color: file ? C.text : C.muted }}>{file ? file.name : "PDF o foto (ricetta, avviso scuola…)"}</span>
        </label>
      </Field>

      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="primary" full onClick={handleSave} disabled={!valido} loading={saving}>
        {saving ? (uploading ? "Caricamento allegato…" : "Salvataggio…") : existing ? "Salva le modifiche" : "Salva attività"}
      </Button>
      {existing && (
        <Button variant="danger" full icon={Trash2} onClick={handleDelete} disabled={saving} style={{ marginTop: 10 }}>Elimina attività</Button>
      )}
      {!valido && <Hint style={{ textAlign: "center", marginTop: 8 }}>Scegli per chi e scrivi cosa per salvare.</Hint>}
    </Sheet>
  );
}
