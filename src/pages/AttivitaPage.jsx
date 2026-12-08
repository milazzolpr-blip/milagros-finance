import React, { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Plus, MapPin, CheckSquare, Square, Trash2, ListChecks, ExternalLink, Baby, CalendarPlus, Pencil, Receipt } from "lucide-react";
import { C, todayLocal, tint } from "../theme";
import { PillTabs, Sheet } from "../components/ui";
import { supabase } from "../lib/supabase";
import { useToast } from "../contexts/ToastContext";
import AttivitaFiglioSheet from "../components/AttivitaFiglioSheet";
import TransactionModal from "../components/TransactionModal";
import { segnalaDatiCambiati, deleteWithUndo, EVENTO_DATI_CAMBIATI } from "../lib/deleteWithUndo";
import { PageTitle, ListGroup, ListRow, TextInput, Button, Notice, Hint, EmptyState, Chips, Field, SkeletonList, SwipeRow } from "../components/ds";
import { vibra } from "../lib/vibra";
import { dataBreve } from "../lib/date";
import ScadenzePage from "./ScadenzePage";

const TIPI_ENTITA = [
  { key: "figlio", label: "Figlio", icona: "🧒" },
  { key: "cane", label: "Cane", icona: "🐶" },
  { key: "gatto", label: "Gatto", icona: "🐱" },
  { key: "tartaruga", label: "Tartaruga", icona: "🐢" },
  { key: "personalizzato", label: "Altro", icona: "⭐" },
];

export default function AttivitaPage() {
  const { workspace, member, isReader } = useOutletContext();
  // L'ultima scheda usata viene ricordata (per casa, su questo dispositivo).
  const chiaveTab = `fam-attivita-tab-${workspace?.id}`;
  const [tab, setTabState] = useState(() => { try { return localStorage.getItem(chiaveTab) || "figli"; } catch { return "figli"; } });
  const setTab = (t) => { setTabState(t); try { localStorage.setItem(chiaveTab, t); } catch { /* pazienza */ } };
  const moduli = workspace?.moduli_attivi || {};

  const tabOptions = [
    ...(moduli.figli ? [{ key: "figli", label: workspace?.nome_modulo_figli || "Figli" }] : []),
    ...(moduli.liste ? [{ key: "liste", label: "Liste" }] : []),
    { key: "luoghi", label: "Luoghi" },
    ...(moduli.scadenzePagamenti !== false ? [{ key: "scadenze", label: "Scadenze" }] : []),
  ];

  useEffect(() => {
    if (!tabOptions.some((t) => t.key === tab) && tabOptions.length) setTab(tabOptions[0].key);
  }, [moduli.figli, moduli.liste, moduli.scadenzePagamenti]); // eslint-disable-line

  if (!workspace) return null;

  return (
    <div>
      <PageTitle title="Attività" subtitle="Famiglia, liste, luoghi e scadenze" />
      <PillTabs options={tabOptions} value={tab} onChange={setTab} />
      {tab === "figli" && <FigliTab workspace={workspace} isReader={isReader} />}
      {tab === "liste" && <ListeTab workspace={workspace} member={member} isReader={isReader} />}
      {tab === "luoghi" && <LuoghiTab workspace={workspace} />}
      {tab === "scadenze" && <ScadenzePage inline />}
    </div>
  );
}

