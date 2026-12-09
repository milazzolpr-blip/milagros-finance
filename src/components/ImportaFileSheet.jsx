import React, { useMemo, useRef, useState } from "react";
import { FileUp, Upload, AlertTriangle } from "lucide-react";
import { C, euroPlain } from "../theme";
import { Sheet } from "./ui";
import { Field, Select, Chips, Button, Notice, Hint, ListGroup, ListRow, Segmented } from "./ds";
import { supabase } from "../lib/supabase";
import { fetchAllTransactions, invalidateTransactions } from "../lib/fetchAllTransactions";
import { leggiFile, trovaIntestazione, indovinaColonne, interpretaRighe, segnaDoppioni } from "../lib/importaFile";
import { abitudiniVoci, categoriaPerParole } from "../lib/inserimentoRapido";
import { dataBreve } from "../lib/date";
import { segnalaDatiCambiati } from "../lib/deleteWithUndo";

/**
 * Importa movimenti da un estratto conto o da un'altra app (CSV o Excel).
 * Le colonne si riconoscono da sole e si possono correggere; i movimenti già presenti si saltano;
 * la categoria si propone dalla vostra storia. Nulla viene salvato prima della conferma.
 */
export default function ImportaFileSheet({ workspace, members, member, categorie, onClose, onDone }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [righe, setRighe] = useState(null);
  const [inizio, setInizio] = useState(-1);
  const [col, setCol] = useState(null);
  const [modo, setModo] = useState("unico"); // "unico" (importo con segno) | "separati" (entrate e uscite)
  const [chi, setChi] = useState(member?.id || members[0]?.id || null);
  const [esistenti, setEsistenti] = useState([]);
  const [errore, setErrore] = useState("");
  const [salvo, setSalvo] = useState(false);

  const scegli = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErrore(""); setRighe(null);
    try {
      const [r, tx] = await Promise.all([leggiFile(f), fetchAllTransactions(workspace.id)]);
      const i = trovaIntestazione(r);
      if (i < 0) { setErrore("Non trovo le colonne: nel file serve almeno una colonna con la data e una con l'importo (oppure entrate e uscite)."); return; }
      const c = indovinaColonne(r[i]);
      setFile(f); setRighe(r); setInizio(i); setCol(c); setEsistenti(tx);
      setModo(c.importo >= 0 ? "unico" : "separati");
    } catch (err) {
      setErrore("Non riesco a leggere il file: " + err.message);
    }
  };

  const intestazione = righe ? righe[inizio].map((x, i) => ({ i, nome: String(x || `Colonna ${i + 1}`) })) : [];
  const colonneUsate = col && (modo === "unico" ? { ...col, uscita: -1, entrata: -1 } : { ...col, importo: -1 });

  // Anteprima: movimenti letti, doppioni, categoria proposta.
  const anteprima = useMemo(() => {
    if (!righe || !colonneUsate || colonneUsate.data < 0) return null;
    const { movimenti, scartate } = interpretaRighe(righe.slice(inizio + 1), colonneUsate);
    const microEsistenti = new Map(categorie.filter((c) => c.micro_categoria).map((c) => [c.micro_categoria.toLowerCase(), c]));
    const abitudini = abitudiniVoci(esistenti);
    const conCategoria = segnaDoppioni(movimenti, esistenti).map((m) => {
      const dalFile = m.categoria && microEsistenti.get(m.categoria.toLowerCase());
      if (dalFile) return { ...m, macro: dalFile.macro_categoria, micro: dalFile.micro_categoria };
      const simile = categoriaPerParole(m.voce, abitudini.filter((a) => a.tipo === m.tipo));
      return simile ? { ...m, macro: simile.macro, micro: simile.micro } : m;
    });
    const nuovi = conCategoria.filter((m) => !m.doppione);
    return { tutti: conCategoria, nuovi, doppioni: conCategoria.length - nuovi.length, scartate, categorizzati: nuovi.filter((m) => m.macro).length };
  }, [righe, inizio, JSON.stringify(colonneUsate), esistenti, categorie]); // eslint-disable-line

  const importa = async () => {
    if (!anteprima?.nuovi.length || !chi) return;
    setSalvo(true); setErrore("");
    const daInserire = anteprima.nuovi.map((m) => ({
      workspace_id: workspace.id, member_id: chi, date: m.date, mese: m.date.slice(0, 7), tipo: m.tipo, importo: m.importo,
      voce: m.voce, macro_categoria: m.macro || null, micro_categoria: m.micro || null, note: `Importato da ${file.name}`,
    }));
    let fatti = 0;
    for (let i = 0; i < daInserire.length; i += 500) {
      const { error } = await supabase.from("transactions").insert(daInserire.slice(i, i + 500));
      if (error) { setSalvo(false); setErrore(`Importazione interrotta: ${error.message} (salvati ${fatti} su ${daInserire.length})`); invalidateTransactions(); return; }
      fatti += Math.min(500, daInserire.length - i);
    }
    invalidateTransactions();
    segnalaDatiCambiati();
    setSalvo(false);
    onDone?.(fatti);
  };

  const sceltaColonna = (chiave, label, facoltativa) => (
    <Field label={label} hint={facoltativa ? "facoltativa" : undefined}>
      <Select value={colonneUsate[chiave]} onChange={(e) => setCol((c) => ({ ...c, [chiave]: Number(e.target.value) }))}>
        <option value={-1}>{facoltativa ? "Nessuna" : "Scegli la colonna"}</option>
        {intestazione.map((h) => <option key={h.i} value={h.i}>{h.nome}</option>)}
      </Select>
    </Field>
  );

  return (
    <Sheet onClose={onClose} title="Importa movimenti">
      <input ref={inputRef} type="file" accept=".csv,.txt,.xlsx,.xls" style={{ display: "none" }} onChange={scegli} />
      {!righe && (
        <>
          <Hint style={{ marginBottom: 14 }}>
            L'estratto conto della banca, della carta o di un'altra app: file CSV o Excel. Riconosco le colonne da solo, salto i movimenti che avete già e propongo le categorie. Prima di salvare vedete tutto.
          </Hint>
          <Button full variant="primary" icon={FileUp} onClick={() => inputRef.current?.click()}>Scegli il file</Button>
        </>
      )}
      {errore && <Notice tone="danger" icon={AlertTriangle}>{errore}</Notice>}

      {righe && colonneUsate && (
        <>
          <Hint style={{ marginBottom: 12 }}>{file.name} · {righe.length - inizio - 1} righe. Controlla le colonne:</Hint>
          {sceltaColonna("data", "Data")}
          {sceltaColonna("descrizione", "Descrizione", true)}
          <Segmented value={modo} onChange={setModo} options={[{ key: "unico", label: "Un importo (+/−)" }, { key: "separati", label: "Entrate e uscite" }]} style={{ marginBottom: 12 }} />
          {modo === "unico" ? sceltaColonna("importo", "Importo") : (<>{sceltaColonna("uscita", "Uscite")}{sceltaColonna("entrata", "Entrate", true)}</>)}
          {sceltaColonna("categoria", "Categoria", true)}
          {members.length > 1 && (
            <Field label="Di chi sono questi movimenti">
              <Chips value={chi} onChange={(k) => k && setChi(k)} options={members.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || C.purple, dot: true }))} />
            </Field>
          )}

          {anteprima && (
            <>
              <div style={{ backgroundColor: C.panel2, border: `1px solid ${C.border}`, borderRadius: 18, padding: 14, margin: "6px 0 10px" }}>
                <div style={{ fontSize: 17, fontWeight: 800 }}>{anteprima.nuovi.length} movimenti nuovi</div>
                <Hint style={{ marginTop: 4 }}>
                  {[anteprima.doppioni ? `${anteprima.doppioni} già presenti, li salto` : null,
                    anteprima.scartate ? `${anteprima.scartate} righe senza data o importo` : null,
                    anteprima.nuovi.length ? `${anteprima.categorizzati} con categoria proposta, gli altri li sistemate dopo` : null].filter(Boolean).join(" · ") || "Tutto pronto"}
                </Hint>
              </div>
              {anteprima.nuovi.length > 0 && (
                <ListGroup style={{ marginBottom: 12 }}>
                  {anteprima.nuovi.slice(0, 6).map((m, i) => (
                    <ListRow key={i} title={m.voce} subtitle={`${dataBreve(m.date)} · ${m.micro || m.macro || "senza categoria"}`}
                      right={`${m.tipo === "uscita" ? "−" : "+"}${euroPlain(m.importo)}`} rightColor={m.tipo === "uscita" ? C.red : C.green} chevron={false} />
                  ))}
                  {anteprima.nuovi.length > 6 && <Hint style={{ padding: "6px 12px 10px" }}>…e altri {anteprima.nuovi.length - 6}</Hint>}
                </ListGroup>
              )}
            </>
          )}
          <div className="flex" style={{ gap: 8 }}>
            <Button full onClick={() => { setRighe(null); setFile(null); }}>Altro file</Button>
            <Button full variant="primary" icon={Upload} onClick={importa} loading={salvo} disabled={!anteprima?.nuovi.length || !chi}>
              Importa {anteprima?.nuovi.length || ""}
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
