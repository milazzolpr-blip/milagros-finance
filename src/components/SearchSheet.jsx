import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search as SearchIcon, Receipt, CalendarDays, Baby, ListChecks, PiggyBank, History, X } from "lucide-react";
import { C, euroPlain } from "../theme";
import { Sheet } from "./ui";
import { TextInput, Hint, EmptyState, Stat, ListGroup, ListRow, Chips, SectionHeader, SkeletonList } from "./ds";
import { dataBreve, addDaysISO } from "../lib/date";
import { todayLocal } from "../theme";
import { supabase } from "../lib/supabase";
import TransactionModal from "./TransactionModal";
import RigaTransazione from "./RigaTransazione";
import { EVENTO_DATI_CAMBIATI } from "../lib/deleteWithUndo";

const GRUPPI = [
  { key: "movimenti", label: "Movimenti", color: C.red },
  { key: "scadenze", label: "Scadenze", icon: Receipt, color: C.amber },
  { key: "calendario", label: "Calendario", icon: CalendarDays, color: C.sky },
  { key: "liste", label: "Liste", icon: ListChecks, color: C.fuchsia },
  { key: "risparmi", label: "Risparmi", icon: PiggyBank, color: C.green },
];

/** Cerca in tutta la casa: movimenti, scadenze, appuntamenti, attività dei figli, liste, obiettivi. */
const PERIODI = [
  { key: "sempre", label: "Sempre" },
  { key: "30", label: "Ultimi 30 giorni" },
  { key: "anno", label: "Quest'anno" },
];
const chiaveRecenti = (ws) => `fam-ricerche-${ws}`;
const leggiRecenti = (ws) => { try { return JSON.parse(localStorage.getItem(chiaveRecenti(ws)) || "[]"); } catch { return []; } };

