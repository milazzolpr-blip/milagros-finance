import React, { useEffect, useState } from "react";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, FolderOpen, Pencil } from "lucide-react";
import { C, euro, euroPlain, tint } from "../theme";
import { Sheet } from "./ui";
import { Button, Stat, Chips, ListGroup, ListRow, Progress, Notice, Hint, EmptyState, SkeletonList } from "./ds";
import { dataBreve } from "../lib/date";
import { supabase } from "../lib/supabase";
import TransactionModal from "./TransactionModal";
import NewCapitoloSheet from "./NewCapitoloSheet";

/**
 * Rilevamento doppioni: due movimenti della stessa persona, con la stessa voce o la stessa
 * sottocategoria, a non più di 2 giorni di distanza e con importo praticamente uguale
 * (differenza entro 50 centesimi o l'1%). Prima il criterio era molto più largo (±15% o ±3 €
 * nella stessa macro categoria) e segnalava quasi tutto: due caffè diversi risultavano doppioni.
 * Resta un aiuto per il controllo a occhio, non cancella nulla.
 */
export function detectPossibleDuplicates(transazioni) {
  const flagged = new Set();
  const norm = (x) => (x || "").trim().toLowerCase();
  for (let i = 0; i < transazioni.length; i++) {
    for (let j = i + 1; j < transazioni.length; j++) {
      const a = transazioni[i], b = transazioni[j];
      if (a.member_id !== b.member_id || a.tipo !== b.tipo) continue;
      const stessaVoce = norm(a.voce) && norm(a.voce) === norm(b.voce);
      const stessaSotto = a.micro_categoria && a.micro_categoria === b.micro_categoria;
      if (!stessaVoce && !stessaSotto) continue;
      const dateDiff = Math.abs(new Date(a.date) - new Date(b.date)) / 86400000;
      if (dateDiff > 2) continue;
      const impA = Number(a.importo), impB = Number(b.importo);
      const impDiff = Math.abs(impA - impB);
      if (impDiff <= 0.5 || impDiff / Math.max(impA, impB, 1) <= 0.01) {
        flagged.add(a.id);
        flagged.add(b.id);
      }
    }
  }
  return flagged;
}

