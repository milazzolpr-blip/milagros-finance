import React, { useState } from "react";
import { Plus, Trash2, CalendarDays } from "lucide-react";
import { supabase } from "../lib/supabase";
import { C, euroPlain, todayLocal } from "../theme";
import { Sheet } from "./ui";
import { Field, TextInput, AmountInput, Segmented, Chips, Button, Hint, ListGroup, ListRow } from "./ds";
import { deleteWithUndo } from "../lib/deleteWithUndo";
import { dataBreve } from "../lib/date";
import { CATEGORIE_BENI, CATEGORIE_DEBITI, leggiImporto } from "../lib/patrimonio";
import { useToast } from "../contexts/ToastContext";
import { useAuth } from "../contexts/AuthContext";

const perCampo = (n) => (n ? String(Math.abs(Number(n))).replace(".", ",") : "");
const NEGATO = "Non hai i permessi, o la voce non c'è più.";

/** Un bene o un debito, nuovo o da modificare/eliminare, con la storia dei suoi valori. */
export function VoceSheet({ workspace, voce, valori = [], onClose, onSalvato }) {
  const showToast = useToast();
  const { user } = useAuth();
  const esistente = voce.id ? voce : null;
  const [tipo, setTipo] = useState(voce.tipo);
  const [nome, setNome] = useState(voce.nome || "");
  const [categoria, setCategoria] = useState(voce.categoria || (voce.tipo === "debito" ? "mutuo" : "casa"));
  const [importo, setImporto] = useState("");
  const variazione = Number(voce.variazione_mensile) || 0;
  const [andamento, setAndamento] = useState(variazione < 0 ? "cala" : variazione > 0 ? "cresce" : "fermo");
  const [alMese, setAlMese] = useState(perCampo(variazione));
  const [dal, setDal] = useState(voce.dal || "");
  const [note, setNote] = useState(voce.note || "");
  const [salvando, setSalvando] = useState(false);
  const [valore, setValore] = useState(null); // {} nuovo, riga esistente
  const debito = tipo === "debito";
  const storia = valori.slice().sort((a, b) => b.data.localeCompare(a.data));

  const cambiaTipo = (t) => { setTipo(t); setCategoria(t === "debito" ? "mutuo" : "casa"); };

  const salva = async () => {
    const v = leggiImporto(importo);
    if (!nome.trim()) { showToast("Scrivi un nome", "error"); return; }
    if (!esistente && !(v >= 0)) { showToast(debito ? "Scrivi quanto resta da pagare" : "Scrivi quanto vale", "error"); return; }
    const m = andamento === "fermo" ? 0 : leggiImporto(alMese);
    if (!(m >= 0)) { showToast("Scrivi di quanto cambia al mese", "error"); return; }
    setSalvando(true);
    const riga = { tipo, nome: nome.trim(), categoria: categoria || "altro", dal: dal || null, variazione_mensile: andamento === "cala" ? -m : m, note: note.trim() || null };
    let errore = null;
    if (esistente) {
      const { data, error } = await supabase.from("patrimonio_voci").update(riga).eq("id", esistente.id).select("id");
      errore = error?.message || (data?.length ? null : NEGATO);
    } else {
      const { data, error } = await supabase.from("patrimonio_voci").insert({ ...riga, workspace_id: workspace.id, created_by: user?.id }).select("id").single();
      errore = error?.message || null;
      if (!errore) {
        const { error: e2 } = await supabase.from("patrimonio_valori").insert({ voce_id: data.id, data: todayLocal(), valore: v });
        // Senza valore la voce non servirebbe a nulla: meglio non lasciarla a metà.
        if (e2) { errore = e2.message; await supabase.from("patrimonio_voci").delete().eq("id", data.id); }
      }
    }
    setSalvando(false);
    if (errore) { showToast("Non salvato: " + errore, "error"); return; }
    showToast(esistente ? "Voce aggiornata" : debito ? "Debito aggiunto" : "Bene aggiunto");
    onSalvato();
  };
  const elimina = async () => {
    const { error } = await deleteWithUndo({ table: "patrimonio_voci", id: esistente.id, showToast, messaggio: `"${esistente.nome}" eliminato`, figli: [{ table: "patrimonio_valori", fk: "voce_id" }] });
    if (error) { showToast("Non eliminato: " + error.message, "error"); return; }
    onSalvato();
  };

  return (
    <Sheet title={esistente ? esistente.nome : debito ? "Nuovo debito" : "Nuovo bene"} onClose={onClose}>
      {!esistente && (
        <>
          <Segmented value={tipo} onChange={cambiaTipo} options={[{ key: "bene", label: "Bene", color: C.green }, { key: "debito", label: "Debito", color: C.red }]} />
          <Field label={debito ? "Quanto resta da pagare oggi" : "Quanto vale oggi"} style={{ marginBottom: 0 }}>
            <AmountInput value={importo} onChange={setImporto} autoFocus label={debito ? "Quanto resta da pagare" : "Quanto vale"} />
          </Field>
        </>
      )}
      {esistente && (
        <Field label="Valori nel tempo" hint="tocca per correggere">
          <ListGroup>
            {storia.map((v) => (
              <ListRow key={v.id} icon={CalendarDays} color={debito ? C.red : C.green} title={euroPlain(v.valore)} subtitle={dataBreve(v.data)} onClick={() => setValore(v)} />
            ))}
          </ListGroup>
          <Button full icon={Plus} onClick={() => setValore({})} style={{ marginTop: 8 }}>{debito ? "Aggiorna quanto resta" : "Aggiorna il valore"}</Button>
        </Field>
      )}
      <Field label="Nome"><TextInput value={nome} onChange={(e) => setNome(e.target.value)} placeholder={debito ? "es. Mutuo casa" : "es. Appartamento"} aria-label="Nome" /></Field>
      <Field label="Tipo"><Chips value={categoria} onChange={(k) => k && setCategoria(k)} options={(debito ? CATEGORIE_DEBITI : CATEGORIE_BENI).map((c) => ({ ...c, color: debito ? C.red : C.green }))} /></Field>
      {!debito && categoria === "conto" && <Hint style={{ marginTop: -8, marginBottom: 18 }}>Solo soldi che Quadra non conosce, come un libretto o un conto di cui non registrate i movimenti. Il saldo e gli obiettivi sono già contati.</Hint>}
      <Field label="Ogni mese">
        <Segmented value={andamento} onChange={setAndamento} options={[{ key: "fermo", label: "Uguale" }, { key: "cala", label: "Cala" }, { key: "cresce", label: "Cresce" }]} style={{ marginBottom: 8 }} />
        {andamento !== "fermo" && <TextInput value={alMese} inputMode="decimal" onChange={(e) => setAlMese(e.target.value.replace(/[^0-9.,]/g, ""))} placeholder="es. 350" aria-label="Di quanto cambia al mese" />}
        {andamento !== "fermo" && debito && <Hint style={{ marginTop: 6 }}>Per un mutuo scrivete solo la quota capitale della rata: gli interessi non riducono il debito.</Hint>}
      </Field>
      <Field label={debito ? "Da quando" : "Da quando l'avete"} hint="facoltativo: prima di allora non conta">
        <TextInput type="date" value={dal} onChange={(e) => setDal(e.target.value)} aria-label="Da quando" />
      </Field>
      <Field label="Nota" hint="facoltativa"><TextInput value={note} onChange={(e) => setNote(e.target.value)} aria-label="Nota" /></Field>
      <Button variant="primary" full loading={salvando} onClick={salva}>{esistente ? "Salva" : "Aggiungi"}</Button>
      {esistente && <Button variant="ghost" full icon={Trash2} onClick={elimina} style={{ marginTop: 8, color: C.red }}>Elimina</Button>}
      {valore && <ValoreSheet voce={esistente} valore={valore} altri={storia} onClose={() => setValore(null)} onSalvato={onSalvato} />}
    </Sheet>
  );
}

