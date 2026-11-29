import React, { useEffect, useState } from "react";
import { Search as SearchIcon } from "lucide-react";
import { C, euroPlain } from "../theme";
import { Sheet } from "./ui";
import { TextInput, Hint, EmptyState, Stat, ListGroup, ListRow } from "./ds";
import { dataBreve } from "../lib/date";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { supabase } from "../lib/supabase";
import TransactionModal from "./TransactionModal";

export default function SearchSheet({ workspace, onClose, bumpRefresh, readOnly }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [aggiorna, setAggiorna] = useState(0);

  useEffect(() => {
    if (!query || query.trim().length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    // Virgole e parentesi rompono il filtro "or" di Supabase: le togliamo dal testo cercato.
    const q = query.trim().replace(/[,()%*]/g, " ").trim();
    const handle = setTimeout(async () => {
      const { data } = await supabase
        .from("transactions")
        .select("*")
        .eq("workspace_id", workspace.id)
        .or(`voce.ilike.%${q}%,micro_categoria.ilike.%${q}%,macro_categoria.ilike.%${q}%`)
        .order("date", { ascending: false })
        .limit(200);
      if (cancelled) return;
      setResults(data || []);
      setLoading(false);
    }, 350);
    return () => { cancelled = true; clearTimeout(handle); };
  }, [query, workspace.id, aggiorna]);

  const handleEditDone = () => {
    setEditing(null);
    bumpRefresh?.();
    setAggiorna((n) => n + 1);
  };

  const uscite = results.filter((t) => t.tipo === "uscita").reduce((x, t) => x + Number(t.importo), 0);
  const entrate = results.filter((t) => t.tipo === "entrata").reduce((x, t) => x + Number(t.importo), 0);

  return (
    <Sheet onClose={onClose} title="Cerca">
      <TextInput icon={SearchIcon} autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Benzina, Esselunga, Casa…" aria-label="Cerca nelle transazioni" />

      <div style={{ minHeight: 8 }} />
      {query.trim().length > 0 && query.trim().length < 2 && <Hint>Scrivi almeno 2 lettere.</Hint>}
      {loading && <Hint>Ricerca…</Hint>}
      {!loading && query.trim().length >= 2 && results.length === 0 && (
        <EmptyState icon={SearchIcon} color={C.muted} title="Nessun risultato" text={`Niente con "${query.trim()}" nel nome o nella categoria.`} />
      )}
      {!query && <Hint style={{ marginTop: 6 }}>Cerca per nome della voce o per categoria: vedrai anche quanto avete speso in totale.</Hint>}

      {!loading && results.length > 0 && (
        <>
          <div className="flex" style={{ gap: 8, margin: "6px 0 12px" }}>
            <Stat label={`${results.length}${results.length === 200 ? "+" : ""} movimenti · uscite`} value={euroPlain(uscite)} color={C.red} />
            {entrate > 0 && <Stat label="Entrate" value={euroPlain(entrate)} color={C.green} />}
          </div>
          <ListGroup>
            {results.map((t) => (
              <ListRow key={t.id} onClick={() => setEditing(t)} chevron={false}
                icon={t.tipo === "uscita" ? ArrowDownRight : ArrowUpRight} color={t.tipo === "uscita" ? C.red : C.green}
                title={t.voce} subtitle={t.micro_categoria || t.macro_categoria || "Senza categoria"}
                right={`${t.tipo === "uscita" ? "−" : "+"}${euroPlain(t.importo)}`} rightSub={dataBreve(t.date)} rightColor={t.tipo === "uscita" ? C.red : C.green} />
            ))}
          </ListGroup>
        </>
      )}

      {editing && (
        <TransactionModal workspace={workspace} existing={editing} zIndex={55} onClose={() => setEditing(null)} onSaved={handleEditDone} onDeleted={handleEditDone} readOnly={readOnly} />
      )}
    </Sheet>
  );
}
