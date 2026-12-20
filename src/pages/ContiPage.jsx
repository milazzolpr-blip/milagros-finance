import React, { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { ArrowRight, Scale, Handshake, Settings2, Plus, Trash2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { C, euroPlain, tint, todayLocal } from "../theme";
import { Sheet } from "../components/ui";
import { PageTitle, SectionHeader, ListGroup, ListRow, Hint, EmptyState, SkeletonPage, Button, Field, TextInput, AmountInput, Chips, Segmented, Avatar, Notice } from "../components/ds";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { deleteWithUndo, segnalaDatiCambiati } from "../lib/deleteWithUndo";
import { dataBreve } from "../lib/date";
import { calcolaSaldi, passaggiPerPareggiare, normalizzaQuote } from "../lib/contiTraVoi";
import { useToast } from "../contexts/ToastContext";
import { useAuth } from "../contexts/AuthContext";

const numero = (s) => parseFloat(String(s).replace(/\./g, "").replace(",", "."));

/**
 * Chi deve cosa a chi. Le spese di casa le paga chi le registra; si dividono secondo le quote
 * (in parti uguali se non dette), dalla data scelta. Le spese "Solo mia" restano fuori.
 * I pareggi (soldi dati da uno all'altro) sistemano i conti; si possono modificare ed eliminare.
 */
export default function ContiPage() {
  const { workspace, refreshKey, isReader } = useOutletContext();
  const showToast = useToast();
  const { user } = useAuth();
  const [dati, setDati] = useState(null);
  const [regole, setRegole] = useState(false);     // sheet regole aperto
  const [pareggio, setPareggio] = useState(null);  // { nuovo: {...} } oppure riga esistente

  useEffect(() => {
    if (!workspace) return;
    let annullato = false;
    Promise.all([
      supabase.from("divisione_spese").select("*").eq("workspace_id", workspace.id).maybeSingle(),
      supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active").order("created_at"),
      supabase.from("pareggi").select("*").eq("workspace_id", workspace.id).order("data", { ascending: false }).order("created_at", { ascending: false }),
      fetchAllTransactions(workspace.id),
    ]).then(([d, m, p, tx]) => {
      if (!annullato) setDati({ divisione: d.data || null, membri: m.data || [], pareggi: p.data || [], tx: tx || [] });
    });
    return () => { annullato = true; };
  }, [workspace, refreshKey]);

  const calcolo = useMemo(() => {
    if (!dati?.divisione) return null;
    const s = calcolaSaldi({ tx: dati.tx, pareggi: dati.pareggi, membri: dati.membri, quote: dati.divisione.quote, da: dati.divisione.da });
    return { ...s, passaggi: passaggiPerPareggiare(s.righe) };
  }, [dati]);

  if (!workspace) return null;
  if (!dati) return <SkeletonPage righe={3} />;

  const nome = (id) => dati.membri.find((m) => m.id === id)?.display_name || "Ex membro";
  const colore = (id) => dati.membri.find((m) => m.id === id)?.colore || C.purple;
  const ricarica = () => segnalaDatiCambiati();

  const segnaPareggiato = async (p) => {
    const { error } = await supabase.from("pareggi").insert({ workspace_id: workspace.id, da_member_id: p.da, a_member_id: p.a, importo: p.importo, data: todayLocal(), created_by: user?.id });
    if (error) { showToast("Non salvato: " + error.message, "error"); return; }
    showToast(`${nome(p.da)} ha dato ${euroPlain(p.importo)} a ${nome(p.a)}`);
    ricarica();
  };

  const intestazione = (
    <PageTitle title="Tra voi" subtitle="Chi ha pagato cosa e come pareggiare"
      action={dati.divisione && !isReader ? <Button size="sm" variant="ghost" icon={Settings2} onClick={() => setRegole(true)}>Regole</Button> : null} />
  );

  if (dati.membri.length < 2) {
    return (
      <div>
        {intestazione}
        <EmptyState icon={Scale} title="Serve almeno un'altra persona"
          text="Quando nella casa entra qualcun altro, qui vedete chi ha pagato di più e come pareggiare. Invitate gli altri dalla Home o dalle Impostazioni." />
      </div>
    );
  }

  if (!dati.divisione) {
    return (
      <div>
        {intestazione}
        <EmptyState icon={Scale} title="Dividete le spese di casa?"
          text="Ognuno registra quello che paga; Quadra vi dice chi deve dare quanto a chi per essere pari, in parti uguali o con le quote che decidete voi. Le spese segnate «Solo mia» restano fuori."
          action={!isReader ? <Button variant="primary" onClick={() => setRegole(true)}>Inizia a dividere</Button> : null} />
        {regole && <RegoleSheet workspace={workspace} membri={dati.membri} divisione={null} onClose={() => setRegole(false)} onSalvato={() => { setRegole(false); ricarica(); }} />}
      </div>
    );
  }

  const { righe, totale, spese, passaggi } = calcolo;
  const pari = passaggi.length === 0;

  return (
    <div>
      {intestazione}

      <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 26, padding: 18, boxShadow: "var(--shadow-card)",
        backgroundImage: `radial-gradient(130% 100% at 0% 0%, ${tint(pari ? C.green : C.purple, 0.16)}, transparent 60%)` }}>
        <div style={{ fontSize: 14, color: C.muted, fontWeight: 700 }}>{pari ? "Siete pari" : "Per essere pari"}</div>
        {pari ? (
          <div style={{ fontSize: 15, marginTop: 6, lineHeight: 1.45 }}>Nessuno deve niente a nessuno. Bravi.</div>
        ) : passaggi.map((p, i) => (
          <div key={i} style={{ marginTop: 12 }}>
            <div className="flex items-center" style={{ gap: 8, flexWrap: "wrap" }}>
              <Avatar name={nome(p.da)} color={colore(p.da)} size={30} />
              <strong style={{ fontSize: 16 }}>{nome(p.da)}</strong>
              <ArrowRight size={16} style={{ color: C.muted }} />
              <Avatar name={nome(p.a)} color={colore(p.a)} size={30} />
              <strong style={{ fontSize: 16 }}>{nome(p.a)}</strong>
              <span className="display" style={{ marginLeft: "auto", fontSize: 22, fontWeight: 700 }}>{euroPlain(p.importo)}</span>
            </div>
            {!isReader && (
              <div className="flex" style={{ gap: 8, marginTop: 8 }}>
                <Button size="sm" variant="primary" icon={Handshake} onClick={() => segnaPareggiato(p)}>Segna come dati</Button>
                <Button size="sm" variant="ghost" onClick={() => setPareggio({ nuovo: { da_member_id: p.da, a_member_id: p.a, importo: p.importo } })}>Un'altra cifra</Button>
              </div>
            )}
          </div>
        ))}
        <Hint style={{ marginTop: 14 }}>
          {spese} {spese === 1 ? "spesa divisa" : "spese divise"} dal {dataBreve(dati.divisione.da).toLowerCase()}, in tutto {euroPlain(totale)}.
        </Hint>
      </div>

      <SectionHeader title="Ognuno" color={C.purple} />
      <ListGroup>
        {righe.map((r) => (
          <ListRow key={r.id} leading={<Avatar name={r.nome} color={colore(r.id)} size={36} />} title={r.nome}
            subtitle={`ha pagato ${euroPlain(r.pagato)} · quota ${Math.round(r.quota * 100)}% = ${euroPlain(r.dovuto)}${r.dato || r.ricevuto ? ` · pareggi ${r.dato ? `dati ${euroPlain(r.dato)}` : ""}${r.dato && r.ricevuto ? ", " : ""}${r.ricevuto ? `ricevuti ${euroPlain(r.ricevuto)}` : ""}` : ""}`}
            right={Math.abs(r.saldo) < 0.5 ? "pari" : `${r.saldo > 0 ? "+" : "−"}${euroPlain(Math.abs(r.saldo))}`}
            rightSub={Math.abs(r.saldo) < 0.5 ? null : r.saldo > 0 ? "deve ricevere" : "deve dare"}
            rightColor={Math.abs(r.saldo) < 0.5 ? C.muted : r.saldo > 0 ? C.green : C.red} />
        ))}
      </ListGroup>

      <SectionHeader title="Pareggi" color={C.green} action={!isReader ? "Aggiungi" : null}
        onAction={() => setPareggio({ nuovo: { da_member_id: dati.membri[0].id, a_member_id: dati.membri[1].id, importo: "" } })} />
      {dati.pareggi.filter((p) => p.data >= dati.divisione.da).length === 0 ? (
        <Hint>Quando qualcuno dà soldi a un altro per pareggiare, segnatelo qui (o con «Segna come dati»).</Hint>
      ) : (
        <ListGroup>
          {dati.pareggi.filter((p) => p.data >= dati.divisione.da).map((p) => (
            <ListRow key={p.id} icon={Handshake} color={C.green} title={`${nome(p.da_member_id)} → ${nome(p.a_member_id)}`}
              subtitle={[dataBreve(p.data), p.note].filter(Boolean).join(" · ")} right={euroPlain(p.importo)}
              onClick={!isReader ? () => setPareggio(p) : undefined} />
          ))}
        </ListGroup>
      )}

      <Hint style={{ marginTop: 18 }}>Per non dividere una spesa, apritela e attivate «Solo mia, non si divide». Le entrate non si dividono.</Hint>

      {regole && <RegoleSheet workspace={workspace} membri={dati.membri} divisione={dati.divisione} onClose={() => setRegole(false)} onSalvato={() => { setRegole(false); ricarica(); }} />}
      {pareggio && <PareggioSheet workspace={workspace} membri={dati.membri} pareggio={pareggio} userId={user?.id} onClose={() => setPareggio(null)} onSalvato={() => { setPareggio(null); ricarica(); }} />}
    </div>
  );
}