/** Quanto valeva (o quanto restava da pagare) in una certa data. */
function ValoreSheet({ voce, valore, altri, onClose, onSalvato }) {
  const showToast = useToast();
  const esistente = valore.id ? valore : null;
  const [importo, setImporto] = useState(esistente ? String(esistente.valore).replace(".", ",") : "");
  const [data, setData] = useState(esistente?.data || todayLocal());
  const [salvando, setSalvando] = useState(false);

  const salva = async () => {
    const v = leggiImporto(importo);
    if (!(v >= 0)) { showToast("Scrivi quanto", "error"); return; }
    // Un solo valore per giorno: se c'è già, quello nuovo lo sostituisce.
    const stessoGiorno = altri.find((x) => x.data === data && x.id !== esistente?.id);
    if (stessoGiorno && esistente) { showToast("In quella data c'è già un altro valore: modificate quello", "error"); return; }
    const id = esistente?.id || stessoGiorno?.id;
    setSalvando(true);
    const { data: righe, error } = id
      ? await supabase.from("patrimonio_valori").update({ data, valore: v }).eq("id", id).select("id")
      : await supabase.from("patrimonio_valori").insert({ voce_id: voce.id, data, valore: v }).select("id");
    setSalvando(false);
    if (error || !righe?.length) { showToast("Non salvato: " + (error?.message || NEGATO), "error"); return; }
    showToast("Valore salvato");
    onSalvato();
  };
  const elimina = async () => {
    const { error } = await deleteWithUndo({ table: "patrimonio_valori", id: esistente.id, showToast, messaggio: "Valore eliminato" });
    if (error) { showToast("Non eliminato: " + error.message, "error"); return; }
    onSalvato();
  };

  return (
    <Sheet title={esistente ? "Modifica valore" : "Aggiorna valore"} onClose={onClose} zIndex={60}>
      <AmountInput value={importo} onChange={setImporto} autoFocus={!esistente} />
      <Field label="In che data"><TextInput type="date" value={data} max={todayLocal()} onChange={(e) => e.target.value && setData(e.target.value)} aria-label="Data del valore" /></Field>
      <Button variant="primary" full loading={salvando} onClick={salva}>Salva</Button>
      {esistente && altri.length > 1 && <Button variant="ghost" full icon={Trash2} onClick={elimina} style={{ marginTop: 8, color: C.red }}>Elimina</Button>}
      {esistente && altri.length === 1 && <Hint style={{ marginTop: 10 }}>È l'unico valore: potete correggerlo, oppure eliminare tutta la voce.</Hint>}
    </Sheet>
  );
}