export default function CapitoloDetailSheet({ capitolo: capitoloIniziale, workspace, members, onClose, bumpRefresh, readOnly }) {
  const [capitolo, setCapitolo] = useState(capitoloIniziale);
  const [modifica, setModifica] = useState(false);
  const [transazioni, setTransazioni] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [filtroPersona, setFiltroPersona] = useState("tutti");
  const [filtroCategoria, setFiltroCategoria] = useState("tutte");

  const load = React.useCallback(() => {
    setLoading(true);
    supabase
      .from("transactions")
      .select("*")
      .eq("workspace_id", workspace.id)
      .eq("capitolo_id", capitolo.id)
      .order("date", { ascending: true })
      .then(({ data }) => {
        setTransazioni(data || []);
        setLoading(false);
      });
  }, [workspace.id, capitolo.id]);

  useEffect(() => { load(); }, [load]);

  const handleEditDone = () => {
    setEditing(null);
    load();
    bumpRefresh?.();
  };

  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));

  const categorieDisponibili = [...new Set(transazioni.map((t) => t.macro_categoria).filter(Boolean))].sort();
  const personeDisponibili = [...new Set(transazioni.map((t) => t.member_id).filter(Boolean))];

  const filtrate = transazioni.filter((t) => {
    if (filtroPersona !== "tutti" && t.member_id !== filtroPersona) return false;
    if (filtroCategoria !== "tutte" && t.macro_categoria !== filtroCategoria) return false;
    return true;
  });

  const totale = filtrate.reduce((s, t) => s + (t.tipo === "uscita" ? -Number(t.importo) : Number(t.importo)), 0);
  const duplicatiFlagged = detectPossibleDuplicates(filtrate);
  const numCoppieDoppioni = duplicatiFlagged.size; // conteggio voci coinvolte, non coppie esatte

  const uscite = filtrate.filter((t) => t.tipo === "uscita");
  const totaleUscite = uscite.reduce((x, t) => x + Number(t.importo), 0);
  const raggruppa = (chiave) => Object.entries(uscite.reduce((m, t) => { const k = chiave(t) || "Senza categoria"; m[k] = (m[k] || 0) + Number(t.importo); return m; }, {}))
    .sort((x, y) => y[1] - x[1]);
  // Se una sola categoria fa quasi tutto (es. "Viaggi" in un viaggio), si divide per sottocategoria.
  const perMacro = raggruppa((t) => t.macro_categoria);
  const perCategoria = perMacro.length && perMacro[0][1] / (totaleUscite || 1) > 0.8
    ? raggruppa((t) => t.micro_categoria || t.voce)
    : perMacro;
  const giorniCapitolo = capitolo.data_inizio && capitolo.data_fine
    ? Math.round((new Date(capitolo.data_fine + "T00:00:00") - new Date(capitolo.data_inizio + "T00:00:00")) / 86400000) + 1 : null;
  const PALETTE = [C.violet, C.sky, C.amber, C.green, C.fuchsia, C.orange];

  return (
    <Sheet onClose={onClose} title={`${capitolo.icona || "📁"} ${capitolo.nome}`}
      right={!readOnly && <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setModifica(true)}>Modifica</Button>}>
      {modifica && (
        <NewCapitoloSheet workspaceId={workspace.id} existing={capitolo} zIndex={60} onClose={() => setModifica(false)}
          onCreated={(c) => { setCapitolo(c); setModifica(false); bumpRefresh?.(); }}
          onDeleted={() => { setModifica(false); onClose(); }} />
      )}
      {(capitolo.descrizione || capitolo.data_inizio) && (
        <Hint style={{ marginBottom: 12 }}>
          {[capitolo.descrizione, capitolo.data_inizio && capitolo.data_fine ? `${dataBreve(capitolo.data_inizio)} – ${dataBreve(capitolo.data_fine)}` : null].filter(Boolean).join(" · ")}
        </Hint>
      )}

      {loading ? (
        <SkeletonList righe={3} />
      ) : (
        <>
          <div className="flex" style={{ gap: 8, marginBottom: 12 }}>
            <Stat label="Totale" value={euro(totale)} color={totale >= 0 ? C.green : C.red} sub={`${filtrate.length} movimenti`} />
            {giorniCapitolo && <Stat label="Al giorno" value={euroPlain(totaleUscite / giorniCapitolo)} sub={`su ${giorniCapitolo} giorni`} />}
          </div>

          {perCategoria.length > 1 && (
            <ListGroup style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12, marginBottom: 12 }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Dove sono andati</div>
              {perCategoria.slice(0, 5).map(([cat, imp], i) => (
                <Progress key={cat} value={imp} max={totaleUscite || 1} color={PALETTE[i % PALETTE.length]}
                  label={cat} right={`${euroPlain(imp)} · ${Math.round((imp / (totaleUscite || 1)) * 100)}%`} />
              ))}
            </ListGroup>
          )}

          {personeDisponibili.length > 1 && (
            <Chips style={{ marginBottom: 10 }} value={filtroPersona} onChange={(k) => setFiltroPersona(k || "tutti")}
              options={[{ key: "tutti", label: "Tutti" }, ...personeDisponibili.map((id) => ({ key: id, label: memberById[id]?.display_name || "?", color: memberById[id]?.colore || C.purple, dot: true }))]} />
          )}
          {categorieDisponibili.length > 1 && (
            <Chips style={{ marginBottom: 14 }} value={filtroCategoria} onChange={(k) => setFiltroCategoria(k || "tutte")}
              options={[{ key: "tutte", label: "Tutte le categorie" }, ...categorieDisponibili.map((cat) => ({ key: cat, label: cat, color: C.violet }))]} />
          )}

          {numCoppieDoppioni > 0 && (
            <Notice tone="warning" icon={AlertTriangle}>
              {numCoppieDoppioni} {numCoppieDoppioni === 1 ? "movimento sembra" : "movimenti sembrano"} un doppione: stessa voce e stesso importo, della stessa persona, a un paio di giorni di distanza. Sono evidenziati sotto.
            </Notice>
          )}

          {filtrate.length === 0 && (
            <EmptyState icon={FolderOpen} title={transazioni.length === 0 ? "Ancora vuoto" : "Niente con questo filtro"}
              text={transazioni.length === 0 ? "Quando registri una spesa, attiva \"Fa parte di un capitolo\" e sceglilo." : "Prova a togliere un filtro."} />
          )}

          {filtrate.length > 0 && (
            <ListGroup>
              {filtrate.map((t) => {
                const isDup = duplicatiFlagged.has(t.id);
                const member = memberById[t.member_id];
                return (
                  <ListRow key={t.id} onClick={() => setEditing(t)} chevron={false}
                    style={isDup ? { backgroundColor: tint(C.amber, 0.12), border: `1px solid ${tint(C.amber, 0.4)}` } : undefined}
                    icon={isDup ? AlertTriangle : t.tipo === "uscita" ? ArrowDownRight : ArrowUpRight} color={isDup ? C.amber : t.tipo === "uscita" ? C.red : C.green}
                    title={t.voce} subtitle={[member?.display_name, t.macro_categoria, isDup ? "possibile doppione" : null].filter(Boolean).join(" · ")}
                    right={`${t.tipo === "uscita" ? "−" : "+"}${euroPlain(t.importo)}`} rightSub={dataBreve(t.date)} rightColor={t.tipo === "uscita" ? C.red : C.green} />
                );
              })}
            </ListGroup>
          )}
        </>
      )}

      {editing && (
        <TransactionModal
          workspace={workspace}
          existing={editing}
          zIndex={55}
          onClose={() => setEditing(null)}
          onSaved={handleEditDone}
          onDeleted={handleEditDone}
          readOnly={readOnly}
        />
      )}
    </Sheet>
  );
}
