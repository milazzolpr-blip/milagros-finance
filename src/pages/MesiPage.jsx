import React, { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { C, euro, euroPlain, meseLabelFull, todayLocal } from "../theme";
import { PageTitle, Button, Progress, EmptyState } from "../components/ds";
import { CalendarCheck } from "lucide-react";
import { supabase } from "../lib/supabase";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import MeseDetailSheet from "../components/MeseDetailSheet";
import RiepilogoMeseSheet from "../components/RiepilogoMeseSheet";
import { meseDaProporre } from "../lib/riepilogoMese";

export default function MesiPage() {
  const { workspace, refreshKey, bumpRefresh, isReader } = useOutletContext();
  const [mesi, setMesi] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [meseSelezionato, setMeseSelezionato] = useState(null);
  const [riepilogo, setRiepilogo] = useState(null); // mese "YYYY-MM" aperto nel riepilogo

  useEffect(() => {
    if (!workspace) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      const [tx, { data: mem }] = await Promise.all([
        fetchAllTransactions(workspace.id),
        supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
      ]);
      if (cancelled) return;
      setMembers(mem || []);

      const byMese = {};
      (tx || []).forEach((t) => {
        if (!byMese[t.mese]) byMese[t.mese] = { mese: t.mese, entrate: 0, spese: 0, perMembro: {} };
        const bucket = byMese[t.mese];
        const val = Number(t.importo);
        if (t.tipo === "entrata") bucket.entrate += val; else bucket.spese += val;
        if (!bucket.perMembro[t.member_id]) bucket.perMembro[t.member_id] = { entrate: 0, spese: 0 };
        if (t.tipo === "entrata") bucket.perMembro[t.member_id].entrate += val; else bucket.perMembro[t.member_id].spese += val;
      });

      // ordine cronologico crescente per calcolare il cumulativo, poi si inverte per la vista
      const cronologico = Object.values(byMese).sort((a, b) => (a.mese > b.mese ? 1 : -1));
      let running = 0;
      cronologico.forEach((m) => {
        running += m.entrate - m.spese;
        m.cumulativo = running;
      });
      const list = cronologico.slice().reverse();

      if (cancelled) return;
      setMesi(list);
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [workspace, refreshKey]);

  if (!workspace) return null;

  return (
    <div>
      <PageTitle title="Mesi" subtitle="Mese per mese, dal più recente"
        action={<Button size="sm" variant="secondary" icon={CalendarCheck} onClick={() => setRiepilogo(meseDaProporre(todayLocal()))}>Riepilogo</Button>} />

      {loading && <div style={{ color: C.muted, fontSize: 14, textAlign: "center", padding: "40px 0" }}>Caricamento…</div>}
      {!loading && mesi.length === 0 && (
        <EmptyState icon={CalendarCheck} title="Ancora nessun mese" text="Quando registri le prime spese o entrate, qui trovi il bilancio di ogni mese." />
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {mesi.map((m) => {
          const netto = m.entrate - m.spese;
          const positivo = netto >= 0;
          const pctSpeso = m.entrate > 0 ? Math.round((m.spese / m.entrate) * 100) : null;
          return (
            <button key={m.mese} onClick={() => setMeseSelezionato(m.mese)} className="w-full text-left"
              style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: 16 }}>
              <div className="flex items-baseline justify-between" style={{ gap: 8, marginBottom: 10 }}>
                <span style={{ fontSize: 17, fontWeight: 700, color: C.text }}>{meseLabelFull(m.mese)}</span>
                <span style={{ fontSize: 19, fontWeight: 800, color: positivo ? C.green : C.red }}>{euro(netto)}</span>
              </div>
              <Progress auto value={m.spese} max={m.entrate || m.spese || 1} height={8} />
              <div className="flex justify-between" style={{ fontSize: 13, marginTop: 8, gap: 8 }}>
                <span style={{ color: C.muted }}>
                  <span style={{ color: C.green, fontWeight: 700 }}>+{euroPlain(m.entrate)}</span>
                  {"  "}<span style={{ color: C.red, fontWeight: 700 }}>−{euroPlain(m.spese)}</span>
                </span>
                <span style={{ color: C.muted }}>{pctSpeso != null ? `speso il ${pctSpeso}%` : "nessuna entrata"}</span>
              </div>
              {members.length > 0 && (
                <div className="flex flex-wrap" style={{ gap: "4px 14px", marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.border}`, fontSize: 13 }}>
                  {members.map((mem) => {
                    const dati = m.perMembro[mem.id];
                    if (!dati) return null;
                    return (
                      <span key={mem.id} className="flex items-center gap-1.5">
                        <span style={{ width: 8, height: 8, borderRadius: 9999, backgroundColor: mem.colore || C.purple }} />
                        <span style={{ color: C.text, fontWeight: 600 }}>{mem.display_name}</span>
                        <span style={{ color: C.muted }}>−{euroPlain(dati.spese)}</span>
                      </span>
                    );
                  })}
                  <span style={{ marginLeft: "auto", color: C.muted }}>da sempre {euro(m.cumulativo)}</span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {riepilogo && <RiepilogoMeseSheet workspace={workspace} meseIniziale={riepilogo} onClose={() => setRiepilogo(null)} />}

      {meseSelezionato && (
        <MeseDetailSheet
          workspace={workspace}
          mese={meseSelezionato}
          members={members}
          onClose={() => setMeseSelezionato(null)}
          bumpRefresh={bumpRefresh}
          readOnly={isReader}
        />
      )}
    </div>
  );
}
