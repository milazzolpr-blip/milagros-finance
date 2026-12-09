import React, { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Plus, Download, Upload, FileSpreadsheet, AlertTriangle, CheckCircle2, Search, ChevronRight, Pencil, Trash2, Pause, Play, Repeat, Target, Tags } from "lucide-react";
import { C, euroPlain, todayLocal } from "../theme";
import { Sheet } from "../components/ui";
import { PageTitle, Segmented, TextInput, Field, Button, Hint, Notice, ListGroup, ListRow, Progress, AmountInput, Chips, EmptyState, Stat, SkeletonList } from "../components/ds";
import CategoriaPicker from "../components/CategoriaPicker";
import ImportaFileSheet from "../components/ImportaFileSheet";
import { supabase } from "../lib/supabase";
import { exportTransactionsCsv } from "../lib/exportCsv";
import { fetchAllTransactions, invalidateTransactions } from "../lib/fetchAllTransactions";
import { mesiCompleti } from "../lib/metriche";
import { useToast } from "../contexts/ToastContext";
// La libreria Excel è pesante (~400 kB): si carica solo quando si importa o esporta.
const caricaExcel = () => import("../lib/excelFinanza");

const GIORNI_LUNGHI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const MESI_NOMI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const PALETTE = ["#C3A6FF", "#7FA8FF", "#FFC56B", "#5EE6B8", "#F28BE0", "#FF9F5C", "#9DB8FF", "#FF6B86"];

function descriviRicorrenza(r) {
  const d = new Date(r.data_inizio + "T00:00:00");
  if (r.frequenza === "settimanale") return `ogni settimana, di ${GIORNI_LUNGHI[d.getDay()]}`;
  if (r.frequenza === "annuale") return `ogni anno, il ${r.giorno} ${MESI_NOMI[d.getMonth()]}`;
  return `ogni mese, giorno ${r.giorno}`;
}
const arrotonda = (v) => (v >= 100 ? Math.round(v / 10) * 10 : Math.round(v));

/**
 * Categorie, budget, spese ricorrenti e dati (import/export), in quattro schede.
 * Ogni categoria mostra quanto pesa davvero (questo mese e media degli ultimi 3),
 * così budget e pulizia si decidono guardando i numeri.
 */