/** Le regole: da quando dividere e con quali quote. Da qui si può anche smettere di dividere. */
function RegoleSheet({ workspace, membri, divisione, onClose, onSalvato }) {
  const showToast = useToast();
  const quoteSalvate = divisione?.quote || {};
  const haQuote = Object.keys(quoteSalvate).length > 0;
  const [modo, setModo] = useState(haQuote ? "quote" : "uguali");
  const [da, setDa] = useState(divisione?.da || todayLocal());
  const iniziali = normalizzaQuote(membri, quoteSalvate);
  const [quote, setQuote] = useState(Object.fromEntries(membri.map((m) => [m.id, String(Math.round(iniziali[m.id] * 100))])));
  const [salvando, setSalvando] = useState(false);
  const somma = membri.reduce((s, m) => s + (numero(quote[m.id]) || 0), 0);

  const salva = async () => {
    if (modo === "quote" && Math.round(somma) !== 100) { showToast("Le quote devono fare 100%", "error"); return; }
    setSalvando(true);
    const riga = { workspace_id: workspace.id, da, quote: modo === "quote" ? Object.fromEntries(membri.map((m) => [m.id, numero(quote[m.id]) || 0])) : {}, updated_at: new Date().toISOString() };
    const { error } = await supabase.from("divisione_spese").upsert(riga);
    setSalvando(false);
    if (error) { showToast("Non salvato: " + error.message, "error"); return; }
    showToast(divisione ? "Regole aggiornate" : "Da ora dividete le spese");
    onSalvato();
  };
  const smetti = async () => {
    if (!window.confirm("Smettere di dividere le spese? I pareggi segnati restano salvati, e potete ricominciare quando volete.")) return;
    const { error } = await supabase.from("divisione_spese").delete().eq("workspace_id", workspace.id);
    if (error) { showToast("Non riuscito: " + error.message, "error"); return; }
    showToast("Divisione spese disattivata");
    onSalvato();
  };

  return (
    <Sheet title={divisione ? "Regole della divisione" : "Iniziate a dividere"} onClose={onClose}>
      <Field label="Da quando" hint="le spese prima di questa data non contano">
        <TextInput type="date" value={da} onChange={(e) => e.target.value && setDa(e.target.value)} aria-label="Da quando dividere" />
      </Field>
      <Field label="Come">
        <Segmented value={modo} onChange={setModo} options={[{ key: "uguali", label: "In parti uguali" }, { key: "quote", label: "Con quote" }]} />
      </Field>
      {modo === "quote" && (
        <Field label="Quote" hint={Math.round(somma) === 100 ? "in percentuale, in tutto 100%" : `in tutto ${Math.round(somma)}%: devono fare 100%`}>
          {membri.map((m) => (
            <div key={m.id} className="flex items-center" style={{ gap: 10, marginBottom: 8 }}>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>{m.display_name}</span>
              <TextInput value={quote[m.id]} inputMode="decimal" aria-label={`Quota di ${m.display_name}`} style={{ width: 90, textAlign: "right" }}
                onChange={(e) => setQuote((q) => ({ ...q, [m.id]: e.target.value.replace(/[^0-9.,]/g, "") }))} />
              <span style={{ color: C.muted }}>%</span>
            </div>
          ))}
        </Field>
      )}
      <Button variant="primary" full loading={salvando} onClick={salva}>{divisione ? "Salva le regole" : "Inizia a dividere"}</Button>
      {divisione && <Button variant="ghost" full icon={Trash2} onClick={smetti} style={{ marginTop: 8, color: C.red }}>Smetti di dividere</Button>}
    </Sheet>
  );
}