/* ============================== FIGLI ============================== */
function FigliTab({ workspace, isReader }) {
  const showToast = useToast();
  const [entita, setEntita] = useState([]);
  const [attivita, setAttivita] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNuovaEntita, setShowNuovaEntita] = useState(false);
  const [showNuovaAttivita, setShowNuovaAttivita] = useState(false);
  const [nomeEntita, setNomeEntita] = useState("");
  const [tipoEntita, setTipoEntita] = useState("figlio");
  const [saving, setSaving] = useState(false);
  const [filtro, setFiltro] = useState("tutti");
  const [aperta, setAperta] = useState(null);
  const [modificaAtt, setModificaAtt] = useState(null);
  const [modificaEnt, setModificaEnt] = useState(null);

  const load = React.useCallback(() => {
    Promise.all([
      supabase.from("entita_familiari").select("*").eq("workspace_id", workspace.id).order("nome"),
      supabase.from("entita_attivita").select("*, entita_familiari(nome, icona)").eq("workspace_id", workspace.id).gte("data", todayLocal()).order("data").limit(30),
    ]).then(([entRes, attRes]) => {
      setEntita(entRes.data || []);
      setAttivita(attRes.data || []);
      setLoading(false);
    });
  }, [workspace.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    window.addEventListener(EVENTO_DATI_CAMBIATI, load);
    return () => window.removeEventListener(EVENTO_DATI_CAMBIATI, load);
  }, [load]);

  const eliminaEntita = async (e) => {
    const { error } = await deleteWithUndo({ table: "entita_familiari", id: e.id, showToast, messaggio: `"${e.nome}" eliminato`, figli: [{ table: "entita_attivita", fk: "entita_id" }] });
    if (error) { showToast("Eliminazione non riuscita: " + error.message, "error"); return; }
    setModificaEnt(null);
    if (filtro === e.id) setFiltro("tutti");
    load();
  };

  const handleCreaEntita = async () => {
    if (!nomeEntita.trim()) return;
    setSaving(true);
    const t = TIPI_ENTITA.find((t) => t.key === tipoEntita);
    const { error } = await supabase.from("entita_familiari").insert({ workspace_id: workspace.id, nome: nomeEntita.trim(), tipo: tipoEntita, icona: t.icona, colore: C.orange });
    setSaving(false);
    if (error) { showToast("Salvataggio non riuscito: " + error.message, "error"); return; }
    showToast("Aggiunto");
    setNomeEntita("");
    setShowNuovaEntita(false);
    load();
  };

  if (loading) return <SkeletonList righe={4} />;

  const conteggioPerEntita = {};
  attivita.forEach((a) => { conteggioPerEntita[a.entita_id] = (conteggioPerEntita[a.entita_id] || 0) + 1; });
  const visibili = filtro === "tutti" ? attivita : attivita.filter((a) => a.entita_id === filtro);
  const perGiorno = {};
  visibili.forEach((a) => { (perGiorno[a.data] = perGiorno[a.data] || []).push(a); });

  const eliminaAttivita = async (a) => {
    const { error } = await deleteWithUndo({ table: "entita_attivita", id: a.id, showToast, messaggio: "Attività eliminata" });
    if (error) { showToast("Eliminazione non riuscita: " + error.message, "error"); return; }
    setAperta(null);
    load();
  };

  return (
    <>
      {entita.length > 0 && (
        <Chips style={{ marginBottom: 14 }} value={filtro} onChange={(k) => setFiltro(k || "tutti")}
          options={[{ key: "tutti", label: `Tutti · ${attivita.length}` }, ...entita.map((e) => ({ key: e.id, label: `${e.icona || ""} ${e.nome} · ${conteggioPerEntita[e.id] || 0}`.trim(), color: C.orange }))]} />
      )}

      {!isReader && entita.length > 0 && (
        <Button variant="primary" full icon={Plus} onClick={() => setShowNuovaAttivita(true)} style={{ marginBottom: 16 }}>Nuova attività</Button>
      )}

      {entita.length === 0 && (
        <EmptyState icon={Baby} color={C.orange} title="Aggiungi chi seguite"
          text="Figli, animali o chiunque abbia impegni da ricordare: visite, sport, compleanni, chi accompagna e chi riprende." />
      )}

      {entita.length > 0 && visibili.length === 0 && (
        <ListGroup style={{ marginBottom: 16 }}><ListRow icon={CalendarPlus} color={C.muted} title="Niente in programma" subtitle="Le prossime attività compariranno qui" /></ListGroup>
      )}

      {Object.entries(perGiorno).map(([giorno, lista]) => (
        <div key={giorno} style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: giorno === todayLocal() ? C.orange : C.text, padding: "0 6px 6px" }}>{dataBreve(giorno)}</div>
          <ListGroup>
            {lista.map((a) => (
              <ListRow key={a.id} onClick={() => setAperta(a)}
                leading={<span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 9999, backgroundColor: tint(C.orange, 0.16), display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, flexShrink: 0 }}>{a.entita_familiari?.icona || "👤"}</span>}
                title={a.titolo} subtitle={[a.entita_familiari?.nome, a.luogo].filter(Boolean).join(" · ")}
                right={a.ora ? a.ora.slice(0, 5) : null} chevron={false} />
            ))}
          </ListGroup>
        </div>
      ))}

      {entita.length > 0 && (
        <>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.muted, padding: "10px 6px 6px" }}>Chi seguite</div>
          <ListGroup style={{ marginBottom: 10 }}>
            {entita.map((e) => (
              <SwipeRow key={e.id} disabled={isReader} azioni={[
                { label: "Modifica", icon: Pencil, color: C.sky, onClick: () => setModificaEnt(e) },
                { label: "Elimina", icon: Trash2, color: C.red, onClick: () => eliminaEntita(e) },
              ]}>
                <ListRow onClick={isReader ? undefined : () => setModificaEnt(e)}
                  leading={<span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 9999, backgroundColor: tint(C.orange, 0.16), display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, flexShrink: 0 }}>{e.icona || "👤"}</span>}
                  title={e.nome} subtitle={TIPI_ENTITA.find((t) => t.key === e.tipo)?.label || "Altro"}
                  right={conteggioPerEntita[e.id] ? `${conteggioPerEntita[e.id]} in programma` : null} />
              </SwipeRow>
            ))}
          </ListGroup>
        </>
      )}

      {!isReader && (
        showNuovaEntita ? (
          <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: 16, marginTop: 8 }}>
            <Field label="Nome">
              <TextInput value={nomeEntita} onChange={(e) => setNomeEntita(e.target.value)} placeholder="Sofia, Fido…" autoFocus />
            </Field>
            <Field label="Chi è">
              <Chips value={tipoEntita} onChange={(k) => k && setTipoEntita(k)} options={TIPI_ENTITA.map((t) => ({ key: t.key, label: `${t.icona} ${t.label}`, color: C.orange }))} />
            </Field>
            <div className="flex" style={{ gap: 8 }}>
              <Button full onClick={() => setShowNuovaEntita(false)}>Annulla</Button>
              <Button full variant="primary" onClick={handleCreaEntita} disabled={!nomeEntita.trim()} loading={saving}>Aggiungi</Button>
            </div>
          </div>
        ) : (
          <Button full variant="ghost" icon={Plus} onClick={() => setShowNuovaEntita(true)} style={{ marginTop: 4 }}>
            Aggiungi figlio, animale o altro
          </Button>
        )
      )}

      {aperta && (
        <Sheet title={aperta.titolo} onClose={() => setAperta(null)}>
          <ListGroup style={{ marginBottom: 12 }}>
            <ListRow leading={<span style={{ fontSize: 24, width: 40, textAlign: "center" }}>{aperta.entita_familiari?.icona || "👤"}</span>}
              title={aperta.entita_familiari?.nome || "Attività"}
              subtitle={[dataBreve(aperta.data), aperta.ora?.slice(0, 5)].filter(Boolean).join(" · ")} />
            {aperta.luogo && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(aperta.luogo)}`} target="_blank" rel="noreferrer" style={{ textDecoration: "none", display: "block" }}>
                <ListRow icon={MapPin} color={C.sky} title={aperta.luogo} subtitle="Apri in Google Maps" right={<ExternalLink size={16} style={{ color: C.muted }} />} />
              </a>
            )}
            {aperta.note && <ListRow title="Note" subtitle={aperta.note} />}
          </ListGroup>
          {!isReader && (
            <div className="flex" style={{ gap: 8 }}>
              <Button full icon={Pencil} onClick={() => { setModificaAtt(aperta); setAperta(null); }}>Modifica</Button>
              <Button full variant="danger" icon={Trash2} onClick={() => eliminaAttivita(aperta)}>Elimina</Button>
            </div>
          )}
        </Sheet>
      )}
      {modificaAtt && (
        <AttivitaFiglioSheet workspace={workspace} existing={modificaAtt} onClose={() => setModificaAtt(null)}
          onSaved={() => { setModificaAtt(null); load(); }} onDeleted={() => { setModificaAtt(null); load(); }} />
      )}
      {modificaEnt && (
        <EntitaSheet entita={modificaEnt} onClose={() => setModificaEnt(null)} onSaved={() => { setModificaEnt(null); load(); }}
          onElimina={() => eliminaEntita(modificaEnt)} numeroAttivita={attivita.filter((a) => a.entita_id === modificaEnt.id).length} />
      )}

      {showNuovaAttivita && (
        <AttivitaFiglioSheet workspace={workspace} onClose={() => setShowNuovaAttivita(false)} onSaved={() => { setShowNuovaAttivita(false); load(); }} />
      )}
    </>
  );
}

/** Modifica nome e tipo di chi seguite (figlio, animale…), oppure eliminalo con le sue attività. */
function EntitaSheet({ entita, onClose, onSaved, onElimina, numeroAttivita }) {
  const showToast = useToast();
  const [nome, setNome] = useState(entita.nome);
  const [tipo, setTipo] = useState(entita.tipo || "personalizzato");
  const [saving, setSaving] = useState(false);
  const [conferma, setConferma] = useState(false);
  const salva = async () => {
    if (!nome.trim()) return;
    setSaving(true);
    const t = TIPI_ENTITA.find((x) => x.key === tipo);
    const { error } = await supabase.from("entita_familiari").update({ nome: nome.trim(), tipo, icona: t?.icona || entita.icona }).eq("id", entita.id);
    setSaving(false);
    if (error) { showToast("Salvataggio non riuscito: " + error.message, "error"); return; }
    showToast("Aggiornato");
    segnalaDatiCambiati();
    onSaved();
  };
  return (
    <Sheet title={`Modifica ${entita.nome}`} onClose={onClose}>
      <Field label="Nome"><TextInput value={nome} onChange={(e) => setNome(e.target.value)} /></Field>
      <Field label="Chi è">
        <Chips value={tipo} onChange={(k) => k && setTipo(k)} options={TIPI_ENTITA.map((t) => ({ key: t.key, label: `${t.icona} ${t.label}`, color: C.orange }))} />
      </Field>
      <Button variant="primary" full onClick={salva} disabled={!nome.trim()} loading={saving}>Salva le modifiche</Button>
      <div style={{ marginTop: 20, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
        {!conferma ? (
          <Button variant="danger" full icon={Trash2} onClick={() => setConferma(true)}>Elimina {entita.nome}</Button>
        ) : (
          <>
            <Hint style={{ marginBottom: 10 }}>Si cancellano anche tutte le sue attività{numeroAttivita ? ` (${numeroAttivita} in programma)` : ""}. Subito dopo potrai ancora annullare.</Hint>
            <div className="flex" style={{ gap: 8 }}>
              <Button full onClick={() => setConferma(false)}>No</Button>
              <Button full variant="danger-solid" icon={Trash2} onClick={onElimina}>Elimina</Button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** Correggi il testo o il luogo di un elemento della lista. */
function ArticoloSheet({ articolo, onClose, onSalva, onTogli }) {
  const [testo, setTesto] = useState(articolo.testo);
  const [luogo, setLuogo] = useState(articolo.luogo || "");
  const [saving, setSaving] = useState(false);
  const salva = async () => { if (!testo.trim()) return; setSaving(true); await onSalva(testo.trim(), luogo.trim()); setSaving(false); };
  return (
    <Sheet title="Modifica elemento" onClose={onClose} zIndex={60}>
      <Field label="Cosa"><TextInput value={testo} onChange={(e) => setTesto(e.target.value)} onKeyDown={(e) => e.key === "Enter" && salva()} /></Field>
      <Field label="Dove" hint="facoltativo"><TextInput icon={MapPin} value={luogo} onChange={(e) => setLuogo(e.target.value)} placeholder="Esselunga" /></Field>
      <Button variant="primary" full onClick={salva} disabled={!testo.trim()} loading={saving}>Salva le modifiche</Button>
      <Button variant="danger" full icon={Trash2} onClick={onTogli} style={{ marginTop: 10 }}>Togli dalla lista</Button>
    </Sheet>
  );
}

/* ============================== LISTE ============================== */
function ListeTab({ workspace, member, isReader }) {
  const showToast = useToast();
  const [liste, setListe] = useState([]);
  const [loading, setLoading] = useState(true);
  const [aperta, setAperta] = useState(null);
  const [nomeLista, setNomeLista] = useState("");

  const load = React.useCallback(() => {
    supabase.from("liste").select("*, liste_articoli(id, completato)").eq("workspace_id", workspace.id).order("created_at", { ascending: false })
      .then(({ data }) => { setListe(data || []); setLoading(false); });
  }, [workspace.id]);

  useEffect(() => { load(); }, [load]);
  // Ricarica dopo un "Annulla" (es. lista eliminata e ripristinata).
  useEffect(() => {
    window.addEventListener(EVENTO_DATI_CAMBIATI, load);
    return () => window.removeEventListener(EVENTO_DATI_CAMBIATI, load);
  }, [load]);

  const handleCrea = async () => {
    if (!nomeLista.trim()) return;
    const { error } = await supabase.from("liste").insert({ workspace_id: workspace.id, nome: nomeLista.trim() });
    if (error) { showToast("Salvataggio non riuscito: " + error.message, "error"); return; }
    showToast("Lista creata");
    setNomeLista("");
    load();
  };

  if (loading) return <SkeletonList righe={4} />;

  return (
    <>
      {liste.length === 0 && (
        <EmptyState icon={ListChecks} color={C.fuchsia} title="Crea la prima lista" text="La spesa, i regali, le cose da fare: le vedete in due e spuntate insieme." />
      )}
      {liste.length > 0 && (
        <ListGroup style={{ marginBottom: 12 }}>
          {liste.map((l) => {
            const totale = l.liste_articoli?.length || 0;
            const fatti = l.liste_articoli?.filter((x) => x.completato).length || 0;
            const daFare = totale - fatti;
            return (
              <ListRow key={l.id} icon={daFare === 0 && totale > 0 ? CheckSquare : ListChecks} color={daFare === 0 && totale > 0 ? C.green : C.fuchsia}
                title={l.nome}
                subtitle={totale === 0 ? "Vuota" : daFare === 0 ? "Tutto fatto" : `${daFare} da fare${fatti ? ` · ${fatti} fatti` : ""}`}
                right={totale ? `${fatti}/${totale}` : null} rightColor={C.muted}
                onClick={() => setAperta(l)} />
            );
          })}
        </ListGroup>
      )}

      {!isReader && (
        <div className="flex" style={{ gap: 8 }}>
          <TextInput value={nomeLista} onChange={(e) => setNomeLista(e.target.value)} placeholder="Nuova lista: spesa, regali…"
            onKeyDown={(e) => e.key === "Enter" && handleCrea()} aria-label="Nome della nuova lista" />
          <Button variant={nomeLista.trim() ? "primary" : "secondary"} icon={Plus} onClick={handleCrea} disabled={!nomeLista.trim()} aria-label="Crea lista" style={{ flexShrink: 0, padding: "0 16px" }} />
        </div>
      )}

      {aperta && <ListaDetailSheet lista={aperta} isReader={isReader} workspace={workspace} member={member} onClose={() => { setAperta(null); load(); }} />}
    </>
  );
}

function ListaDetailSheet({ lista, isReader, onClose, workspace, member }) {
  const showToast = useToast();
  const [articoli, setArticoli] = useState([]);
  const [registraSpesa, setRegistraSpesa] = useState(false);
  const [spesaRegistrata, setSpesaRegistrata] = useState(false);
  const [testo, setTesto] = useState("");
  const [luogo, setLuogo] = useState("");
  const [mostraLuogo, setMostraLuogo] = useState(false);
  const [modificaArt, setModificaArt] = useState(null);

  const load = React.useCallback(() => {
    supabase.from("liste_articoli").select("*").eq("lista_id", lista.id).order("created_at").then(({ data }) => setArticoli(data || []));
  }, [lista.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    window.addEventListener(EVENTO_DATI_CAMBIATI, load);
    return () => window.removeEventListener(EVENTO_DATI_CAMBIATI, load);
  }, [load]);

  const handleAdd = async () => {
    if (!testo.trim()) return;
    const { error } = await supabase.from("liste_articoli").insert({ lista_id: lista.id, testo: testo.trim(), luogo: luogo.trim() || null });
    if (error) { showToast("Salvataggio non riuscito: " + error.message, "error"); return; }
    setTesto(""); setLuogo("");
    load();
  };

  const toggle = async (a) => {
    vibra();
    const { error } = await supabase.from("liste_articoli").update({ completato: !a.completato }).eq("id", a.id);
    if (error) { showToast("Aggiornamento non riuscito: " + error.message, "error"); return; }
    load();
  };

  // Quando l'ultimo articolo viene spuntato, propone di registrare la spesa.
  const tuttiPresi = articoli.length > 0 && articoli.every((a) => a.completato);
  // Voce suggerita: il luogo più indicato negli articoli (es. "Esselunga"), altrimenti il nome della lista.
  const luoghi = articoli.map((a) => a.luogo).filter(Boolean);
  const voceSuggerita = luoghi.sort((x, y) => luoghi.filter((l) => l === y).length - luoghi.filter((l) => l === x).length)[0] || lista.nome;

  const remove = async (a) => {
    const { error } = await deleteWithUndo({ table: "liste_articoli", id: a.id, showToast, messaggio: `"${a.testo}" tolto` });
    if (error) { showToast("Eliminazione non riuscita: " + error.message, "error"); return; }
    load();
  };
  // Dopo un "Annulla" la lista si ricarica.
  useEffect(() => {
    window.addEventListener(EVENTO_DATI_CAMBIATI, load);
    return () => window.removeEventListener(EVENTO_DATI_CAMBIATI, load);
  }, [load]);

  const daFare = articoli.filter((x) => !x.completato);
  const fatti = articoli.filter((x) => x.completato);

  // ---------- Rinomina ed elimina la lista ----------
  const [nomeLista, setNomeLista] = useState(lista.nome);
  const [rinomina, setRinomina] = useState(false);
  const [nuovoNome, setNuovoNome] = useState(lista.nome);
  const [confermaElimina, setConfermaElimina] = useState(false);

  const salvaNome = async () => {
    const nome = nuovoNome.trim();
    if (!nome) return;
    const { error } = await supabase.from("liste").update({ nome }).eq("id", lista.id);
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    setNomeLista(nome);
    setRinomina(false);
    showToast("Lista rinominata");
  };

  const eliminaLista = async () => {
    if (!confermaElimina) { setConfermaElimina(true); return; }
    // Gli elementi spariscono insieme alla lista (cascade): li salviamo per poter annullare.
    const { data: elementi } = await supabase.from("liste_articoli").select("*").eq("lista_id", lista.id);
    const { data: righe, error } = await supabase.from("liste").delete().eq("id", lista.id).select();
    if (error) { showToast("Eliminazione non riuscita: " + error.message, "error"); return; }
    onClose();
    showToast(`Lista "${nomeLista}" eliminata`, "success", {
      actionLabel: "Annulla",
      onAction: async () => {
        const { error: e1 } = await supabase.from("liste").insert(righe);
        if (!e1 && elementi?.length) await supabase.from("liste_articoli").insert(elementi);
        if (e1) { showToast("Ripristino non riuscito: " + e1.message, "error"); return; }
        showToast("Lista ripristinata");
        segnalaDatiCambiati();
      },
    });
  };

  const svuotaFatti = async () => {
    const ids = fatti.map((x) => x.id);
    const { data: righe, error } = await supabase.from("liste_articoli").delete().in("id", ids).select();
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    load();
    showToast(`${ids.length} ${ids.length === 1 ? "elemento tolto" : "elementi tolti"}`, "success", {
      actionLabel: "Annulla",
      onAction: async () => { await supabase.from("liste_articoli").insert(righe); load(); },
    });
  };

  const riga = (x) => (
    <SwipeRow key={x.id} disabled={isReader}
      azioneDestra={{ label: x.completato ? "Da fare" : "Fatto", icon: x.completato ? Square : CheckSquare, color: C.green, onClick: () => toggle(x) }}
      azioni={[{ label: "Modifica", icon: Pencil, color: C.sky, onClick: () => setModificaArt(x) }, { label: "Togli", icon: Trash2, color: C.red, onClick: () => remove(x) }]}>
    <div className="flex items-center" style={{ gap: 4, minHeight: 56, padding: "2px 4px" }}>
      <button onClick={() => !isReader && toggle(x)} disabled={isReader} aria-label={x.completato ? `Segna "${x.testo}" da fare` : `Segna "${x.testo}" come fatto`}
        style={{ width: 48, height: 48, borderRadius: 14, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        {x.completato ? <CheckSquare size={24} style={{ color: C.green }} /> : <Square size={24} style={{ color: C.fuchsia }} />}
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div role={isReader ? undefined : "button"} tabIndex={isReader ? undefined : 0} onClick={() => !isReader && setModificaArt(x)}
          onKeyDown={(e) => !isReader && e.key === "Enter" && setModificaArt(x)}
          style={{ fontSize: 16, fontWeight: 600, color: x.completato ? C.muted : C.text, textDecoration: x.completato ? "line-through" : "none", cursor: isReader ? "default" : "pointer" }}>{x.testo}</div>
        {x.luogo && (
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.luogo)}`} target="_blank" rel="noreferrer"
            className="flex items-center gap-1" style={{ fontSize: 13, color: C.sky, textDecoration: "none", width: "fit-content" }}>
            <MapPin size={13} />{x.luogo}
          </a>
        )}
      </div>
      {!isReader && (
        <button onClick={() => remove(x)} aria-label={`Togli "${x.testo}"`}
          style={{ width: 44, height: 44, borderRadius: 12, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Trash2 size={18} style={{ color: C.muted }} />
        </button>
      )}
    </div>
    </SwipeRow>
  );

  const salvaArticolo = async (testoNuovo, luogoNuovo) => {
    const { error } = await supabase.from("liste_articoli").update({ testo: testoNuovo, luogo: luogoNuovo || null }).eq("id", modificaArt.id);
    if (error) { showToast("Salvataggio non riuscito: " + error.message, "error"); return; }
    setModificaArt(null);
    load();
  };

  return (
    <Sheet onClose={onClose} title={nomeLista}>
      {modificaArt && <ArticoloSheet articolo={modificaArt} onClose={() => setModificaArt(null)} onSalva={salvaArticolo}
        onTogli={() => { remove(modificaArt); setModificaArt(null); }} />}
      {tuttiPresi && !isReader && workspace && member && !spesaRegistrata && (
        <Notice tone="ok" icon={CheckSquare} action={<Button size="sm" variant="success" onClick={() => setRegistraSpesa(true)}>Registra spesa</Button>}>
          Lista completata! Vuoi registrare la spesa?
        </Notice>
      )}
      {!tuttiPresi && fatti.length > 0 && !isReader && workspace && member && !spesaRegistrata && (
        <Button full size="sm" variant="ghost" icon={Receipt} onClick={() => setRegistraSpesa(true)} style={{ marginBottom: 10 }}>
          Hai già fatto la spesa? Registrala ({fatti.length} {fatti.length === 1 ? "preso" : "presi"})
        </Button>
      )}
      {registraSpesa && (
        <TransactionModal workspace={workspace} member={member} prefill={{ voce: voceSuggerita }} zIndex={60}
          onClose={() => setRegistraSpesa(false)}
          onSaved={() => { setRegistraSpesa(false); setSpesaRegistrata(true); segnalaDatiCambiati(); }} />
      )}

      {!isReader && (
        <div style={{ marginBottom: 14 }}>
          <div className="flex" style={{ gap: 8 }}>
            <TextInput value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Aggiungi: latte, pane…" autoFocus
              onKeyDown={(e) => e.key === "Enter" && handleAdd()} aria-label="Nuovo elemento" />
            <Button variant={testo.trim() ? "primary" : "secondary"} icon={Plus} onClick={handleAdd} disabled={!testo.trim()} aria-label="Aggiungi" style={{ flexShrink: 0, padding: "0 16px" }} />
          </div>
          {mostraLuogo ? (
            <TextInput icon={MapPin} value={luogo} onChange={(e) => setLuogo(e.target.value)} placeholder="Dove: Esselunga, farmacia…"
              onKeyDown={(e) => e.key === "Enter" && handleAdd()} aria-label="Luogo" style={{ marginTop: 8 }} />
          ) : (
            <Button size="sm" variant="ghost" icon={MapPin} onClick={() => setMostraLuogo(true)} style={{ marginTop: 4 }}>Aggiungi un luogo</Button>
          )}
        </div>
      )}

      {articoli.length === 0 && <EmptyState icon={ListChecks} color={C.fuchsia} title="Lista vuota" text={isReader ? "Ancora niente qui." : "Scrivi sopra la prima cosa e premi invio."} />}

      {daFare.length > 0 && <ListGroup style={{ marginBottom: 12 }}>{daFare.map(riga)}</ListGroup>}

      {fatti.length > 0 && (
        <>
          <div className="flex items-center justify-between" style={{ margin: "4px 4px 6px" }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: C.muted }}>Fatti · {fatti.length}</span>
            {!isReader && <Button size="sm" variant="ghost" onClick={svuotaFatti}>Togli i fatti</Button>}
          </div>
          <ListGroup>{fatti.map(riga)}</ListGroup>
        </>
      )}

      {!isReader && (
        <div style={{ marginTop: 24, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.muted, marginBottom: 10 }}>Gestisci la lista</div>
          {rinomina ? (
            <div className="flex" style={{ gap: 8, marginBottom: 10 }}>
              <TextInput value={nuovoNome} onChange={(e) => setNuovoNome(e.target.value)} autoFocus aria-label="Nuovo nome della lista"
                onKeyDown={(e) => e.key === "Enter" && salvaNome()} />
              <Button variant="primary" onClick={salvaNome} disabled={!nuovoNome.trim()} style={{ flexShrink: 0 }}>Salva</Button>
            </div>
          ) : (
            <Button full icon={Pencil} onClick={() => { setNuovoNome(nomeLista); setRinomina(true); }} style={{ marginBottom: 10 }}>Rinomina</Button>
          )}
          <Button full icon={Trash2} variant={confermaElimina ? "danger-solid" : "danger"} onClick={eliminaLista}>
            {confermaElimina ? `Conferma: elimina "${nomeLista}"${articoli.length ? ` e ${articoli.length} ${articoli.length === 1 ? "elemento" : "elementi"}` : ""}` : "Elimina lista"}
          </Button>
        </div>
      )}
    </Sheet>
  );
}

