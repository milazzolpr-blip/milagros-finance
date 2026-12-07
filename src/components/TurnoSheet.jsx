import React, { useEffect, useState } from "react";
import { Clock, Building2, Home as HomeIcon, ChevronLeft, ChevronRight, Sun, Trash2, Pencil } from "lucide-react";
import { C, todayLocal } from "../theme";
import { Sheet } from "./ui";
import { Field, TextInput, Segmented, Chips, Toggle, Button, Notice, Hint, ListGroup, ListRow } from "./ds";
import { supabase } from "../lib/supabase";
import { deleteWithUndo, segnalaDatiCambiati } from "../lib/deleteWithUndo";
import { rimuoviSincronizzati } from "../lib/googleEsclusi";
import { dateRange, dataBreve } from "../lib/date";
import { notificaAltriMembri } from "../lib/notificaAltriMembri";
import { useToast } from "../contexts/ToastContext";

const GIORNI_SETT = ["D", "L", "M", "M", "G", "V", "S"];
const GIORNI_FULL = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];
function nomeGiorno(iso) {
  if (!iso) return "";
  return GIORNI_FULL[new Date(iso + "T00:00:00").getDay()];
}

export default function TurnoSheet({ workspace, member, existing, defaultDate, onClose, onSaved, onDeleted }) {
  const showToast = useToast();
  const isEdit = !!existing;
  const [members, setMembers] = useState([]);
  const [aziende, setAziende] = useState([]);
  const [suggeriti, setSuggeriti] = useState([]);
  const [personaId, setPersonaId] = useState(existing?.member_id || member?.id || null);
  const [modalitaSelezione, setModalitaSelezione] = useState("intervallo"); // "intervallo" | "singoli"
  const [dataUnica, setDataUnica] = useState(existing?.data || defaultDate || todayLocal());
  const [dataInizio, setDataInizio] = useState(defaultDate || todayLocal());
  const [dataFine, setDataFine] = useState(defaultDate || todayLocal());
  const [meseVisibile, setMeseVisibile] = useState(defaultDate || todayLocal());
  const [giorniSingoli, setGiorniSingoli] = useState(new Set(defaultDate ? [defaultDate] : []));
  const [oraInizio, setOraInizio] = useState(existing?.ora_inizio?.slice(0, 5) || "09:00");
  const [oraFine, setOraFine] = useState(existing?.ora_fine?.slice(0, 5) || "18:00");
  const [modalita, setModalita] = useState(existing?.modalita || "sede");
  const [aziendaId, setAziendaId] = useState(existing?.azienda_id || null);
  const [nuovaAzienda, setNuovaAzienda] = useState("");
  const [salvaSuggerimento, setSalvaSuggerimento] = useState(false);
  const [nomeSuggerimento, setNomeSuggerimento] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const [gestisci, setGestisci] = useState(null); // "suggeriti" | "aziende"
  const [ricarica, setRicarica] = useState(0);

  useEffect(() => {
    Promise.all([
      supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
      supabase.from("aziende").select("*").eq("workspace_id", workspace.id).order("nome"),
      supabase.from("turni_suggeriti").select("*, aziende(nome)").eq("workspace_id", workspace.id).order("nome"),
    ]).then(([memRes, azRes, sugRes]) => {
      setMembers(memRes.data || []);
      setAziende(azRes.data || []);
      setSuggeriti(sugRes.data || []);
    });
  }, [workspace.id, ricarica]);

  const applicaSuggerito = (s) => {
    if (s.ora_inizio) setOraInizio(s.ora_inizio.slice(0, 5));
    if (s.ora_fine) setOraFine(s.ora_fine.slice(0, 5));
    setModalita(s.modalita);
    setAziendaId(s.azienda_id);
  };

  const numeroGiorniIntervallo = Math.max(1, Math.round((new Date(dataFine) - new Date(dataInizio)) / 86400000) + 1);
  const numeroGiorni = isEdit ? 1 : (modalitaSelezione === "singoli" ? giorniSingoli.size : numeroGiorniIntervallo);
  const valido = personaId && (modalita === "ferie" || (oraInizio && oraFine)) && (
    isEdit ? !!dataUnica : (modalitaSelezione === "intervallo" ? (dataInizio && dataFine && dataFine >= dataInizio) : giorniSingoli.size > 0)
  );

  function buildMiniMonthGrid(dateStr) {
    const d = new Date(dateStr + "T00:00:00");
    const primo = new Date(d.getFullYear(), d.getMonth(), 1);
    const inizioSett = primo.getDay();
    const celle = [];
    for (let i = 0; i < inizioSett; i++) celle.push(null);
    const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    for (let g = 1; g <= ultimo; g++) {
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(g).padStart(2, "0")}`;
      celle.push(iso);
    }
    return celle;
  }
  const toggleGiorno = (iso) => {
    setGiorniSingoli((prev) => {
      const next = new Set(prev);
      next.has(iso) ? next.delete(iso) : next.add(iso);
      return next;
    });
  };
  const cambiaMese = (delta) => {
    const d = new Date(meseVisibile + "T00:00:00");
    d.setMonth(d.getMonth() + delta);
    setMeseVisibile(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`);
  };

  const handleSave = async () => {
    if (!valido) return;
    setSaving(true);
    setError("");

    let finalAziendaId = aziendaId;
    if (modalita !== "ferie" && nuovaAzienda.trim() && !aziendaId) {
      const { data: az, error: azErr } = await supabase.from("aziende").insert({ workspace_id: workspace.id, nome: nuovaAzienda.trim() }).select().single();
      if (azErr) { setSaving(false); setError(azErr.message); return; }
      finalAziendaId = az.id;
    }

    if (isEdit) {
      const payload = {
        member_id: personaId,
        data: dataUnica,
        ora_inizio: modalita === "ferie" ? null : oraInizio,
        ora_fine: modalita === "ferie" ? null : oraFine,
        azienda_id: modalita === "ferie" ? null : finalAziendaId,
        modalita,
      };
      const { error: updError } = await supabase.from("turni_assegnati").update(payload).eq("id", existing.id);
      setSaving(false);
      if (updError) { setError(updError.message); return; }
      showToast("Turno aggiornato");
      onSaved();
      return;
    }

    let giorni = [];
    if (modalitaSelezione === "singoli") {
      giorni = Array.from(giorniSingoli).sort();
    } else {
      giorni = dateRange(dataInizio, dataFine); // date locali, vedi lib/date.js
    }

    // Niente doppioni: salta i giorni in cui questa persona ha già un turno che inizia alla stessa ora
    // (o è già in ferie, se si stanno inserendo ferie).
    const { data: giaPresenti } = await supabase.from("turni_assegnati").select("data, ora_inizio, modalita")
      .eq("workspace_id", workspace.id).eq("member_id", personaId).in("data", giorni);
    const occupato = new Set((giaPresenti || []).map((t) => `${t.data}|${t.modalita === "ferie" ? "ferie" : t.ora_inizio?.slice(0, 5)}`));
    const chiaveNuova = (d) => `${d}|${modalita === "ferie" ? "ferie" : oraInizio}`;
    const saltati = giorni.filter((d) => occupato.has(chiaveNuova(d)));
    giorni = giorni.filter((d) => !occupato.has(chiaveNuova(d)));
    if (giorni.length === 0) {
      setSaving(false);
      setError(saltati.length === 1 ? "Questo turno c'è già." : `Questi ${saltati.length} turni ci sono già.`);
      return;
    }

    const rows = giorni.map((data) => ({
      workspace_id: workspace.id,
      member_id: personaId,
      data,
      ora_inizio: modalita === "ferie" ? null : oraInizio,
      ora_fine: modalita === "ferie" ? null : oraFine,
      azienda_id: modalita === "ferie" ? null : finalAziendaId,
      modalita,
    }));

    const { error: insError } = await supabase.from("turni_assegnati").insert(rows);
    if (insError) { setSaving(false); setError(insError.message); return; }

    notificaAltriMembri({
      workspaceId: workspace.id, escludiUserId: member?.user_id, entityType: "turno",
      title: `${member?.display_name || "Qualcuno"} ha aggiunto ${rows.length > 1 ? (modalita === "ferie" ? "delle ferie" : "dei turni") : (modalita === "ferie" ? "delle ferie" : "un turno")}`,
      body: modalita === "ferie"
        ? (rows.length === 1 ? dataBreve(rows[0].data) : `${rows.length} giorni`)
        : (rows.length === 1 ? `${dataBreve(rows[0].data)} · ${rows[0].ora_inizio?.slice(0, 5)}–${rows[0].ora_fine?.slice(0, 5)}` : `${rows.length} giorni`),
      navigateTo: "/app/calendario",
    });

    if (salvaSuggerimento && nomeSuggerimento.trim()) {
      await supabase.from("turni_suggeriti").insert({
        workspace_id: workspace.id, nome: nomeSuggerimento.trim(), ora_inizio: oraInizio, ora_fine: oraFine,
        azienda_id: modalita === "ferie" ? null : finalAziendaId, modalita,
      });
    }

    setSaving(false);
    onSaved();
    if (saltati.length > 0) showToast(`${rows.length} ${rows.length === 1 ? "turno salvato" : "turni salvati"}, ${saltati.length} già presenti saltati`);
  };

  const handleDelete = async () => {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setDeleting(true);
    setError("");
    // Se arriva da Google, lo si toglie anche dalle prossime sincronizzazioni.
    const { error: delError } = existing.google_event_id
      ? await rimuoviSincronizzati({ workspaceId: workspace.id, righe: (existing.member_ids || [existing.member_id]).filter(Boolean).map((m, i) => ({ tabella: "turni_assegnati", id: i === 0 ? existing.id : null, google_event_id: existing.google_event_id, member_id: m, titolo: existing.titolo || "Turno", data: existing.data })).map((r) => r.id ? r : { ...r, tabella: "nessuna" }), showToast, messaggio: "Turno eliminato: non tornerà da Google" })
      : await deleteWithUndo({ table: "turni_assegnati", id: existing.id, showToast, messaggio: "Turno eliminato" });
    setDeleting(false);
    if (delError) { setError(delError.message); return; }
    onDeleted ? onDeleted() : onSaved();
  };

  const durataOre = (() => {
    if (modalita === "ferie" || !oraInizio || !oraFine) return null;
    const [h1, m1] = oraInizio.split(":").map(Number);
    const [h2, m2] = oraFine.split(":").map(Number);
    let min = h2 * 60 + m2 - (h1 * 60 + m1);
    if (min <= 0) min += 1440; // turno che passa la mezzanotte
    return `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
  })();
  const persona = members.find((m) => m.id === personaId);

  return (
    <Sheet onClose={onClose} title={isEdit ? "Modifica turno" : "Nuovo turno"} zIndex={56}>
      {suggeriti.length > 0 && (
        <Field label="Turni salvati" hint="tocca per compilare">
          <div className="flex" style={{ gap: 8, overflowX: "auto", paddingBottom: 2 }}>
            {suggeriti.map((s) => (
              <button type="button" key={s.id} onClick={() => applicaSuggerito(s)} className="text-left"
                style={{ flexShrink: 0, minHeight: 56, padding: "8px 14px", borderRadius: 16, backgroundColor: C.panel2, border: `1px solid ${C.border}` }}>
                <span className="block" style={{ fontSize: 15, fontWeight: 700, color: C.text, whiteSpace: "nowrap" }}>{s.nome}</span>
                <span className="block" style={{ fontSize: 13, color: C.muted, whiteSpace: "nowrap" }}>
                  {s.ora_inizio ? `${s.ora_inizio.slice(0, 5)}–${s.ora_fine.slice(0, 5)}` : "Ferie"}{s.aziende?.nome ? ` · ${s.aziende.nome}` : ""}
                </span>
              </button>
            ))}
          </div>
          <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setGestisci("suggeriti")} style={{ marginTop: 6 }}>Modifica i turni salvati</Button>
        </Field>
      )}
      {gestisci && (
        <GestisciSheet tipo={gestisci} elementi={gestisci === "suggeriti" ? suggeriti : aziende}
          onClose={() => setGestisci(null)}
          onCambiato={(eliminatoId) => {
            if (gestisci === "aziende" && eliminatoId === aziendaId) setAziendaId(null);
            setRicarica((n) => n + 1);
          }} />
      )}

      <Field label="Chi lavora">
        <Chips value={personaId} onChange={(k) => k && setPersonaId(k)}
          options={members.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || C.purple, dot: true }))} />
      </Field>

      <Field label="Tipo">
        <Segmented value={modalita} onChange={setModalita} style={{ marginBottom: 0 }} options={[
          { key: "sede", label: "In sede", icon: Building2, color: C.sky },
          { key: "smart", label: "Smart", icon: HomeIcon, color: C.violet },
          { key: "ferie", label: "Ferie", icon: Sun, color: C.amber },
        ]} />
      </Field>

      {modalita !== "ferie" && (
        <Field label="Orario" hint={durataOre ? `${durataOre} di lavoro` : undefined}>
          <div className="flex items-center" style={{ gap: 8 }}>
            <TextInput type="time" icon={Clock} value={oraInizio} onChange={(e) => setOraInizio(e.target.value)} aria-label="Ora di inizio" />
            <span style={{ color: C.muted, fontWeight: 700 }}>–</span>
            <TextInput type="time" icon={Clock} value={oraFine} onChange={(e) => setOraFine(e.target.value)} aria-label="Ora di fine" />
          </div>
        </Field>
      )}

      {isEdit ? (
        <Field label="Giorno" hint={nomeGiorno(dataUnica)}>
          <TextInput type="date" value={dataUnica} onChange={(e) => e.target.value && setDataUnica(e.target.value)} aria-label="Giorno del turno" />
        </Field>
      ) : (
        <Field label="Quali giorni">
          <Segmented value={modalitaSelezione} onChange={setModalitaSelezione} options={[
            { key: "intervallo", label: "Dal… al…" }, { key: "singoli", label: "Giorni sparsi" },
          ]} />
          {modalitaSelezione === "intervallo" ? (
            <>
              <div className="flex" style={{ gap: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TextInput type="date" value={dataInizio} onChange={(e) => { const v = e.target.value; if (!v) return; setDataInizio(v); if (dataFine < v) setDataFine(v); }} aria-label="Dal" />
                  <Hint style={{ marginTop: 4 }}>{nomeGiorno(dataInizio)}</Hint>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TextInput type="date" value={dataFine} min={dataInizio} onChange={(e) => e.target.value && setDataFine(e.target.value)} aria-label="Al" />
                  <Hint style={{ marginTop: 4 }}>{nomeGiorno(dataFine)}</Hint>
                </div>
              </div>
              {dataFine < dataInizio && <Hint tone="danger" style={{ marginTop: 6 }}>La data di fine viene prima dell'inizio.</Hint>}
            </>
          ) : (
            <div style={{ backgroundColor: C.panel2, border: `1px solid ${C.border}`, borderRadius: 18, padding: 10 }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
                <button type="button" onClick={() => cambiaMese(-1)} aria-label="Mese precedente" style={{ width: 44, height: 44, borderRadius: 9999, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <ChevronLeft size={20} style={{ color: C.text }} />
                </button>
                <span style={{ fontSize: 15, fontWeight: 700, color: C.text }}>
                  {(() => { const t = new Date(meseVisibile + "T00:00:00").toLocaleDateString("it-IT", { month: "long", year: "numeric" }); return t[0].toUpperCase() + t.slice(1); })()}
                </span>
                <button type="button" onClick={() => cambiaMese(1)} aria-label="Mese successivo" style={{ width: 44, height: 44, borderRadius: 9999, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <ChevronRight size={20} style={{ color: C.text }} />
                </button>
              </div>
              <div className="grid grid-cols-7" style={{ gap: 4, marginBottom: 4 }}>
                {GIORNI_SETT.map((g, i) => <div key={i} className="text-center" style={{ fontSize: 12, color: C.muted, fontWeight: 700 }}>{g}</div>)}
              </div>
              <div className="grid grid-cols-7" style={{ gap: 4 }}>
                {buildMiniMonthGrid(meseVisibile).map((iso, i) => {
                  if (!iso) return <div key={`vuoto-${i}`} />;
                  const selezionato = giorniSingoli.has(iso);
                  const oggi = iso === todayLocal();
                  return (
                    <button type="button" key={iso} onClick={() => toggleGiorno(iso)} aria-pressed={selezionato} aria-label={`${nomeGiorno(iso)} ${parseInt(iso.slice(8, 10), 10)}`}
                      style={{ aspectRatio: "1", minHeight: 40, borderRadius: 12, fontSize: 15, fontWeight: selezionato || oggi ? 800 : 500, border: oggi && !selezionato ? `1.5px solid ${C.sky}` : "none",
                        backgroundColor: selezionato ? C.sky : "transparent", color: selezionato ? C.onFill : C.text }}>
                      {parseInt(iso.slice(8, 10), 10)}
                    </button>
                  );
                })}
              </div>
              <Hint style={{ marginTop: 8, textAlign: "center" }}>
                {giorniSingoli.size === 0 ? "Tocca i giorni in cui lavora" : `${giorniSingoli.size} ${giorniSingoli.size === 1 ? "giorno scelto" : "giorni scelti"}`}
              </Hint>
            </div>
          )}
        </Field>
      )}

      {modalita !== "ferie" && (
        <Field label="Dove" hint="facoltativo">
          {aziende.length > 0 && (
            <>
              <Chips style={{ marginBottom: 6 }} value={aziendaId} onChange={(k) => { setAziendaId(k); setNuovaAzienda(""); }}
                options={aziende.map((a) => ({ key: a.id, label: a.nome, icon: Building2, color: C.sky }))} />
              <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setGestisci("aziende")} style={{ marginBottom: 8 }}>Modifica i posti</Button>
            </>
          )}
          <TextInput value={nuovaAzienda} onChange={(e) => { setNuovaAzienda(e.target.value); setAziendaId(null); }}
            placeholder={aziende.length ? "Oppure scrivi un altro posto" : "Nome dell'azienda o del posto"} />
        </Field>
      )}

      <Toggle checked={salvaSuggerimento} onChange={setSalvaSuggerimento} label="Salva come turno ricorrente"
        hint="Lo ritrovi in alto la prossima volta, già compilato" />
      {salvaSuggerimento && (
        <Field>
          <TextInput value={nomeSuggerimento} onChange={(e) => setNomeSuggerimento(e.target.value)} placeholder="Mattina IKEA" aria-label="Nome del turno salvato" />
        </Field>
      )}

      {error && <Notice tone="danger">{error}</Notice>}

      <div style={{ marginTop: 8 }}>
        {valido && (
          <Hint style={{ textAlign: "center", marginBottom: 8 }}>
            {persona?.display_name || ""}{modalita === "ferie" ? " in ferie" : ` · ${oraInizio}–${oraFine}`}{!isEdit && numeroGiorni > 1 ? ` · ${numeroGiorni} giorni` : ""}
          </Hint>
        )}
        <Button variant="primary" full onClick={handleSave} disabled={!valido} loading={saving}>
          {saving ? "Salvataggio…" : isEdit ? "Salva modifiche" : `Salva turno${numeroGiorni > 1 ? ` · ${numeroGiorni} giorni` : ""}`}
        </Button>
        {!valido && <Hint style={{ textAlign: "center", marginTop: 8 }}>{!personaId ? "Scegli chi lavora." : !isEdit && modalitaSelezione === "singoli" && giorniSingoli.size === 0 ? "Scegli almeno un giorno." : "Controlla orario e date."}</Hint>}
      </div>

      {isEdit && (
        <Button full icon={Trash2} variant={confirmDelete ? "danger-solid" : "danger"} onClick={handleDelete} loading={deleting} style={{ marginTop: 12 }}>
          {confirmDelete ? "Conferma eliminazione" : "Elimina turno"}
        </Button>
      )}
    </Sheet>
  );
}

/**
 * Modifica o elimina i turni salvati (nome e orari) o i posti di lavoro (nome).
 * Eliminare un posto non cancella i turni: restano, senza posto ("Annulla" li ricollega).
 */
function GestisciSheet({ tipo, elementi, onClose, onCambiato }) {
  const showToast = useToast();
  const [aperto, setAperto] = useState(null);
  const [nome, setNome] = useState("");
  const [inizio, setInizio] = useState("");
  const [fine, setFine] = useState("");
  const [saving, setSaving] = useState(false);
  const suggeriti = tipo === "suggeriti";
  const tabella = suggeriti ? "turni_suggeriti" : "aziende";

  const apri = (x) => { setAperto(x); setNome(x.nome || ""); setInizio(x.ora_inizio?.slice(0, 5) || ""); setFine(x.ora_fine?.slice(0, 5) || ""); };
  const salva = async () => {
    if (!nome.trim()) return;
    setSaving(true);
    const campi = suggeriti && aperto.modalita !== "ferie" ? { nome: nome.trim(), ora_inizio: inizio || null, ora_fine: fine || null } : { nome: nome.trim() };
    const { error } = await supabase.from(tabella).update(campi).eq("id", aperto.id);
    setSaving(false);
    if (error) { showToast("Salvataggio non riuscito: " + error.message, "error"); return; }
    showToast("Aggiornato");
    setAperto(null);
    segnalaDatiCambiati();
    onCambiato();
  };
  const elimina = async (x) => {
    const { error } = await deleteWithUndo({
      table: tabella, id: x.id, showToast, messaggio: `"${x.nome}" eliminato`,
      collegati: suggeriti ? [] : [{ table: "turni_assegnati", fk: "azienda_id" }, { table: "turni_suggeriti", fk: "azienda_id" }],
    });
    if (error) { showToast("Eliminazione non riuscita: " + error.message, "error"); return; }
    setAperto(null);
    segnalaDatiCambiati();
    onCambiato(x.id);
  };

  return (
    <Sheet onClose={onClose} title={suggeriti ? "Turni salvati" : "Posti di lavoro"} zIndex={60}>
      {elementi.length === 0 && <Hint>Non c'è più niente qui.</Hint>}
      {!aperto && elementi.length > 0 && (
        <>
          <ListGroup>
            {elementi.map((x) => (
              <ListRow key={x.id} icon={suggeriti ? Clock : Building2} color={C.sky} title={x.nome} onClick={() => apri(x)}
                subtitle={suggeriti ? (x.ora_inizio ? `${x.ora_inizio.slice(0, 5)}–${x.ora_fine?.slice(0, 5) || ""}` : "Ferie") + (x.aziende?.nome ? ` · ${x.aziende.nome}` : "") : undefined} />
            ))}
          </ListGroup>
          <Hint style={{ marginTop: 8 }}>{suggeriti ? "Tocca per cambiare nome e orari o per eliminarlo." : "Tocca per rinominarlo o eliminarlo. I turni già inseriti non vengono cancellati."}</Hint>
        </>
      )}
      {aperto && (
        <>
          <Field label="Nome"><TextInput value={nome} onChange={(e) => setNome(e.target.value)} autoFocus /></Field>
          {suggeriti && aperto.modalita !== "ferie" && (
            <Field label="Orario">
              <div className="flex" style={{ gap: 8 }}>
                <TextInput type="time" value={inizio} onChange={(e) => setInizio(e.target.value)} aria-label="Inizio" />
                <TextInput type="time" value={fine} onChange={(e) => setFine(e.target.value)} aria-label="Fine" />
              </div>
            </Field>
          )}
          <div className="flex" style={{ gap: 8 }}>
            <Button full onClick={() => setAperto(null)}>Indietro</Button>
            <Button full variant="primary" onClick={salva} disabled={!nome.trim()} loading={saving}>Salva</Button>
          </div>
          <Button full variant="danger" icon={Trash2} onClick={() => elimina(aperto)} style={{ marginTop: 10 }}>Elimina</Button>
        </>
      )}
    </Sheet>
  );
}
