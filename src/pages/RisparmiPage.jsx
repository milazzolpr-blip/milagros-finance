import React, { useEffect, useState } from "react";
import { useOutletContext, useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, PiggyBank, Pencil, Trash2 } from "lucide-react";
import { C, euroPlain, tint, todayLocal } from "../theme";
import { PageTitle, Button, Stat, Progress, EmptyState, Notice, SkeletonPage, SwipeRow, Hint } from "../components/ds";
import { dataBreve } from "../lib/date";
import { supabase } from "../lib/supabase";
import ContoDetailSheet from "../components/ContoDetailSheet";
import ContoFormSheet from "../components/ContoFormSheet";
import { deleteWithUndo, segnalaDatiCambiati, EVENTO_DATI_CAMBIATI } from "../lib/deleteWithUndo";
import { useToast } from "../contexts/ToastContext";
import { ritmoRisparmio } from "../lib/scadenze";

const MESI_NOMI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m) => `${MESI_NOMI[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;

export default function RisparmiPage() {
  const { workspace, isReader, refreshKey } = useOutletContext();
  const showToast = useToast();
  const [modifica, setModifica] = useState(null);
  const navigate = useNavigate();
  const [conti, setConti] = useState([]);
  const [saldi, setSaldi] = useState({});
  const [movimenti, setMovimenti] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selezionato, setSelezionato] = useState(null);
  const [showNuovo, setShowNuovo] = useState(false);

  const load = React.useCallback(() => {
    if (!workspace) return;
    setLoading(true);
    setLoadError("");
    Promise.all([
      supabase.from("conti_deposito").select("*").eq("workspace_id", workspace.id).order("created_at", { ascending: false }),
      supabase.from("deposito_movimenti").select("conto_id, importo, tipo, date"),
    ]).then(([contiRes, movRes]) => {
      if (contiRes.error) setLoadError(contiRes.error.message);
      const s = {};
      const perConto = {};
      (movRes.data || []).forEach((m) => {
        (perConto[m.conto_id] = perConto[m.conto_id] || []).push(m);
        s[m.conto_id] = (s[m.conto_id] || 0) + (m.tipo === "deposito" ? Number(m.importo) : -Number(m.importo));
      });
      setSaldi(s);
      setMovimenti(perConto);
      setConti(contiRes.data || []);
      setLoading(false);
    });
  }, [workspace]);

  useEffect(() => { load(); }, [load, refreshKey]);
  // Dopo un "Annulla" (o una modifica fatta altrove) rileggi gli obiettivi.
  useEffect(() => {
    window.addEventListener(EVENTO_DATI_CAMBIATI, load);
    return () => window.removeEventListener(EVENTO_DATI_CAMBIATI, load);
  }, [load]);

  const elimina = async (c) => {
    const { error } = await deleteWithUndo({ table: "conti_deposito", id: c.id, showToast, messaggio: `"${c.nome}" eliminato`, figli: [{ table: "deposito_movimenti", fk: "conto_id" }] });
    if (error) { showToast("Eliminazione non riuscita: " + error.message, "error"); return; }
    segnalaDatiCambiati();
  };

  if (!workspace) return null;

  const totaleMessoDaParte = conti.reduce((t, c) => t + (saldi[c.id] || 0), 0);
  const oggiISO = todayLocal();
  const ritmoTotale = conti.reduce((t, c) => t + ritmoRisparmio(movimenti[c.id] || [], 0, null, oggiISO).alMese, 0);

  // Quanto mettere da parte al mese per arrivare all'obiettivo entro la data.
  const alMese = (c, saldo) => {
    if (!c.target_amount || !c.target_date) return null;
    const manca = Number(c.target_amount) - saldo;
    if (manca <= 0) return 0;
    const oggi = new Date(todayLocal() + "T00:00:00");
    const fine = new Date(c.target_date + "T00:00:00");
    const mesi = Math.max(1, (fine.getFullYear() - oggi.getFullYear()) * 12 + (fine.getMonth() - oggi.getMonth()) + (fine.getDate() >= oggi.getDate() ? 0 : -1) + 1);
    return fine < oggi ? -1 : manca / mesi;
  };

  return (
    <div>
      <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => navigate(-1)} style={{ marginLeft: -10, marginBottom: 6 }}>Indietro</Button>
      <PageTitle title="Risparmi" subtitle="Obiettivi per cui mettete da parte"
        action={!isReader && conti.length > 0 ? <Button size="sm" icon={Plus} onClick={() => setShowNuovo(true)}>Nuovo</Button> : null} />

      {loading && <SkeletonPage righe={2} />}
      {loadError && <Notice tone="danger">Non riesco a caricare gli obiettivi: {loadError}</Notice>}
      {!loading && conti.length === 0 && (
        <EmptyState icon={PiggyBank} color={C.green} title="Il primo obiettivo"
          text="Una vacanza, un fondo per le emergenze, un regalo importante: segnate quanto mettete da parte e vedete quanto manca."
          action={!isReader && <Button variant="primary" icon={Plus} onClick={() => setShowNuovo(true)}>Nuovo obiettivo</Button>} />
      )}

      {conti.length > 0 && (
        <Stat big label="Messi da parte in tutto" value={euroPlain(totaleMessoDaParte)} color={C.green} sub={`${conti.length} ${conti.length === 1 ? "obiettivo" : "obiettivi"}${ritmoTotale > 0 ? ` · ultimi 3 mesi: ${euroPlain(ritmoTotale)} al mese` : ""}`} style={{ marginBottom: 14 }} />
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {conti.map((c) => {
          const saldo = saldi[c.id] || 0;
          const target = c.target_amount ? Number(c.target_amount) : null;
          const mese = alMese(c, saldo);
          const raggiunto = target != null && saldo >= target;
          const ritmo = ritmoRisparmio(movimenti[c.id] || [], saldo, target, oggiISO);
          const inRitardo = ritmo.arrivo && c.target_date && ritmo.arrivo > c.target_date.slice(0, 7);
          return (
            <div key={c.id} style={{ borderRadius: 22, overflow: "hidden", border: `1px solid ${raggiunto ? C.green : C.border}` }}>
            <SwipeRow disabled={isReader} azioni={[
              { label: "Modifica", icon: Pencil, color: C.sky, onClick: () => setModifica(c) },
              { label: "Elimina", icon: Trash2, color: C.red, onClick: () => elimina(c) },
            ]}>
            <button onClick={() => setSelezionato(c)} className="w-full text-left"
              style={{ backgroundColor: C.panel, border: "none", borderRadius: 0, padding: 16, color: C.text, display: "block" }}>
              <div className="flex items-center" style={{ gap: 12, marginBottom: target ? 12 : 0 }}>
                <div style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: tint(c.colore || C.green, 0.16), display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, flexShrink: 0 }}>{c.icona || "🐷"}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="truncate" style={{ fontSize: 16, fontWeight: 700, color: C.text }}>{c.nome}</div>
                  <div style={{ fontSize: 13, color: C.muted }}>
                    {raggiunto ? "Obiettivo raggiunto" : target ? `Mancano ${euroPlain(target - saldo)}` : "Senza obiettivo"}{c.target_date ? ` · entro ${dataBreve(c.target_date)}` : ""}
                  </div>
                </div>
                <div style={{ fontSize: 18, fontWeight: 800, color: C.green, flexShrink: 0 }}>{euroPlain(saldo)}</div>
              </div>
              {target != null && <Progress value={saldo} max={target} color={C.green} height={10} />}
              {mese != null && !raggiunto && (
                <div style={{ fontSize: 13, marginTop: 8, color: mese < 0 ? C.red : C.text }}>
                  {mese < 0 ? "La data è passata: aggiorna l'obiettivo" : <>Per arrivarci: <strong>{euroPlain(mese)} al mese</strong></>}
                </div>
              )}
              {target != null && !raggiunto && (
                <div style={{ fontSize: 13, marginTop: 4, color: inRitardo ? C.amber : C.muted }}>
                  {ritmo.arrivo
                    ? <>Al ritmo attuale ({euroPlain(ritmo.alMese)} al mese) ci arrivate a <strong style={{ color: inRitardo ? C.amber : C.text }}>{nomeMese(ritmo.arrivo)}</strong>{inRitardo ? ", dopo la data scelta" : ""}</>
                    : (movimenti[c.id] || []).length ? "Negli ultimi 3 mesi non avete messo niente da parte qui" : "Ancora nessun versamento: toccate per aggiungere il primo"}
                </div>
              )}
            </button>
            </SwipeRow>
            </div>
          );
        })}
      </div>
      {conti.length > 0 && !isReader && <Hint style={{ marginTop: 10, textAlign: "center" }}>Scorri un obiettivo verso sinistra per modificarlo o eliminarlo.</Hint>}

      {selezionato && <ContoDetailSheet conto={selezionato} workspace={workspace} onClose={() => setSelezionato(null)} onChanged={load} readOnly={isReader} />}
      {showNuovo && <ContoFormSheet workspace={workspace} onClose={() => setShowNuovo(false)} onSaved={() => { setShowNuovo(false); load(); }} />}
      {modifica && <ContoFormSheet workspace={workspace} existing={modifica} onClose={() => setModifica(null)} onSaved={() => { setModifica(null); load(); }} onDeleted={() => setModifica(null)} />}
    </div>
  );
}