/** Un pareggio nuovo o da modificare/eliminare. */
function PareggioSheet({ workspace, membri, pareggio, userId, onClose, onSalvato }) {
  const showToast = useToast();
  const esistente = pareggio.nuovo ? null : pareggio;
  const base = pareggio.nuovo || pareggio;
  const [daId, setDaId] = useState(base.da_member_id);
  const [aId, setAId] = useState(base.a_member_id);
  const [importo, setImporto] = useState(base.importo ? String(base.importo).replace(".", ",") : "");
  const [data, setData] = useState(base.data || todayLocal());
  const [note, setNote] = useState(base.note || "");
  const [salvando, setSalvando] = useState(false);
  const opzioni = membri.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || C.purple, dot: true }));

  const salva = async () => {
    const v = numero(importo);
    if (!(v > 0)) { showToast("Scrivi quanto", "error"); return; }
    if (daId === aId) { showToast("Chi dà e chi riceve devono essere diversi", "error"); return; }
    setSalvando(true);
    const riga = { da_member_id: daId, a_member_id: aId, importo: Math.round(v * 100) / 100, data, note: note.trim() || null };
    const { error } = esistente
      ? await supabase.from("pareggi").update(riga).eq("id", esistente.id)
      : await supabase.from("pareggi").insert({ ...riga, workspace_id: workspace.id, created_by: userId });
    setSalvando(false);
    if (error) { showToast("Non salvato: " + error.message, "error"); return; }
    showToast(esistente ? "Pareggio aggiornato" : "Pareggio segnato");
    onSalvato();
  };
  const elimina = async () => {
    const { error } = await deleteWithUndo({ table: "pareggi", id: esistente.id, showToast, messaggio: "Pareggio eliminato" });
    if (error) { showToast("Non eliminato: " + error.message, "error"); return; }
    onSalvato();
  };

  return (
    <Sheet title={esistente ? "Pareggio" : "Nuovo pareggio"} onClose={onClose}>
      <AmountInput value={importo} onChange={setImporto} autoFocus={!esistente} />
      <Field label="Chi dà"><Chips value={daId} onChange={(k) => k && setDaId(k)} options={opzioni} /></Field>
      <Field label="A chi"><Chips value={aId} onChange={(k) => k && setAId(k)} options={opzioni} /></Field>
      <Field label="Quando"><TextInput type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} aria-label="Data del pareggio" /></Field>
      <Field label="Nota" hint="facoltativa"><TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="es. bonifico, contanti" /></Field>
      {daId === aId && <Notice tone="warning">Chi dà e chi riceve sono la stessa persona.</Notice>}
      <Button variant="primary" full loading={salvando} onClick={salva} icon={esistente ? null : Plus}>{esistente ? "Salva" : "Segna il pareggio"}</Button>
      {esistente && <Button variant="ghost" full icon={Trash2} onClick={elimina} style={{ marginTop: 8, color: C.red }}>Elimina</Button>}
    </Sheet>
  );
}