export default function FinanzaCategorieTab() {
  const { workspace, member, isReader } = useOutletContext();
  const showToast = useToast();
  const isAdmin = member?.role === "admin";
  const chiaveTab = `fam-categorie-tab-${workspace?.id}`;
  const [tab, setTabState] = useState(() => { try { return localStorage.getItem(chiaveTab) || "categorie"; } catch { return "categorie"; } });
  const setTab = (t) => { setTabState(t); try { localStorage.setItem(chiaveTab, t); } catch { /* pazienza */ } };

  const [categorie, setCategorie] = useState([]);
  const [ricorrenti, setRicorrenti] = useState([]);
  const [members, setMembers] = useState([]);
  const [tx, setTx] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = React.useCallback(() => {
    if (!workspace) return; // la casa non è ancora caricata (es. pagina aperta direttamente)
    Promise.all([
      supabase.from("category_mappings").select("*").eq("workspace_id", workspace.id).order("macro_categoria"),
      supabase.from("recurring_categories").select("*").eq("workspace_id", workspace.id).order("giorno"),
      supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
      fetchAllTransactions(workspace.id),
    ]).then(([catRes, ricRes, memRes, t]) => {
      setCategorie(catRes.data || []);
      setRicorrenti(ricRes.data || []);
      setMembers(memRes.data || []);
      setTx(t || []);
      setLoading(false);
    });
  }, [workspace]);

  useEffect(() => { load(); }, [load]);

  // Spesa per categoria: questo mese e media degli ultimi 3 mesi completi; conteggio per sottocategoria.
  const stat = useMemo(() => {
    const oggi = todayLocal();
    const mese = oggi.slice(0, 7);
    const mesi3 = new Set(mesiCompleti(oggi, 3));
    const macro = {};
    const micro = {};
    tx.forEach((t) => {
      if (t.tipo !== "uscita") return;
      const k = t.macro_categoria || "Senza categoria";
      const m = (macro[k] = macro[k] || { mese: 0, tre: 0, totale: 0 });
      m.totale += Number(t.importo);
      if (t.mese === mese) m.mese += Number(t.importo);
      if (mesi3.has(t.mese)) m.tre += Number(t.importo);
      if (t.micro_categoria) {
        const mi = (micro[`${k}|${t.micro_categoria}`] = micro[`${k}|${t.micro_categoria}`] || { volte: 0, tre: 0 });
        mi.volte++;
        if (mesi3.has(t.mese)) mi.tre += Number(t.importo);
      }
    });
    Object.values(macro).forEach((m) => { m.media = m.tre / 3; });
    return { macro, micro };
  }, [tx]);

  // Gruppi: macro → sottocategorie (dalle mappature) + limite di budget + numeri.
  const gruppi = useMemo(() => {
    const g = {};
    categorie.forEach((c) => {
      const x = (g[c.macro_categoria] = g[c.macro_categoria] || { macro: c.macro_categoria, color: c.color || PALETTE[Object.keys(g).length % PALETTE.length], micro: [], fisse: [], limite: null });
      if (c.micro_categoria && !x.micro.includes(c.micro_categoria)) x.micro.push(c.micro_categoria);
      if (c.micro_categoria && c.is_standard) x.fisse.push(c.micro_categoria);
      if (c.monthly_limit != null) x.limite = Math.max(x.limite || 0, Number(c.monthly_limit));
    });
    return Object.values(g).map((x) => ({ ...x, ...(stat.macro[x.macro] || { mese: 0, media: 0, totale: 0 }) }))
      .sort((a, b) => b.media - a.media || a.macro.localeCompare(b.macro));
  }, [categorie, stat]);

  if (loading) return <SkeletonList righe={6} />;

  return (
    <div>
      <PageTitle title="Categorie" subtitle={`${gruppi.length} gruppi · ${categorie.filter((c) => c.micro_categoria).length} voci`} />
      <Segmented value={tab} onChange={setTab} options={[
        { key: "categorie", label: "Categorie" }, { key: "budget", label: "Budget" }, { key: "ricorrenti", label: "Ricorrenti" }, { key: "dati", label: "Dati" },
      ]} />

      {tab === "categorie" && <SchedaCategorie gruppi={gruppi} stat={stat} isAdmin={isAdmin} workspace={workspace} reload={load} showToast={showToast} />}
      {tab === "budget" && <SchedaBudget gruppi={gruppi} isAdmin={isAdmin} workspace={workspace} reload={load} showToast={showToast} tx={tx} />}
      {tab === "ricorrenti" && <SchedaRicorrenti ricorrenti={ricorrenti} gruppi={gruppi} members={members} member={member} isAdmin={isAdmin} workspace={workspace} reload={load} showToast={showToast} />}
      {tab === "dati" && <SchedaDati categorie={categorie} members={members} member={member} isAdmin={isAdmin} isReader={isReader} workspace={workspace} />}
    </div>
  );
}

