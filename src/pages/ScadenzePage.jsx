import React, { useEffect, useState } from "react";
import { useOutletContext, useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, CheckCircle2, Circle, Receipt } from "lucide-react";
import { C, euroPlain, todayLocal, tint } from "../theme";
import { PageTitle, Segmented, Stat, ListGroup, ListRow, Button, EmptyState, Hint } from "../components/ds";
import { addDaysISO, dataBreve } from "../lib/date";
import { supabase } from "../lib/supabase";
import { pagaScadenza } from "../lib/pagaScadenza";
import ScadenzaSheet from "../components/ScadenzaSheet";

export default function ScadenzePage({ inline }) {
  const { workspace, member, refreshKey, bumpRefresh, isReader, showToast } = useOutletContext();
  const navigate = useNavigate();
  const [scadenze, setScadenze] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState("da_pagare");
  const [editing, setEditing] = useState(null);
  const [showNuova, setShowNuova] = useState(false);
  const [payingId, setPayingId] = useState(null);

  const load = React.useCallback(() => {
    if (!workspace) return;
    setLoading(true);
    Promise.all([
      supabase.from("scadenze").select("*").eq("workspace_id", workspace.id).order("data_scadenza", { ascending: true }),
      supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
    ]).then(([scadRes, memRes]) => {
      setScadenze(scadRes.data || []);
      setMembers(memRes.data || []);
      setLoading(false);
    });
  }, [workspace]);

  useEffect(() => { load(); }, [load, refreshKey]);

  if (!workspace) return null;

  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));
  const oggi = todayLocal();

  const filtrate = scadenze.filter((s) => {
    if (filtro === "da_pagare") return s.stato === "da_pagare";
    if (filtro === "pagate") return s.stato === "pagato";
    return true;
  });

  const handleSegnaPagato = async (scadenza) => {
    setPayingId(scadenza.id);
    await pagaScadenza({ scadenza, workspace, member, showToast, onVedi: () => navigate("/app/finanza") });
    setPayingId(null);
    load();
    bumpRefresh?.();
  };

  const handleSaved = () => {
    setEditing(null);
    setShowNuova(false);
    load();
  };

  const daPagare = scadenze.filter((x) => x.stato === "da_pagare");
  const totaleDaPagare = daPagare.reduce((t, x) => t + Number(x.importo || 0), 0);
  const scadute = daPagare.filter((x) => x.data_scadenza < oggi);
  const fraSette = addDaysISO(oggi, 7);
  const gruppi = filtro === "pagate"
    ? [{ titolo: "Pagate", colore: C.green, voci: filtrate.slice().reverse() }]
    : [
        { titolo: "Scadute", colore: C.red, voci: filtrate.filter((x) => x.stato === "da_pagare" && x.data_scadenza < oggi) },
        { titolo: "Entro 7 giorni", colore: C.amber, voci: filtrate.filter((x) => x.stato === "da_pagare" && x.data_scadenza >= oggi && x.data_scadenza <= fraSette) },
        { titolo: "Più avanti", colore: C.sky, voci: filtrate.filter((x) => x.stato === "da_pagare" && x.data_scadenza > fraSette) },
        ...(filtro === "tutte" ? [{ titolo: "Pagate", colore: C.green, voci: filtrate.filter((x) => x.stato === "pagato").reverse() }] : []),
      ];

  const riga = (x) => {
    const scaduta = x.stato === "da_pagare" && x.data_scadenza < oggi;
    const person = memberById[x.member_id];
    const isPaying = payingId === x.id;
    const giorni = Math.round((new Date(x.data_scadenza + "T00:00:00") - new Date(oggi + "T00:00:00")) / 86400000);
    const quando = x.stato === "pagato"
      ? `Pagata ${x.data_pagamento ? dataBreve(x.data_pagamento).toLowerCase() : ""}`
      : scaduta ? `Scaduta da ${-giorni} ${-giorni === 1 ? "giorno" : "giorni"}` : giorni === 0 ? "Scade oggi" : giorni === 1 ? "Scade domani" : `${dataBreve(x.data_scadenza)} · tra ${giorni} giorni`;
    return (
      <ListRow key={x.id} onClick={() => setEditing(x)} chevron={false}
        leading={
          <button onClick={(e) => { e.stopPropagation(); if (!isReader && x.stato === "da_pagare") handleSegnaPagato(x); }}
            disabled={isReader || x.stato !== "da_pagare" || isPaying} aria-label={x.stato === "pagato" ? "Pagata" : `Segna "${x.titolo}" come pagata`}
            style={{ width: 40, height: 40, borderRadius: 9999, border: "none", backgroundColor: tint(x.stato === "pagato" ? C.green : scaduta ? C.red : C.amber, 0.16), display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            {x.stato === "pagato" ? <CheckCircle2 size={20} style={{ color: C.green }} /> : <Circle size={20} style={{ color: scaduta ? C.red : C.amber }} />}
          </button>
        }
        title={x.titolo}
        subtitle={[isPaying ? "Registrazione…" : quando, person?.display_name, x.ricorrenza && x.ricorrenza !== "nessuna" ? (x.ricorrenza === "mensile" ? "ogni mese" : "ogni anno") : null].filter(Boolean).join(" · ")}
        right={x.importo != null ? euroPlain(x.importo) : null} rightColor={x.stato === "pagato" ? C.green : scaduta ? C.red : C.text} />
    );
  };

  return (
    <div>
      {!inline && (
        <>
          <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => navigate(-1)} style={{ marginLeft: -10, marginBottom: 6 }}>Indietro</Button>
          <PageTitle title="Scadenze" subtitle="Bollette, rate, assicurazioni"
            action={!isReader ? <Button size="sm" icon={Plus} onClick={() => setShowNuova(true)}>Nuova</Button> : null} />
        </>
      )}

      {!loading && scadenze.length > 0 && (
        <div className="flex" style={{ gap: 8, marginBottom: 14 }}>
          <Stat label="Da pagare" value={euroPlain(totaleDaPagare)} sub={`${daPagare.length} ${daPagare.length === 1 ? "scadenza" : "scadenze"}`} />
          <Stat label="Scadute" value={scadute.length} color={scadute.length ? C.red : C.green} sub={scadute.length ? "da sistemare" : "nessuna"} />
        </div>
      )}

      <Segmented value={filtro} onChange={setFiltro} options={[{ key: "da_pagare", label: "Da pagare" }, { key: "pagate", label: "Pagate" }, { key: "tutte", label: "Tutte" }]} />

      {loading && <div style={{ color: C.muted, fontSize: 14, textAlign: "center", padding: "40px 0" }}>Caricamento…</div>}
      {!loading && filtrate.length === 0 && (
        <EmptyState icon={filtro === "da_pagare" ? CheckCircle2 : Receipt} color={filtro === "da_pagare" ? C.green : C.amber}
          title={filtro === "da_pagare" ? "Tutto pagato" : "Nessuna scadenza"}
          text={filtro === "da_pagare" ? "Non c'è niente in sospeso. Aggiungi bollette e rate per ricevere i promemoria." : "Qui compariranno le scadenze."}
          action={!isReader && <Button variant="primary" icon={Plus} onClick={() => setShowNuova(true)}>Nuova scadenza</Button>} />
      )}

      {gruppi.filter((g) => g.voci.length).map((g) => (
        <div key={g.titolo} style={{ marginBottom: 14 }}>
          <div className="flex items-center gap-2" style={{ fontSize: 14, fontWeight: 700, color: g.colore, padding: "0 6px 6px" }}>
            {g.titolo} · {g.voci.length}
          </div>
          <ListGroup>{g.voci.map(riga)}</ListGroup>
        </div>
      ))}

      {!isReader && filtrate.some((x) => x.stato === "da_pagare") && (
        <Hint style={{ textAlign: "center" }}>Tocca il cerchio per segnare pagato: la spesa va in Finanza e, se si ripete, viene creata la prossima.</Hint>
      )}
      {inline && !isReader && filtrate.length > 0 && (
        <Button full variant="ghost" icon={Plus} onClick={() => setShowNuova(true)} style={{ marginTop: 8 }}>Nuova scadenza</Button>
      )}

      {editing && <ScadenzaSheet workspace={workspace} existing={editing} onClose={() => setEditing(null)} onSaved={handleSaved} onDeleted={handleSaved} />}
      {showNuova && <ScadenzaSheet workspace={workspace} onClose={() => setShowNuova(false)} onSaved={handleSaved} />}
    </div>
  );
}
