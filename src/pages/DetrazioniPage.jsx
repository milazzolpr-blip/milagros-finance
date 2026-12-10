import React, { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { FileText, Download, Printer, Sparkles, AlertTriangle, ChevronDown } from "lucide-react";
import { C, euroPlain, tint, todayLocal } from "../theme";
import { PageTitle, SectionHeader, Segmented, ListGroup, ListRow, Hint, EmptyState, SkeletonPage, Importo, Button } from "../components/ds";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { supabase } from "../lib/supabase";
import { dataBreve } from "../lib/date";
import { riepilogoDetrazioni, possibiliDimenticanze, csvDetrazioni, avvisoTracciabilita, TIPO } from "../lib/detrazioni";
import { segnalaDatiCambiati } from "../lib/deleteWithUndo";
import { useToast } from "../contexts/ToastContext";
import RigaTransazione from "../components/RigaTransazione";
import TransactionModal from "../components/TransactionModal";

/** Spese detraibili dell'anno, per preparare il 730: totali, stima, spese forse dimenticate, file per il CAF. */
export default function DetrazioniPage() {
  const { workspace, refreshKey, isReader } = useOutletContext();
  const showToast = useToast();
  const oggi = todayLocal();
  const annoCorrente = Number(oggi.slice(0, 4));
  // Fino a giugno di solito si prepara il 730 dell'anno prima.
  const [anno, setAnno] = useState(Number(oggi.slice(5, 7)) <= 6 ? annoCorrente - 1 : annoCorrente);
  const [tx, setTx] = useState(null);
  const [aperto, setAperto] = useState(null);
  const [editing, setEditing] = useState(null);
  const [tutteDimenticate, setTutteDimenticate] = useState(false);

  useEffect(() => {
    if (!workspace) return;
    let annullato = false;
    fetchAllTransactions(workspace.id).then((d) => { if (!annullato) setTx(d || []); });
    return () => { annullato = true; };
  }, [workspace, refreshKey]);

  const r = useMemo(() => (tx ? riepilogoDetrazioni(tx, anno) : null), [tx, anno]);
  const dimenticate = useMemo(() => (tx ? possibiliDimenticanze(tx, anno) : []), [tx, anno]);

  if (!workspace) return null;
  if (!tx) return <SkeletonPage righe={4} />;

  const segna = async (righe) => {
    // Un aggiornamento per tipo: le spese vengono segnate con il tipo proposto.
    const perTipo = {};
    righe.forEach(({ t, suggerito }) => { (perTipo[suggerito] = perTipo[suggerito] || []).push(t.id); });
    for (const [tipo, ids] of Object.entries(perTipo)) {
      const { error } = await supabase.from("transactions").update({ detraibile: tipo }).in("id", ids);
      if (error) { showToast("Non sono riuscito a segnarle: " + error.message, "error"); return; }
    }
    showToast(righe.length === 1 ? "Segnata come detraibile" : `${righe.length} spese segnate come detraibili`);
    segnalaDatiCambiati();
  };

  const scaricaCsv = () => {
    const blob = new Blob(["﻿" + csvDetrazioni(r, anno)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quadra-spese-detraibili-${anno}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const stampa = () => {
    const w = window.open("", "_blank");
    if (!w) { showToast("Il browser ha bloccato la finestra di stampa", "error"); return; }
    const righe = r.perTipo.map((g) => `
      <h2>${g.label} <span>${euroPlain(g.totale)}</span></h2>
      <table><thead><tr><th>Data</th><th>Descrizione</th><th>Pagamento</th><th class="n">Importo</th></tr></thead><tbody>
      ${g.voci.map((t) => `<tr><td>${t.date.split("-").reverse().join("/")}</td><td>${esc(t.voce || "")}${t.micro_categoria ? ` <small>${esc(t.micro_categoria)}</small>` : ""}</td><td>${esc(t.modalita || "")}</td><td class="n">${euroPlain(t.importo)}</td></tr>`).join("")}
      </tbody></table>`).join("");
    w.document.write(`<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Spese detraibili ${anno}</title>
      <style>body{font-family:system-ui,sans-serif;color:#1A1745;margin:32px;max-width:760px}h1{font-size:22px;margin:0 0 4px}
      p{color:#5F5A91;margin:0 0 20px}h2{font-size:16px;margin:24px 0 8px;display:flex;justify-content:space-between;border-bottom:2px solid #DCD8F4;padding-bottom:4px}
      table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:5px 6px;border-bottom:1px solid #EEEBFC}
      th{color:#5F5A91;font-weight:600}.n{text-align:right;white-space:nowrap}small{color:#5F5A91}</style></head>
      <body><h1>Spese detraibili ${anno} · ${esc(workspace.nome || "")}</h1>
      <p>${r.numero} spese per ${euroPlain(r.totale)} · elenco preparato con Quadra da verificare con il CAF.</p>${righe}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  const visibiliDim = tutteDimenticate ? dimenticate : dimenticate.slice(0, 5);

  return (
    <div>
      <PageTitle title="730" subtitle="Spese detraibili, pronte per il CAF" />
      <Segmented value={anno} onChange={setAnno} options={[annoCorrente - 2, annoCorrente - 1, annoCorrente].map((a) => ({ key: a, label: String(a) }))} />

      {r.numero === 0 && dimenticate.length === 0 ? (
        <EmptyState icon={FileText} color={C.green} title={`Niente di detraibile nel ${anno}`}
          text="Quando registri una spesa in farmacia, una visita o la mensa della scuola, segnala come detraibile: qui trovi totali, stima e l'elenco per il CAF." />
      ) : (
        <>
          <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 26, padding: 18, boxShadow: "var(--shadow-card)",
            backgroundImage: `radial-gradient(130% 100% at 0% 0%, ${tint(C.green, 0.14)}, transparent 60%)` }}>
            <div style={{ fontSize: 14, color: C.muted, fontWeight: 700 }}>Detrazione stimata per il {anno}</div>
            <div style={{ margin: "4px 0 2px" }}><Importo valore={r.stima} size={36} color={C.green} segno="nessuno" /></div>
            <div style={{ fontSize: 14, color: C.muted }}>
              su <strong style={{ color: C.text }}>{euroPlain(r.totale)}</strong> di spese segnate ({r.numero})
            </div>
            {r.numero > 0 && (
              <div className="flex" style={{ gap: 8, marginTop: 14 }}>
                <Button size="sm" icon={Download} onClick={scaricaCsv}>File per il CAF</Button>
                <Button size="sm" variant="ghost" icon={Printer} onClick={stampa}>Stampa o PDF</Button>
              </div>
            )}
          </div>

          {r.perTipo.length > 0 && <SectionHeader title="Per tipo di spesa" color={C.green} />}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {r.perTipo.map((g) => (
              <div key={g.key} style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 20, overflow: "hidden" }}>
                <button type="button" onClick={() => setAperto(aperto === g.key ? null : g.key)} aria-expanded={aperto === g.key} className="w-full text-left"
                  style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", background: "none", border: "none", color: C.text }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="block" style={{ fontSize: 15, fontWeight: 800 }}>{g.label}</span>
                    <span className="block" style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>
                      {g.voci.length} {g.voci.length === 1 ? "spesa" : "spese"} · {g.senzaStima ? "da verificare con il CAF" : `detrazione stimata ${euroPlain(g.stima)}`}
                    </span>
                  </span>
                  <span style={{ fontSize: 16, fontWeight: 800 }}>{euroPlain(g.totale)}</span>
                  <ChevronDown size={18} style={{ color: C.muted, transform: aperto === g.key ? "rotate(180deg)" : "none", transition: "transform 0.2s" }} />
                </button>
                {aperto === g.key && (
                  <div style={{ padding: "0 8px 10px" }}>
                    <Hint style={{ padding: "0 8px 8px" }}>{g.nota}{g.franchigia ? ` · franchigia ${euroPlain(g.franchigia)}` : ""}</Hint>
                    {g.inContanti > 0 && (
                      <Hint tone="warning" style={{ padding: "0 8px 8px" }}>
                        <AlertTriangle size={13} style={{ verticalAlign: "-2px" }} /> {g.inContanti} {g.inContanti === 1 ? "spesa pagata" : "spese pagate"} in contanti: per detrarle serve un pagamento tracciabile (tranne farmaci e dispositivi medici).
                      </Hint>
                    )}
                    <ListGroup>
                      {g.voci.map((t) => (
                        <RigaTransazione key={t.id} t={t} onApri={setEditing} readOnly={isReader}
                          subtitle={[t.micro_categoria || t.macro_categoria, t.modalita, avvisoTracciabilita(t) ? "contanti" : null].filter(Boolean).join(" · ")}
                          rightSub={dataBreve(t.date)} />
                      ))}
                    </ListGroup>
                  </div>
                )}
              </div>
            ))}
          </div>

          {dimenticate.length > 0 && (
            <>
              <SectionHeader title={`Da controllare · ${dimenticate.length}`} color={C.amber}
                action={!isReader && dimenticate.length > 1 ? "Segna tutte" : null} onAction={() => segna(dimenticate)} />
              <Hint style={{ marginBottom: 8 }}>Sembrano detraibili dalla categoria, ma non sono segnate. Controlla e segnale con un tocco.</Hint>
              <ListGroup>
                {visibiliDim.map(({ t, suggerito }) => (
                  <ListRow key={t.id} icon={Sparkles} color={C.amber} title={t.voce}
                    subtitle={`${dataBreve(t.date)} · ${t.micro_categoria || t.macro_categoria || ""} · ${TIPO[suggerito].breve}`}
                    right={euroPlain(t.importo)}
                    rightSub={!isReader ? "tocca per segnare" : null}
                    onClick={isReader ? undefined : () => segna([{ t, suggerito }])} chevron={false} />
                ))}
                {dimenticate.length > 5 && !tutteDimenticate && (
                  <ListRow title={`Mostra tutte le ${dimenticate.length}`} onClick={() => setTutteDimenticate(true)} style={{ color: C.purple }} />
                )}
              </ListGroup>
            </>
          )}

          <Hint style={{ marginTop: 18 }}>
            La stima usa il 19% con le franchigie e i tetti principali (per scuola, sport e asilo considera un solo figlio). Con redditi alti la detrazione si riduce: il calcolo vero lo fa il CAF.
          </Hint>
        </>
      )}

      {editing && (
        <TransactionModal workspace={workspace} existing={editing} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); segnalaDatiCambiati(); }} onDeleted={() => { setEditing(null); segnalaDatiCambiati(); }} readOnly={isReader} />
      )}
    </div>
  );
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
