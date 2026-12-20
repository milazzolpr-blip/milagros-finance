import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight } from "lucide-react";
import { supabase } from "../lib/supabase";
import { C, tint, todayLocal } from "../theme";
import { dataBreve, addDaysISO } from "../lib/date";
import { trovaConflitti } from "../lib/conflitti";
import AttivitaFiglioSheet from "./AttivitaFiglioSheet";
import EventoGenericoSheet from "./EventoGenericoSheet";

/**
 * Da sistemare nei prossimi 7 giorni: attività senza chi accompagna o riprende, persone di turno
 * quando dovrebbero accompagnare, impegni sovrapposti. Un tocco apre la modifica per sistemarlo.
 * Se è tutto a posto mostra una riga verde (solo quando ci sono attività o eventi da controllare).
 */
export default function ConflittiSettimana({ workspace, moduli, refreshKey, readOnly }) {
  const [dati, setDati] = useState(null);
  const [aperto, setAperto] = useState(null); // { kind, riga }
  const [ricarica, setRicarica] = useState(0);
  const oggi = todayLocal();
  const fine = addDaysISO(oggi, 6);

  useEffect(() => {
    if (!workspace) return;
    let annullato = false;
    Promise.all([
      moduli.turni ? supabase.from("turni_assegnati").select("id, member_id, data, ora_inizio, ora_fine, modalita").eq("workspace_id", workspace.id).gte("data", oggi).lte("data", fine) : Promise.resolve({ data: [] }),
      supabase.from("eventi_generici").select("*").eq("workspace_id", workspace.id).gte("data", oggi).lte("data", fine),
      moduli.figli ? supabase.from("entita_attivita").select("*, entita_familiari(nome)").eq("workspace_id", workspace.id).gte("data", oggi).lte("data", fine) : Promise.resolve({ data: [] }),
      supabase.from("workspace_members").select("id, display_name").eq("workspace_id", workspace.id).eq("status", "active"),
    ]).then(([t, e, a, m]) => {
      if (!annullato) setDati({ turni: t.data || [], eventi: e.data || [], attivita: a.data || [], membri: m.data || [] });
    });
    return () => { annullato = true; };
  }, [workspace, moduli.turni, moduli.figli, refreshKey, ricarica, oggi, fine]);

  const conflitti = useMemo(() => (dati ? trovaConflitti({ ...dati, da: oggi, a: fine }) : []), [dati, oggi, fine]);

  // Con una sola persona in casa non c'è nessuno con cui scontrarsi: niente scheda.
  if (!dati || dati.membri.length < 2) return null;
  const daControllare = dati.attivita.length + dati.eventi.length;
  if (!conflitti.length) {
    if (!daControllare) return null;
    return (
      <div className="flex items-center gap-2" style={{ fontSize: 14, color: C.muted, padding: "10px 4px 2px" }}>
        <CheckCircle2 size={16} style={{ color: C.green }} /> Settimana in ordine: ogni attività ha chi accompagna e chi riprende.
      </div>
    );
  }

  const apri = (c) => {
    if (readOnly) return;
    if (c.rif.kind === "attivita") { const riga = dati.attivita.find((x) => x.id === c.rif.id); if (riga) setAperto({ kind: "attivita", riga }); }
    if (c.rif.kind === "evento") { const riga = dati.eventi.find((x) => x.id === c.rif.id); if (riga) setAperto({ kind: "evento", riga }); }
  };
  const chiudi = () => setAperto(null);
  const salvato = () => { setAperto(null); setRicarica((n) => n + 1); };
  const alte = conflitti.filter((c) => c.gravita === "alta").length;

  return (
    <div style={{ backgroundColor: C.panel, border: `1px solid ${tint(alte ? C.red : C.amber, 0.45)}`, borderRadius: 22, padding: 6, marginTop: 14 }}>
      <div className="flex items-center gap-2" style={{ padding: "10px 10px 6px", fontSize: 14, fontWeight: 700, color: alte ? C.red : C.amber }}>
        <AlertTriangle size={16} /> Da sistemare questa settimana · {conflitti.length}
      </div>
      {conflitti.map((c) => (
        <button key={c.chiave} type="button" onClick={() => apri(c)} disabled={readOnly} className="w-full flex items-center gap-3 text-left"
          style={{ minHeight: 56, padding: "8px 10px", borderRadius: 16, border: "none", background: "none", color: C.text }}>
          <span style={{ width: 52, flexShrink: 0, fontSize: 13, color: C.muted, lineHeight: 1.25 }}>
            <span className="block" style={{ fontWeight: 700, color: C.text }}>{dataBreve(c.data, oggi)}</span>{c.ora}
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="block truncate" style={{ fontSize: 15, fontWeight: 600 }}>{c.titolo}</span>
            <span className="block" style={{ fontSize: 13, color: c.gravita === "alta" ? C.red : C.amber, lineHeight: 1.35 }}>{c.testo}</span>
            {c.suggerimento && <span className="block" style={{ fontSize: 13, color: C.muted, lineHeight: 1.35 }}>{c.suggerimento}</span>}
          </span>
          {!readOnly && <ChevronRight size={16} style={{ color: C.muted, flexShrink: 0 }} />}
        </button>
      ))}
      {aperto?.kind === "attivita" && <AttivitaFiglioSheet workspace={workspace} existing={aperto.riga} onClose={chiudi} onSaved={salvato} onDeleted={salvato} />}
      {aperto?.kind === "evento" && <EventoGenericoSheet workspace={workspace} existing={aperto.riga} onClose={chiudi} onSaved={salvato} onDeleted={salvato} />}
    </div>
  );
}