export default function SearchSheet({ workspace, member, onClose, bumpRefresh, readOnly }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [res, setRes] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [aggiorna, setAggiorna] = useState(0);
  const [filtro, setFiltro] = useState("tutto");
  const [periodo, setPeriodo] = useState("sempre");
  const [soloMie, setSoloMie] = useState(false);
  const [minimo, setMinimo] = useState(null); // importo minimo dei movimenti
  const [recenti, setRecenti] = useState(() => leggiRecenti(workspace.id));
  const ricorda = (q) => {
    const nuove = [q, ...recenti.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 6);
    setRecenti(nuove);
    try { localStorage.setItem(chiaveRecenti(workspace.id), JSON.stringify(nuove)); } catch { /* pazienza */ }
  };
  const dimentica = () => { setRecenti([]); try { localStorage.removeItem(chiaveRecenti(workspace.id)); } catch { /* pazienza */ } };

  useEffect(() => {
    const ricarica = () => setAggiorna((n) => n + 1);
    window.addEventListener(EVENTO_DATI_CAMBIATI, ricarica);
    return () => window.removeEventListener(EVENTO_DATI_CAMBIATI, ricarica);
  }, []);

  useEffect(() => {
    if (!query || query.trim().length < 2) { setRes(null); return; }
    let cancelled = false;
    setLoading(true);
    // Virgole e parentesi rompono il filtro "or" di Supabase: le togliamo dal testo cercato.
    const q = query.trim().replace(/[,()%*]/g, " ").trim();
    const like = `%${q}%`;
    const ws = workspace.id;
    const oggi = todayLocal();
    const da = periodo === "30" ? addDaysISO(oggi, -30) : periodo === "anno" ? `${oggi.slice(0, 4)}-01-01` : null;
    const dal = (query, col) => (da ? query.gte(col, da) : query);
    let qTx = supabase.from("transactions").select("*").eq("workspace_id", ws)
      .or(`voce.ilike.${like},micro_categoria.ilike.${like},macro_categoria.ilike.${like},note.ilike.${like}`);
    qTx = dal(qTx, "date");
    if (soloMie && member?.id) qTx = qTx.eq("member_id", member.id);
    if (minimo) qTx = qTx.gte("importo", minimo);
    const handle = setTimeout(async () => {
      const [tx, sc, ev, at, li, co] = await Promise.all([
        qTx.order("date", { ascending: false }).limit(200),
        dal(supabase.from("scadenze").select("id, titolo, importo, data_scadenza, stato").eq("workspace_id", ws).or(`titolo.ilike.${like},descrizione.ilike.${like}`), "data_scadenza").order("data_scadenza", { ascending: false }).limit(20),
        dal(supabase.from("eventi_generici").select("id, titolo, data, ora_inizio, luogo").eq("workspace_id", ws).or(`titolo.ilike.${like},luogo.ilike.${like},note.ilike.${like}`), "data").order("data", { ascending: false }).limit(20),
        dal(supabase.from("entita_attivita").select("id, titolo, data, ora, luogo").eq("workspace_id", ws).or(`titolo.ilike.${like},luogo.ilike.${like},note.ilike.${like}`), "data").order("data", { ascending: false }).limit(20),
        supabase.from("liste_articoli").select("id, testo, completato, liste!inner(nome, workspace_id)").eq("liste.workspace_id", ws).or(`testo.ilike.${like},luogo.ilike.${like}`).limit(20),
        supabase.from("conti_deposito").select("id, nome, descrizione, target_amount").eq("workspace_id", ws).or(`nome.ilike.${like},descrizione.ilike.${like}`).limit(10),
      ]);
      if (cancelled) return;
      setRes({
        movimenti: tx.data || [],
        scadenze: sc.data || [],
        calendario: [
          ...(ev.data || []).map((e) => ({ ...e, tipo: "evento" })),
          ...(at.data || []).map((a) => ({ ...a, tipo: "attivita", ora_inizio: a.ora })),
        ].sort((a, b) => b.data.localeCompare(a.data)),
        liste: li.data || [],
        risparmi: co.data || [],
      });
      setLoading(false);
    }, 300);
    return () => { cancelled = true; clearTimeout(handle); };
  }, [query, workspace.id, aggiorna, periodo, soloMie, minimo, member?.id]);

  // Una ricerca che trova qualcosa finisce tra le recenti (dopo una breve pausa, non a ogni lettera).
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || !res) return;
    const n = Object.values(res).reduce((t, v) => t + v.length, 0);
    if (!n) return;
    const t = setTimeout(() => ricorda(q), 1500);
    return () => clearTimeout(t);
  }, [res]); // eslint-disable-line

  const handleEditDone = () => {
    setEditing(null);
    bumpRefresh?.();
    setAggiorna((n) => n + 1);
  };
  const vai = (path) => { onClose(); navigate(path); };

  const movimenti = res?.movimenti || [];
  const uscite = movimenti.filter((t) => t.tipo === "uscita").reduce((x, t) => x + Number(t.importo), 0);
  const entrate = movimenti.filter((t) => t.tipo === "entrata").reduce((x, t) => x + Number(t.importo), 0);
  const conteggi = Object.fromEntries(GRUPPI.map((g) => [g.key, res?.[g.key]?.length || 0]));
  const totale = Object.values(conteggi).reduce((a, b) => a + b, 0);
  const mostra = (k) => (filtro === "tutto" || filtro === k) && conteggi[k] > 0;
  const ora = (t) => (t ? t.slice(0, 5) : null);

  return (
    <Sheet onClose={onClose} title="Cerca">
      <TextInput icon={SearchIcon} autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Benzina, dentista, latte, vacanze…" aria-label="Cerca in tutta la casa" />

      <div style={{ minHeight: 8 }} />
      {query.trim().length > 0 && query.trim().length < 2 && <Hint>Scrivi almeno 2 lettere.</Hint>}
      {!query && recenti.length > 0 && (
        <div style={{ marginTop: 6 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 6 }}>
            <span style={{ fontSize: 13, color: C.muted, fontWeight: 700 }}>Cercate di recente</span>
            <button type="button" onClick={dimentica} style={{ background: "none", border: "none", color: C.muted, fontSize: 13, padding: 6 }}>Cancella</button>
          </div>
          <div className="flex flex-wrap" style={{ gap: 8 }}>
            {recenti.map((r) => (
              <button key={r} type="button" onClick={() => setQuery(r)} className="flex items-center gap-1.5"
                style={{ minHeight: 40, padding: "0 14px", borderRadius: 9999, backgroundColor: C.panel2, border: `1px solid ${C.border}`, color: C.text, fontSize: 14 }}>
                <History size={14} style={{ color: C.muted }} />{r}
              </button>
            ))}
          </div>
        </div>
      )}
      {!query && <Hint style={{ marginTop: 14 }}>Cerca tra spese ed entrate, scadenze, appuntamenti, attività dei figli, liste e obiettivi di risparmio.</Hint>}
      {query.trim().length >= 2 && (
        <div className="flex" style={{ gap: 6, overflowX: "auto", margin: "2px 0 8px", scrollbarWidth: "none" }}>
          {PERIODI.map((p) => (
            <FiltroPillola key={p.key} attivo={periodo === p.key} onClick={() => setPeriodo(p.key)}>{p.label}</FiltroPillola>
          ))}
          {member?.id && <FiltroPillola attivo={soloMie} onClick={() => setSoloMie((v) => !v)}>Solo mie</FiltroPillola>}
          <FiltroPillola attivo={!!minimo} onClick={() => setMinimo((m) => (m === null ? 50 : m === 50 ? 100 : null))}>
            {minimo ? `Oltre ${minimo} €` : "Qualsiasi importo"}{minimo ? <X size={12} style={{ marginLeft: 4 }} /> : null}
          </FiltroPillola>
        </div>
      )}
      {loading && !res && <SkeletonList righe={4} style={{ marginTop: 6 }} />}
      {!loading && res && totale === 0 && (
        <EmptyState icon={SearchIcon} color={C.muted} title="Nessun risultato" text={`Niente con "${query.trim()}" in tutta la casa.`} />
      )}

      {res && totale > 0 && (
        <div style={{ opacity: loading ? 0.6 : 1, transition: "opacity 0.15s" }}>
          {GRUPPI.filter((g) => conteggi[g.key]).length > 1 && (
            <Chips style={{ margin: "4px 0 6px" }} value={filtro} onChange={(k) => setFiltro(k || "tutto")}
              options={[{ key: "tutto", label: `Tutto · ${totale}` }, ...GRUPPI.filter((g) => conteggi[g.key]).map((g) => ({ key: g.key, label: `${g.label} · ${conteggi[g.key]}`, color: g.color, dot: true }))]} />
          )}

          {mostra("movimenti") && (
            <>
              <SectionHeader title="Movimenti" color={C.red} style={{ margin: "18px 0 10px" }} />
              <div className="flex" style={{ gap: 8, marginBottom: 10 }}>
                <Stat label={`${movimenti.length}${movimenti.length === 200 ? "+" : ""} movimenti · uscite`} value={euroPlain(uscite)} color={C.red} />
                {entrate > 0 && <Stat label="Entrate" value={euroPlain(entrate)} color={C.green} />}
              </div>
              <ListGroup>
                {(filtro === "tutto" ? movimenti.slice(0, 8) : movimenti).map((t) => (
                  <RigaTransazione key={t.id} t={t} onApri={setEditing} readOnly={readOnly} onCambiata={handleEditDone}
                    subtitle={t.micro_categoria || t.macro_categoria || "Senza categoria"} rightSub={dataBreve(t.date)} />
                ))}
                {filtro === "tutto" && movimenti.length > 8 && (
                  <ListRow title={`Vedi tutti i ${movimenti.length} movimenti`} onClick={() => setFiltro("movimenti")} style={{ color: C.purple }} />
                )}
              </ListGroup>
            </>
          )}

          {mostra("scadenze") && (
            <>
              <SectionHeader title="Scadenze" color={C.amber} style={{ margin: "18px 0 10px" }} />
              <ListGroup>
                {res.scadenze.map((s) => (
                  <ListRow key={s.id} icon={Receipt} color={s.stato === "pagato" ? C.green : C.amber} title={s.titolo}
                    subtitle={`${s.stato === "pagato" ? "Pagata" : "Da pagare"} · ${dataBreve(s.data_scadenza)}`}
                    right={s.importo != null ? euroPlain(s.importo) : null} onClick={() => vai("/app/scadenze")} />
                ))}
              </ListGroup>
            </>
          )}

          {mostra("calendario") && (
            <>
              <SectionHeader title="Calendario" color={C.sky} style={{ margin: "18px 0 10px" }} />
              <ListGroup>
                {res.calendario.map((e) => (
                  <ListRow key={e.tipo + e.id} icon={e.tipo === "attivita" ? Baby : CalendarDays} color={e.tipo === "attivita" ? C.violet : C.sky}
                    title={e.titolo} subtitle={[dataBreve(e.data), ora(e.ora_inizio), e.luogo].filter(Boolean).join(" · ")}
                    onClick={() => vai(`/app/calendario?giorno=${e.data}`)} />
                ))}
              </ListGroup>
            </>
          )}

          {mostra("liste") && (
            <>
              <SectionHeader title="Liste" color={C.fuchsia} style={{ margin: "18px 0 10px" }} />
              <ListGroup>
                {res.liste.map((a) => (
                  <ListRow key={a.id} icon={ListChecks} color={C.fuchsia} title={a.testo}
                    subtitle={`${a.liste?.nome || "Lista"} · ${a.completato ? "fatto" : "da fare"}`} onClick={() => vai("/app/attivita")} />
                ))}
              </ListGroup>
            </>
          )}

          {mostra("risparmi") && (
            <>
              <SectionHeader title="Risparmi" color={C.green} style={{ margin: "18px 0 10px" }} />
              <ListGroup>
                {res.risparmi.map((c) => (
                  <ListRow key={c.id} icon={PiggyBank} color={C.green} title={c.nome}
                    subtitle={c.target_amount ? `Obiettivo ${euroPlain(c.target_amount)}` : c.descrizione || "Obiettivo di risparmio"} onClick={() => vai("/app/risparmi")} />
                ))}
              </ListGroup>
            </>
          )}
        </div>
      )}

      {editing && (
        <TransactionModal workspace={workspace} existing={editing} zIndex={55} onClose={() => setEditing(null)} onSaved={handleEditDone} onDeleted={handleEditDone} readOnly={readOnly} />
      )}
    </Sheet>
  );
}

function FiltroPillola({ attivo, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={attivo} className="flex items-center"
      style={{ flexShrink: 0, minHeight: 34, padding: "0 12px", borderRadius: 9999, fontSize: 13, fontWeight: 700, whiteSpace: "nowrap",
        border: `1px solid ${attivo ? C.purple : C.border}`, backgroundColor: attivo ? C.purpleSoft : "transparent", color: attivo ? C.purple : C.muted }}>
      {children}
    </button>
  );
}