/* ============================== LUOGHI (aggregazione) ============================== */
function LuoghiTab({ workspace }) {
  const [luoghi, setLuoghi] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      supabase.from("liste_articoli").select("luogo, testo, liste!inner(workspace_id)").eq("liste.workspace_id", workspace.id).not("luogo", "is", null),
      supabase.from("entita_attivita").select("luogo, titolo").eq("workspace_id", workspace.id).not("luogo", "is", null),
      supabase.from("scadenze").select("luogo, titolo").eq("workspace_id", workspace.id).not("luogo", "is", null),
      supabase.from("eventi_generici").select("luogo, titolo").eq("workspace_id", workspace.id).not("luogo", "is", null),
    ]).then(([a, b, c, d]) => {
      const map = {};
      const aggiungi = (rows, campo) => (rows.data || []).forEach((r) => {
        if (!r.luogo) return;
        if (!map[r.luogo]) map[r.luogo] = [];
        map[r.luogo].push(r[campo]);
      });
      aggiungi(a, "testo"); aggiungi(b, "titolo"); aggiungi(c, "titolo"); aggiungi(d, "titolo");
      setLuoghi(Object.entries(map).map(([nome, items]) => ({ nome, items })));
      setLoading(false);
    });
  }, [workspace.id]);

  if (loading) return <SkeletonList righe={4} />;

  return (
    <>
      <Hint style={{ marginBottom: 12 }}>I posti indicati in attività, scadenze, appuntamenti e liste. Tocca per aprirli in Google Maps.</Hint>
      {luoghi.length === 0 && <EmptyState icon={MapPin} color={C.sky} title="Nessun luogo ancora" text="Quando aggiungi un posto a un'attività, un appuntamento o un elemento di lista, lo ritrovi qui." />}
      {luoghi.length > 0 && (
        <ListGroup>
          {luoghi.map((l) => (
            <a key={l.nome} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.nome)}`} target="_blank" rel="noreferrer" style={{ textDecoration: "none", display: "block" }}>
              <ListRow icon={MapPin} color={C.sky} title={l.nome} subtitle={[...new Set(l.items)].join(" · ")}
                right={<ExternalLink size={16} style={{ color: C.muted }} />} />
            </a>
          ))}
        </ListGroup>
      )}
    </>
  );
}
