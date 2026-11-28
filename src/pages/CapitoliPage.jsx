import React, { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Plus, FolderOpen } from "lucide-react";
import { PageTitle, Button, EmptyState } from "../components/ds";
import { dataBreve } from "../lib/date";
import { C, euro, tint } from "../theme";
import { supabase } from "../lib/supabase";
import CapitoloDetailSheet from "../components/CapitoloDetailSheet";
import NewCapitoloSheet from "../components/NewCapitoloSheet";

export default function CapitoliPage() {
  const { workspace, refreshKey, bumpRefresh, isReader } = useOutletContext();
  const [capitoli, setCapitoli] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selezionato, setSelezionato] = useState(null);
  const [showNuovo, setShowNuovo] = useState(false);

  const load = React.useCallback(() => {
    if (!workspace) return;
    setLoading(true);
    Promise.all([
      supabase.from("capitoli_spesa").select("*").eq("workspace_id", workspace.id).order("data_inizio", { ascending: false }),
      supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
      supabase.from("transactions").select("capitolo_id, importo, tipo").eq("workspace_id", workspace.id).not("capitolo_id", "is", null),
    ]).then(([capRes, memRes, txRes]) => {
      setMembers(memRes.data || []);
      const totali = {};
      (txRes.data || []).forEach((t) => {
        if (!totali[t.capitolo_id]) totali[t.capitolo_id] = { totale: 0, count: 0 };
        totali[t.capitolo_id].totale += t.tipo === "uscita" ? -Number(t.importo) : Number(t.importo);
        totali[t.capitolo_id].count += 1;
      });
      const withTotals = (capRes.data || []).map((c) => ({ ...c, _totale: totali[c.id]?.totale ?? 0, _count: totali[c.id]?.count ?? 0 }));
      setCapitoli(withTotals);
      setLoading(false);
    });
  }, [workspace]);

  useEffect(() => { load(); }, [load, refreshKey]);

  if (!workspace) return null;

  const intervallo = (c) => {
    if (!c.data_inizio && !c.data_fine) return null;
    if (c.data_inizio && c.data_fine) return `${dataBreve(c.data_inizio)} – ${dataBreve(c.data_fine)}`;
    return dataBreve(c.data_inizio || c.data_fine);
  };

  return (
    <div>
      <PageTitle title="Capitoli" subtitle="Viaggi, progetti e spese da tenere a parte"
        action={!isReader && capitoli.length > 0 ? <Button size="sm" icon={Plus} onClick={() => setShowNuovo(true)}>Nuovo</Button> : null} />

      {loading && <div style={{ color: C.muted, fontSize: 14, textAlign: "center", padding: "40px 0" }}>Caricamento…</div>}
      {!loading && capitoli.length === 0 && (
        <EmptyState icon={FolderOpen} title="Crea il primo capitolo"
          text="Un capitolo raccoglie le spese di un viaggio, un trasloco o un progetto, per vederne il totale a parte."
          action={!isReader && <Button variant="primary" icon={Plus} onClick={() => setShowNuovo(true)}>Nuovo capitolo</Button>} />
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {capitoli.map((c) => {
          const col = c.colore || C.violet;
          return (
            <button key={c.id} onClick={() => setSelezionato(c)} className="w-full text-left"
              style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: 16, display: "flex", gap: 14, alignItems: "center" }}>
              <div style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: tint(col, 0.16), display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, flexShrink: 0 }}>{c.icona || "📁"}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="truncate" style={{ fontSize: 16, fontWeight: 700, color: C.text }}>{c.nome}</div>
                {c.descrizione && <div className="truncate" style={{ fontSize: 13, color: C.muted, marginTop: 1 }}>{c.descrizione}</div>}
                {intervallo(c) && <div style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>{intervallo(c)}</div>}
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: 17, fontWeight: 800, color: c._totale >= 0 ? C.green : C.red }}>{euro(c._totale)}</div>
                <div style={{ fontSize: 12, color: C.muted }}>{c._count} {c._count === 1 ? "movimento" : "movimenti"}</div>
              </div>
            </button>
          );
        })}
      </div>

      {selezionato && (
        <CapitoloDetailSheet capitolo={selezionato} workspace={workspace} members={members} onClose={() => setSelezionato(null)} bumpRefresh={bumpRefresh} readOnly={isReader} />
      )}
      {showNuovo && (
        <NewCapitoloSheet workspaceId={workspace.id} onClose={() => setShowNuovo(false)} onCreated={() => { setShowNuovo(false); load(); }} />
      )}
    </div>
  );
}