/* ============================== CATEGORIE ============================== */
function SchedaCategorie({ gruppi, stat, isAdmin, workspace, reload, showToast }) {
  const [q, setQ] = useState("");
  const [aperto, setAperto] = useState(null);
  const [nuova, setNuova] = useState(false);
  const filtrati = gruppi.filter((g) => !q || g.macro.toLowerCase().includes(q.toLowerCase()) || g.micro.some((m) => m.toLowerCase().includes(q.toLowerCase())));
  const totaleMedia = gruppi.reduce((s, g) => s + g.media, 0) || 1;

  return (
    <>
      <div className="flex" style={{ gap: 8, marginBottom: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}><TextInput icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca una categoria" aria-label="Cerca una categoria" /></div>
        {isAdmin && <Button variant="primary" icon={Plus} onClick={() => setNuova(true)} aria-label="Nuova categoria" style={{ flexShrink: 0, padding: "0 16px" }} />}
      </div>
      <Hint style={{ marginBottom: 10 }}>Ordinate per spesa media al mese (ultimi 3 mesi). Tocca un gruppo per vedere le sue voci.</Hint>
      {filtrati.length === 0 && <EmptyState icon={Tags} title="Nessuna categoria" text={q ? "Prova con un altro nome." : "Aggiungi la prima con il +."} />}
      {filtrati.length > 0 && (
        <ListGroup>
          {filtrati.map((g) => (
            <button key={g.macro} onClick={() => setAperto(g)} className="w-full text-left" style={{ display: "block", padding: "10px 12px", borderRadius: 16, background: "none", border: "none", color: C.text }}>
              <div className="flex items-center" style={{ gap: 10 }}>
                <span style={{ width: 12, height: 12, borderRadius: 9999, backgroundColor: g.color, flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="block truncate" style={{ fontSize: 15, fontWeight: 700 }}>{g.macro}</span>
                  <span className="block" style={{ fontSize: 13, color: C.muted }}>{g.micro.length} {g.micro.length === 1 ? "voce" : "voci"}{g.limite ? ` · budget ${euroPlain(g.limite)}` : ""}</span>
                </span>
                <span style={{ textAlign: "right", flexShrink: 0 }}>
                  <span className="block" style={{ fontSize: 15, fontWeight: 800 }}>{euroPlain(g.media)}</span>
                  <span className="block" style={{ fontSize: 12, color: C.muted }}>al mese</span>
                </span>
                <ChevronRight size={18} style={{ color: C.muted, flexShrink: 0 }} />
              </div>
              {g.media > 0 && <div style={{ height: 4, borderRadius: 9999, backgroundColor: "var(--ring-track)", marginTop: 8, marginLeft: 22 }}><div style={{ width: `${(g.media / totaleMedia) * 100}%`, height: "100%", borderRadius: 9999, backgroundColor: g.color }} /></div>}
            </button>
          ))}
        </ListGroup>
      )}

      {aperto && <GruppoSheet gruppo={aperto} stat={stat} isAdmin={isAdmin} workspace={workspace} gruppi={gruppi} onClose={() => setAperto(null)} reload={() => { setAperto(null); reload(); }} showToast={showToast} />}
      {nuova && <NuovaCategoriaSheet gruppi={gruppi} workspace={workspace} onClose={() => setNuova(false)} onSaved={() => { setNuova(false); reload(); }} showToast={showToast} />}
    </>
  );
}

function GruppoSheet({ gruppo, stat, isAdmin, workspace, gruppi, onClose, reload, showToast }) {
  const [rinomina, setRinomina] = useState(false);
  const [nome, setNome] = useState(gruppo.macro);
  const [daTogliere, setDaTogliere] = useState(null);
  const [nuovaVoce, setNuovaVoce] = useState("");

  const salvaNome = async () => {
    const nuovo = nome.trim();
    if (!nuovo || nuovo === gruppo.macro) { setRinomina(false); return; }
    if (gruppi.some((g) => g.macro === nuovo)) { showToast(`"${nuovo}" esiste già: scegli un altro nome`, "error"); return; }
    // Il gruppo si rinomina anche nei movimenti già registrati, così statistiche e budget restano coerenti.
    const [r1, r2, r3] = await Promise.all([
      supabase.from("category_mappings").update({ macro_categoria: nuovo }).eq("workspace_id", workspace.id).eq("macro_categoria", gruppo.macro),
      supabase.from("transactions").update({ macro_categoria: nuovo }).eq("workspace_id", workspace.id).eq("macro_categoria", gruppo.macro),
      supabase.from("recurring_categories").update({ macro_categoria: nuovo }).eq("workspace_id", workspace.id).eq("macro_categoria", gruppo.macro),
    ]);
    const err = r1.error || r2.error || r3.error;
    if (err) { showToast("Non riuscito: " + err.message, "error"); return; }
    invalidateTransactions();
    showToast(`Rinominato in "${nuovo}" anche nei movimenti`);
    reload();
  };

  const aggiungiVoce = async () => {
    const v = nuovaVoce.trim();
    if (!v) return;
    const { error } = await supabase.from("category_mappings").insert({ workspace_id: workspace.id, macro_categoria: gruppo.macro, micro_categoria: v, color: gruppo.color });
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    showToast(`Voce "${v}" aggiunta`);
    setNuovaVoce("");
    reload();
  };

  const togliVoce = async (m) => {
    if (daTogliere !== m) { setDaTogliere(m); return; }
    const { error } = await supabase.from("category_mappings").delete().eq("workspace_id", workspace.id).eq("macro_categoria", gruppo.macro).eq("micro_categoria", m);
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    showToast(`"${m}" tolta dall'elenco (i movimenti passati restano)`);
    reload();
  };

  const voci = gruppo.micro.map((m) => ({ nome: m, ...(stat.micro[`${gruppo.macro}|${m}`] || { volte: 0, tre: 0 }) })).sort((a, b) => b.tre - a.tre || b.volte - a.volte);
  // Gruppi di entrate: ogni voce si può segnare come "fissa" (conta per la capacità di spesa).
  const diEntrate = /entrat|reddit|stipend/i.test(gruppo.macro) || gruppo.fisse.length > 0;
  const [fisse, setFisse] = useState(gruppo.fisse);
  const cambiaFissa = async (m) => {
    const nuova = !fisse.includes(m);
    const { error } = await supabase.from("category_mappings").update({ is_standard: nuova }).eq("workspace_id", workspace.id).eq("macro_categoria", gruppo.macro).eq("micro_categoria", m);
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    setFisse((f) => (nuova ? [...f, m] : f.filter((x) => x !== m)));
    showToast(nuova ? `"${m}" conta come entrata fissa` : `"${m}" non è più un'entrata fissa`);
  };

  return (
    <Sheet title={gruppo.macro} onClose={onClose}>
      <div className="flex" style={{ gap: 8, marginBottom: 14 }}>
        <Stat label="Questo mese" value={euroPlain(gruppo.mese)} />
        <Stat label="Media al mese" value={euroPlain(gruppo.media)} sub="ultimi 3 mesi" />
      </div>
      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>Voci</div>
      {diEntrate && isAdmin && <Hint style={{ marginBottom: 8 }}>Tocca una voce per segnarla come entrata fissa (stipendio, pensione, assegno): solo queste contano per calcolare quanto potete spendere al giorno.</Hint>}
      <ListGroup style={{ marginBottom: 12 }}>
        {voci.length === 0 && <Hint style={{ padding: 10 }}>Nessuna voce: il gruppo si usa da solo.</Hint>}
        {voci.map((v) => (
          <ListRow key={v.nome} title={v.nome}
            subtitle={`${diEntrate && fisse.includes(v.nome) ? "Entrata fissa · " : ""}${v.volte ? `${v.volte} movimenti · ${euroPlain(v.tre / 3)} al mese` : "Mai usata"}`}
            onClick={isAdmin && diEntrate ? () => cambiaFissa(v.nome) : undefined} chevron={false}
            right={isAdmin ? (daTogliere === v.nome
              ? <Button size="sm" variant="danger-solid" onClick={() => togliVoce(v.nome)}>Togli</Button>
              : <button onClick={() => togliVoce(v.nome)} aria-label={`Togli ${v.nome}`} style={{ width: 40, height: 40, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center" }}><Trash2 size={17} style={{ color: C.muted }} /></button>) : null} />
        ))}
      </ListGroup>
      {isAdmin && (
        <>
          <div className="flex" style={{ gap: 8, marginBottom: 16 }}>
            <TextInput value={nuovaVoce} onChange={(e) => setNuovaVoce(e.target.value)} placeholder="Nuova voce in questo gruppo" onKeyDown={(e) => e.key === "Enter" && aggiungiVoce()} aria-label="Nuova voce" />
            <Button icon={Plus} onClick={aggiungiVoce} disabled={!nuovaVoce.trim()} aria-label="Aggiungi voce" style={{ flexShrink: 0, padding: "0 16px" }} />
          </div>
          {rinomina ? (
            <div className="flex" style={{ gap: 8 }}>
              <TextInput value={nome} onChange={(e) => setNome(e.target.value)} autoFocus aria-label="Nuovo nome del gruppo" onKeyDown={(e) => e.key === "Enter" && salvaNome()} />
              <Button variant="primary" onClick={salvaNome} style={{ flexShrink: 0 }}>Salva</Button>
            </div>
          ) : (
            <Button full icon={Pencil} onClick={() => setRinomina(true)}>Rinomina il gruppo</Button>
          )}
          <Hint style={{ marginTop: 8 }}>Rinominando, il nuovo nome vale anche per tutti i movimenti già registrati.</Hint>
        </>
      )}
    </Sheet>
  );
}

function NuovaCategoriaSheet({ gruppi, workspace, onClose, onSaved, showToast }) {
  const [gruppo, setGruppo] = useState(gruppi[0]?.macro || "");
  const [nuovoGruppo, setNuovoGruppo] = useState("");
  const [voce, setVoce] = useState("");
  const [creaGruppo, setCreaGruppo] = useState(gruppi.length === 0);
  const macro = creaGruppo ? nuovoGruppo.trim() : gruppo;
  const valido = !!macro && !!voce.trim();

  const salva = async () => {
    if (!valido) return;
    const colore = gruppi.find((g) => g.macro === macro)?.color || PALETTE[gruppi.length % PALETTE.length];
    const { error } = await supabase.from("category_mappings").insert({ workspace_id: workspace.id, macro_categoria: macro, micro_categoria: voce.trim(), color: colore });
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    showToast(`Aggiunta "${voce.trim()}" in ${macro}`);
    onSaved();
  };

  return (
    <Sheet title="Nuova categoria" onClose={onClose}>
      <Field label="Gruppo">
        {!creaGruppo && <Chips value={gruppo} onChange={(k) => k && setGruppo(k)} options={gruppi.map((g) => ({ key: g.macro, label: g.macro, color: g.color, dot: true }))} />}
        {creaGruppo && <TextInput value={nuovoGruppo} onChange={(e) => setNuovoGruppo(e.target.value)} placeholder="Casa, Svago, Salute…" autoFocus />}
        {gruppi.length > 0 && <Button size="sm" variant="ghost" onClick={() => setCreaGruppo((v) => !v)} style={{ marginTop: 6, padding: 0 }}>{creaGruppo ? "Scegli un gruppo esistente" : "Oppure crea un nuovo gruppo"}</Button>}
      </Field>
      <Field label="Voce" hint="la sottocategoria">
        <TextInput value={voce} onChange={(e) => setVoce(e.target.value)} placeholder="Bollette, Ristorante, Farmacia…" onKeyDown={(e) => e.key === "Enter" && salva()} />
      </Field>
      <Button variant="primary" full onClick={salva} disabled={!valido}>Aggiungi</Button>
    </Sheet>
  );
}

/* ============================== BUDGET ============================== */
function SchedaBudget({ gruppi, isAdmin, workspace, reload, showToast, tx }) {
  const [aperto, setAperto] = useState(null);
  const conBudget = gruppi.filter((g) => g.limite);
  const senza = gruppi.filter((g) => !g.limite && g.media > 0);
  const totLimiti = conBudget.reduce((s, g) => s + g.limite, 0);
  const totSpeso = conBudget.reduce((s, g) => s + g.mese, 0);
  const mesi3 = new Set(mesiCompleti(todayLocal(), 3));
  const entrateMedie = tx.filter((t) => t.tipo === "entrata" && mesi3.has(t.mese)).reduce((s, t) => s + Number(t.importo), 0) / 3;

  return (
    <>
      <Hint style={{ marginBottom: 12 }}>Un limite al mese per gruppo. Quando la spesa supera il 70% o il 100% ricevete un avviso. Il valore suggerito parte dalla vostra media degli ultimi 3 mesi.</Hint>
      {conBudget.length > 0 && (
        <div className="flex" style={{ gap: 8, marginBottom: 12 }}>
          <Stat label="Budget totale" value={euroPlain(totLimiti)} sub={entrateMedie > 0 ? `${Math.round((totLimiti / entrateMedie) * 100)}% delle entrate medie` : null} />
          <Stat label="Speso questo mese" value={euroPlain(totSpeso)} color={totSpeso > totLimiti ? C.red : C.text} sub={`${Math.round((totSpeso / (totLimiti || 1)) * 100)}% del budget`} />
        </div>
      )}
      {conBudget.length > 0 && (
        <ListGroup style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 14, marginBottom: 14 }}>
          {conBudget.map((g) => (
            <button key={g.macro} onClick={() => isAdmin && setAperto(g)} className="text-left" style={{ background: "none", border: "none", padding: 0, color: C.text }}>
              <Progress auto value={g.mese} max={g.limite} label={g.macro} right={`${euroPlain(g.mese)} / ${euroPlain(g.limite)}`} />
            </button>
          ))}
        </ListGroup>
      )}
      {senza.length > 0 && (
        <>
          <div style={{ fontSize: 15, fontWeight: 700, margin: "4px 4px 8px" }}>Senza budget</div>
          <ListGroup>
            {senza.map((g) => (
              <ListRow key={g.macro} leading={<span style={{ width: 12, height: 12, borderRadius: 9999, backgroundColor: g.color, flexShrink: 0, marginLeft: 4 }} />}
                title={g.macro} subtitle={`media ${euroPlain(g.media)} al mese`}
                right={isAdmin ? <span style={{ color: C.purple, fontSize: 14, fontWeight: 700 }}>Imposta</span> : null}
                onClick={isAdmin ? () => setAperto(g) : undefined} chevron={false} />
            ))}
          </ListGroup>
        </>
      )}
      {!conBudget.length && !senza.length && <EmptyState icon={Target} title="Ancora niente da limitare" text="I budget si basano sulle spese registrate: tornate qui dopo qualche settimana." />}
      {aperto && <BudgetSheet gruppo={aperto} workspace={workspace} onClose={() => setAperto(null)} onSaved={() => { setAperto(null); reload(); }} showToast={showToast} />}
    </>
  );
}

function BudgetSheet({ gruppo, workspace, onClose, onSaved, showToast }) {
  const suggerito = arrotonda(gruppo.media);
  const [valore, setValore] = useState(gruppo.limite ? String(gruppo.limite).replace(".", ",") : suggerito ? String(suggerito) : "");
  const num = parseFloat(String(valore).replace(",", "."));

  const salva = async (limite) => {
    const { error } = await supabase.from("category_mappings").update({ monthly_limit: limite, alert_thresholds_monthly: limite ? [70, 100] : [] }).eq("workspace_id", workspace.id).eq("macro_categoria", gruppo.macro);
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    showToast(limite ? `Budget ${gruppo.macro}: ${euroPlain(limite)} al mese` : `Budget ${gruppo.macro} tolto`);
    onSaved();
  };

  return (
    <Sheet title={`Budget ${gruppo.macro}`} onClose={onClose}>
      <div className="flex" style={{ gap: 8, marginBottom: 14 }}>
        <Stat label="Questo mese" value={euroPlain(gruppo.mese)} />
        <Stat label="Media 3 mesi" value={euroPlain(gruppo.media)} />
      </div>
      <AmountInput value={valore} onChange={setValore} label="Limite al mese" autoFocus />
      {suggerito > 0 && (
        <Field label="Scelte rapide">
          <Chips value={null} onChange={(k) => k && setValore(String(k))} options={[
            { key: suggerito, label: `Come la media · ${euroPlain(suggerito)}` },
            { key: arrotonda(gruppo.media * 0.9), label: `−10% · ${euroPlain(arrotonda(gruppo.media * 0.9))}` },
            { key: arrotonda(gruppo.media * 0.8), label: `−20% · ${euroPlain(arrotonda(gruppo.media * 0.8))}` },
          ]} />
        </Field>
      )}
      <Button variant="primary" full onClick={() => salva(num)} disabled={!(num > 0)}>Salva budget</Button>
      {gruppo.limite && <Button full variant="danger" onClick={() => salva(null)} style={{ marginTop: 10 }}>Togli il budget</Button>}
    </Sheet>
  );
}

/* ============================== RICORRENTI ============================== */
function SchedaRicorrenti({ ricorrenti, gruppi, members, member, isAdmin, workspace, reload, showToast }) {
  const [nuova, setNuova] = useState(false);
  const attive = ricorrenti.filter((r) => r.status === "active");
  const alMese = attive.reduce((s, r) => s + (r.frequenza === "annuale" ? Number(r.importo) / 12 : r.frequenza === "settimanale" ? (Number(r.importo) * 52) / 12 : Number(r.importo)), 0);

  const cambiaStato = async (r, status) => {
    const { error } = await supabase.from("recurring_categories").update({ status }).eq("id", r.id);
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    showToast(status === "active" ? `${r.nome} riattivata` : `${r.nome} in pausa`);
    reload();
  };
  const elimina = async (r) => {
    const { data: righe, error } = await supabase.from("recurring_categories").delete().eq("id", r.id).select();
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    reload();
    showToast(`${r.nome} eliminata`, "success", { actionLabel: "Annulla", onAction: async () => { await supabase.from("recurring_categories").insert(righe); reload(); } });
  };

  return (
    <>
      <Hint style={{ marginBottom: 12 }}>Affitto, bollette, abbonamenti, rate: si registrano da soli alla data prevista (anche gli arretrati, se l'app non è stata aperta per un po').</Hint>
      {attive.length > 0 && (
        <div className="flex" style={{ gap: 8, marginBottom: 12 }}>
          <Stat label="Al mese" value={euroPlain(alMese)} sub={`${attive.length} attive`} />
          <Stat label="All'anno" value={euroPlain(alMese * 12)} />
        </div>
      )}
      {ricorrenti.length === 0 && <EmptyState icon={Repeat} color={C.sky} title="Nessuna spesa ricorrente" text="Inseritele una volta: ogni mese compaiono da sole in Finanza, e vedete quanto pesano le spese fisse." />}
      {ricorrenti.length > 0 && (
        <ListGroup style={{ marginBottom: 12 }}>
          {ricorrenti.map((r) => (
            <ListRow key={r.id} icon={r.status === "active" ? Repeat : Pause} color={r.status === "active" ? C.sky : C.muted}
              title={r.nome} subtitle={`${descriviRicorrenza(r)} · ${r.macro_categoria}${r.status !== "active" ? " · in pausa" : ""}`}
              right={<span className="flex items-center" style={{ gap: 2 }}>
                <span style={{ fontWeight: 800, marginRight: 4 }}>{euroPlain(r.importo)}</span>
                {isAdmin && <button onClick={() => cambiaStato(r, r.status === "active" ? "paused" : "active")} aria-label={r.status === "active" ? `Metti in pausa ${r.nome}` : `Riattiva ${r.nome}`} style={{ width: 36, height: 40, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>{r.status === "active" ? <Pause size={16} style={{ color: C.muted }} /> : <Play size={16} style={{ color: C.green }} />}</button>}
                {isAdmin && <button onClick={() => elimina(r)} aria-label={`Elimina ${r.nome}`} style={{ width: 36, height: 40, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center" }}><Trash2 size={16} style={{ color: C.muted }} /></button>}
              </span>} />
          ))}
        </ListGroup>
      )}
      {isAdmin && <Button full variant={ricorrenti.length ? "secondary" : "primary"} icon={Plus} onClick={() => setNuova(true)}>Nuova spesa ricorrente</Button>}
      {nuova && <RicorrenteSheet gruppi={gruppi} members={members} member={member} workspace={workspace} onClose={() => setNuova(false)} onSaved={() => { setNuova(false); reload(); }} showToast={showToast} />}
    </>
  );
}

function RicorrenteSheet({ gruppi, members, member, workspace, onClose, onSaved, showToast }) {
  const [nome, setNome] = useState("");
  const [importo, setImporto] = useState("");
  const [frequenza, setFrequenza] = useState("mensile");
  const [data, setData] = useState(todayLocal());
  const [chi, setChi] = useState(member?.id || members[0]?.id || null);
  const [cat, setCat] = useState(null);
  const num = parseFloat(String(importo).replace(",", "."));
  const valido = nome.trim() && num > 0 && chi && data && cat;

  const salva = async () => {
    if (!valido) return;
    const { error } = await supabase.from("recurring_categories").insert({
      workspace_id: workspace.id, nome: nome.trim(), macro_categoria: cat.macro, micro_categoria: cat.micro || null,
      importo: Math.abs(num), member_id: chi, frequenza, giorno: Number(data.slice(8, 10)), data_inizio: data, status: "active",
    });
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    showToast(`${nome.trim()} aggiunta: ${descriviRicorrenza({ frequenza, giorno: Number(data.slice(8, 10)), data_inizio: data })}`);
    onSaved();
  };

  return (
    <Sheet title="Nuova spesa ricorrente" onClose={onClose}>
      <Field label="Cosa"><TextInput value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Affitto, Netflix, rata auto" autoFocus /></Field>
      <AmountInput value={importo} onChange={setImporto} tono="uscita" />
      <Field label="Ogni quanto">
        <Segmented value={frequenza} onChange={setFrequenza} style={{ marginBottom: 0 }} options={[{ key: "mensile", label: "Mese" }, { key: "annuale", label: "Anno" }, { key: "settimanale", label: "Settimana" }]} />
      </Field>
      <Field label="Primo addebito" hint={descriviRicorrenza({ frequenza, giorno: Number(data.slice(8, 10)), data_inizio: data })}>
        <TextInput type="date" value={data} min={todayLocal()} onChange={(e) => e.target.value && setData(e.target.value)} aria-label="Primo addebito" />
      </Field>
      <Field label="Categoria">
        <CategoriaPicker categorie={gruppi.map((g) => ({ macro: g.macro, color: g.color, micro: g.micro }))} value={cat} onChange={setCat} />
      </Field>
      <Field label="Chi paga">
        <Chips value={chi} onChange={(k) => k && setChi(k)} options={members.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || C.purple, dot: true }))} />
      </Field>
      <Button variant="primary" full onClick={salva} disabled={!valido}>Aggiungi</Button>
      {!valido && <Hint style={{ textAlign: "center", marginTop: 8 }}>Servono nome, importo e categoria.</Hint>}
    </Sheet>
  );
}

/* ============================== DATI (import / export) ============================== */
function SchedaDati({ categorie, members, member, isAdmin, isReader, workspace }) {
  const [importaFile, setImportaFile] = useState(false);
  const [excelPreview, setExcelPreview] = useState(null);
  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(null);
  const fileInputRef = useRef(null);
  const categoryMicroToMacro = Object.fromEntries(categorie.filter((c) => c.micro_categoria).map((c) => [c.micro_categoria, c.macro_categoria]));
  const memberNameToId = Object.fromEntries(members.map((m) => [m.display_name.trim().toLowerCase(), m.id]));
  const membersById = Object.fromEntries(members.map((m) => [m.id, m]));
  const errore = msg && /fallit|interrott/.test(msg);

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg(""); setExcelPreview(null);
    try {
      const { parseFinanzaExcel } = await caricaExcel();
      setExcelPreview(parseFinanzaExcel(await file.arrayBuffer(), { categoryMicroToMacro, memberNameToId }));
    } catch (err) { setMsg("Lettura del file fallita: " + err.message); }
    e.target.value = "";
  };

  const handleConfirmImport = async () => {
    if (!excelPreview) return;
    setImporting(true); setMsg("");
    const rows = excelPreview.transazioni.filter((t) => t.member_id).map((t) => ({
      workspace_id: workspace.id, member_id: t.member_id, date: t.date, mese: t.date.slice(0, 7), tipo: t.tipo, importo: t.importo,
      voce: t.voce, micro_categoria: t.micro_categoria, macro_categoria: t.macro_categoria, modalita: t.modalita, note: "Importato da Excel",
    }));
    let inserite = 0;
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabase.from("transactions").insert(rows.slice(i, i + 500));
      invalidateTransactions();
      if (error) { setImporting(false); setMsg(`Import interrotto: ${error.message} (inserite ${inserite} su ${rows.length})`); return; }
      inserite += Math.min(500, rows.length - i);
    }
    setImporting(false); setExcelPreview(null);
    setMsg(`Import completato: ${inserite} movimenti inseriti.`);
  };

  const esporta = async (tipo) => {
    setBusy(tipo); setMsg("");
    try {
      if (tipo === "csv") {
        const n = await exportTransactionsCsv(workspace.id, membersById);
        setMsg(`${n} movimenti esportati in CSV.`);
      } else {
        const tx = await fetchAllTransactions(workspace.id);
        const { exportFinanzaToExcel, downloadWorkbook } = await caricaExcel();
        downloadWorkbook(exportFinanzaToExcel(tx, membersById), `fam_finanza_export_${todayLocal()}.xlsx`);
        setMsg(`${tx.length} movimenti esportati in Excel.`);
      }
    } catch (err) { setMsg("Export fallito: " + err.message); }
    setBusy(null);
  };

  return (
    <>
      {msg && <Notice tone={errore ? "danger" : "ok"} icon={errore ? AlertTriangle : CheckCircle2}>{msg}</Notice>}
      {!isReader && (
        <ListGroup style={{ marginBottom: 14 }}>
          <ListRow icon={Download} color={C.green} title="Esporta in Excel" subtitle="Un foglio per mese, come il vostro file di backup" onClick={() => esporta("xlsx")} right={busy === "xlsx" ? "…" : null} />
          <ListRow icon={Download} color={C.sky} title="Esporta in CSV" subtitle="Tutti i movimenti in un'unica tabella" onClick={() => esporta("csv")} right={busy === "csv" ? "…" : null} />
        </ListGroup>
      )}
      {!isReader && (
        <>
          <div style={{ fontSize: 15, fontWeight: 700, margin: "4px 4px 6px" }}>Importa</div>
          <ListGroup style={{ marginBottom: 18 }}>
            <ListRow icon={Upload} color={C.purple} title="Da un estratto conto o un'altra app" subtitle="CSV o Excel di qualunque banca: colonne riconosciute da sole, doppioni saltati" onClick={() => setImportaFile(true)} />
          </ListGroup>
          {importaFile && (
            <ImportaFileSheet workspace={workspace} members={members} member={member} categorie={categorie}
              onClose={() => setImportaFile(false)} onDone={(n) => { setImportaFile(false); setMsg(`Import completato: ${n} movimenti inseriti.`); }} />
          )}
        </>
      )}
      {isAdmin && (
        <>
          <div style={{ fontSize: 15, fontWeight: 700, margin: "4px 4px 6px" }}>Ripristina da un Excel di F.A.M.</div>
          <Hint style={{ margin: "0 4px 10px" }}>Il file esportato qui sopra (un foglio per mese con le colonne Data, Chi, Entrata, Uscita, Voce, Micro Categoria, Modalità). Prima vedete un'anteprima: nulla viene salvato finché non confermate.</Hint>
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls" style={{ display: "none" }} onChange={handleFileSelect} />
          {!excelPreview && <Button full icon={FileSpreadsheet} onClick={() => fileInputRef.current?.click()}>Scegli il file Excel</Button>}
          {excelPreview && (
            <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: 16 }}>
              <div style={{ fontSize: 17, fontWeight: 800 }}>{excelPreview.transazioni.length} movimenti trovati</div>
              {excelPreview.fogliElaborati.length > 0 && <Hint style={{ marginTop: 4 }}>Fogli: {excelPreview.fogliElaborati.map((f) => `${f.nome} (${f.transazioni})`).join(", ")}</Hint>}
              {excelPreview.fogliSaltati.length > 0 && <Hint style={{ marginTop: 4 }}>Saltati (non sembrano mesi): {excelPreview.fogliSaltati.join(", ")}</Hint>}
              {excelPreview.microNonMappate.length > 0 && (
                <Notice tone="warning" icon={AlertTriangle}>{excelPreview.microNonMappate.length} voci senza gruppo ({excelPreview.microNonMappate.slice(0, 5).join(", ")}{excelPreview.microNonMappate.length > 5 ? "…" : ""}): verranno importate senza gruppo, potrete sistemarle dopo.</Notice>
              )}
              {excelPreview.personeNonRiconosciute.length > 0 && (
                <Notice tone="danger" icon={AlertTriangle}>Persone non riconosciute: {excelPreview.personeNonRiconosciute.join(", ")}. Il nome in "Chi" deve essere uguale a un membro della casa: i loro movimenti verranno saltati.</Notice>
              )}
              <div className="flex" style={{ gap: 8, marginTop: 8 }}>
                <Button full onClick={() => setExcelPreview(null)}>Annulla</Button>
                <Button full variant="primary" icon={Upload} onClick={handleConfirmImport} loading={importing}>Importa</Button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
