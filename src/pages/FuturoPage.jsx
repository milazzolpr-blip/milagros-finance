import React, { useEffect, useMemo, useState } from "react";
import { useOutletContext, useNavigate } from "react-router-dom";
import { Telescope, ShieldAlert, Receipt, ChevronDown } from "lucide-react";
import { C, euro, euroPlain, meseLabelFull, todayLocal, tint } from "../theme";
import { PageTitle, SectionHeader, Segmented, ListGroup, ListRow, Hint, EmptyState, SkeletonPage, Importo, Progress, useScrub } from "../components/ds";
import { supabase } from "../lib/supabase";
import { segnalaDatiCambiati } from "../lib/deleteWithUndo";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { baseProiezione, proiezione, saldoAttuale, straordinarieDaScadenze, rischi as calcolaRischi, proveDiStress, quoteEntrate, ORIZZONTI } from "../lib/prospettive";
import { costiFissiMensili } from "../lib/metriche";
import { previsioneScadenze, ritmoRisparmio } from "../lib/scadenze";
import { caricaEntrateFisse } from "../lib/entrateFisse";
import MesiPesanti from "../components/MesiPesanti";
import Prossimi30 from "../components/Prossimi30";
import AbbonamentiPage from "./AbbonamentiPage";

const LIVELLI = {
  alto: { colore: C.red, nome: "Rischio alto" },
  medio: { colore: C.amber, nome: "Da tenere d'occhio" },
  basso: { colore: C.sky, nome: "Da sapere" },
  ok: { colore: C.green, nome: "Tutto bene" },
};
// Cifre tonde per le forchette: i centesimi su una stima a mesi di distanza non dicono nulla.
const tondo = (n) => `${n < 0 ? "−" : ""}${Math.round(Math.abs(n)).toLocaleString("it-IT")} €`;
const meseBreve = (m) => meseLabelFull(m).split(" ")[0].toLowerCase() + " " + m.slice(0, 4);

/**
 * Futuro: dove potrebbe essere il saldo di casa tra 3, 6 e 12 mesi (tre scenari),
 * un simulatore "E se…", i rischi principali, prove di stress, obiettivi e pagamenti in arrivo.
 */
export default function FuturoPage() {
  const { workspace, refreshKey, isReader } = useOutletContext();
  const navigate = useNavigate();
  const [dati, setDati] = useState(null);
  // "30g" = prossimi 30 giorni giorno per giorno; un numero = quanti mesi guardare avanti.
  const [vista, setVista] = useState("30g");
  const orizzonte = vista === "30g" ? ORIZZONTI[0] : vista;
  const [extra, setExtra] = useState(0);
  const [metodo, setMetodo] = useState(false);
  const oggi = todayLocal();

  useEffect(() => {
    if (!workspace) return;
    let cancelled = false;
    (async () => {
      const [tx, mem, sc, ric, conti, fisse] = await Promise.all([
        fetchAllTransactions(workspace.id),
        supabase.from("workspace_members").select("id, display_name").eq("workspace_id", workspace.id),
        supabase.from("scadenze").select("id, titolo, importo, data_scadenza, ricorrenza, stato").eq("workspace_id", workspace.id),
        supabase.from("recurring_categories").select("nome, importo, frequenza, status").eq("workspace_id", workspace.id),
        supabase.from("conti_deposito").select("id, nome, target_amount, target_date").eq("workspace_id", workspace.id),
        caricaEntrateFisse(workspace.id),
      ]);
      const ids = (conti.data || []).map((c) => c.id);
      const mov = ids.length ? await supabase.from("deposito_movimenti").select("conto_id, importo, tipo, date").in("conto_id", ids) : { data: [] };
      if (cancelled) return;
      setDati({ tx: tx || [], membri: mem.data || [], scadenze: sc.data || [], ricorrenti: ric.data || [], conti: conti.data || [], movimenti: mov.data || [], fisse });
    })();
    return () => { cancelled = true; };
  }, [workspace, refreshKey]);

  const calcoli = useMemo(() => {
    if (!dati) return null;
    const base = baseProiezione(dati.tx, oggi);
    if (!base) return { base: null };
    const saldo = saldoAttuale(dati.tx);
    const straordinarie = straordinarieDaScadenze(dati.scadenze, oggi, 24);
    const punti = proiezione(base, saldo, oggi, { straordinarie });
    const quote = quoteEntrate(dati.tx, oggi);
    const nomi = Object.fromEntries(dati.membri.map((m) => [m.id, m.display_name]));
    const fissi = costiFissiMensili(dati.ricorrenti, dati.scadenze.filter((s) => s.stato === "da_pagare"));
    const prossime = previsioneScadenze(dati.scadenze, oggi, 6);
    const rischi = calcolaRischi({ base, saldo, punti, fissiMensili: fissi.totale, quote, nomi, prossimeScadenze: prossime.reduce((t, m) => t + m.totale, 0) });
    const stress = proveDiStress(base, saldo, oggi, { straordinarie, entrataPrincipale: quote[0] && quote.length > 1 ? quote[0].alMese : 0 });
    return { base, saldo, straordinarie, punti, rischi, stress, prossime, fissi };
  }, [dati, oggi]);

  // Con il simulatore cambia solo la curva; il resto (rischi, prove) resta sui dati reali.
  const puntiSim = useMemo(() => {
    if (!calcoli?.base) return null;
    return extra ? proiezione(calcoli.base, calcoli.saldo, oggi, { straordinarie: calcoli.straordinarie, extraMensile: extra }) : calcoli.punti;
  }, [calcoli, extra, oggi]);

  if (!workspace) return null;
  if (!dati) return <SkeletonPage righe={4} />;
  if (!calcoli.base) {
    return (
      <div>
        <PageTitle title="Futuro" subtitle="Proiezioni a 30 giorni, 3, 6 e 12 mesi" />
        {dati.tx.length > 0 && <Prossimi30 workspaceId={workspace.id} tx={dati.tx} scadenze={dati.scadenze} fisse={dati.fisse} oggi={oggi} />}
        <EmptyState icon={Telescope} title="Servono ancora un po' di mesi"
          text="Per fare previsioni serie servono almeno 3 mesi completi di spese ed entrate. Continuate a registrarle: questa pagina si accenderà da sola." />
      </div>
    );
  }

  const { base, saldo, rischi, stress, prossime, fissi } = calcoli;
  const p = puntiSim[orizzonte];
  const differenza = p.atteso - saldo;

  return (
    <div>
      <PageTitle title="Futuro" subtitle={`Stime basate su ${base.mesi} mesi della vostra storia`} />

      <Segmented value={vista} onChange={setVista} options={[{ key: "30g", label: "30 giorni" }, ...ORIZZONTI.map((n) => ({ key: n, label: `${n} mesi` }))]} />

      {vista === "30g" && <Prossimi30 workspaceId={workspace.id} tx={dati.tx} scadenze={dati.scadenze} fisse={dati.fisse} oggi={oggi} />}

      {vista !== "30g" && (<>
      {/* ===== Il numero e il grafico ===== */}
      <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 26, padding: 18, boxShadow: "var(--shadow-card)",
        backgroundImage: `radial-gradient(130% 100% at 0% 0%, ${tint(p.atteso >= saldo ? C.green : C.red, 0.14)}, transparent 60%)` }}>
        <div style={{ fontSize: 14, color: C.muted, fontWeight: 700 }}>A {meseBreve(p.mese)} il saldo potrebbe essere</div>
        <div style={{ margin: "4px 0 2px" }}>
          <Importo valore={p.atteso} size={36} color={p.atteso >= 0 ? C.text : C.red} />
        </div>
        <div style={{ fontSize: 14, color: differenza >= 0 ? C.green : C.red, fontWeight: 700 }}>
          {euro(differenza)} rispetto a oggi
        </div>
        <div style={{ fontSize: 13, color: C.muted, marginTop: 4, lineHeight: 1.45 }}>
          Tra <strong style={{ color: C.text }}>{tondo(Math.min(p.prudente, p.ottimista))}</strong> e <strong style={{ color: C.text }}>{tondo(Math.max(p.prudente, p.ottimista))}</strong>{p.prudente < 0 ? " (sotto zero nel caso peggiore)" : ""}, a seconda di come andranno i mesi.
        </div>
        <GraficoScenari punti={puntiSim} orizzonte={orizzonte} />
        <div className="flex flex-wrap" style={{ gap: 14, fontSize: 12, color: C.muted, marginTop: 8 }}>
          <span className="flex items-center gap-1.5"><span style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: C.purple }} />Atteso</span>
          <span className="flex items-center gap-1.5"><span style={{ width: 14, height: 10, borderRadius: 3, backgroundColor: tint(C.purple, 0.2) }} />Tra caso peggiore e migliore</span>
        </div>
      </div>

      {/* ===== E se… ===== */}
      <SectionHeader title="E se…" color={C.green} />
      <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: 18 }}>
        <label htmlFor="fam-extra" style={{ fontSize: 15, fontWeight: 600, display: "block" }}>
          {extra === 0 ? "Metteste da parte qualcosa in più ogni mese?" : extra > 0 ? `Mettendo da parte ${tondo(extra)} in più al mese` : `Spendendo ${tondo(-extra)} in più al mese`}
        </label>
        <input id="fam-extra" type="range" min={-300} max={600} step={25} value={extra} onChange={(e) => setExtra(Number(e.target.value))}
          style={{ width: "100%", margin: "14px 0 6px", accentColor: extra >= 0 ? "var(--c-green)" : "var(--c-red)" }} />
        <div className="flex justify-between" style={{ fontSize: 12, color: C.muted }}><span>−300 €</span><span>0</span><span>+600 €</span></div>
        {extra !== 0 && (
          <div style={{ fontSize: 14, marginTop: 12, lineHeight: 1.5 }}>
            Tra {orizzonte} mesi avreste <strong style={{ color: extra > 0 ? C.green : C.red }}>{euro(extra * orizzonte)}</strong> rispetto ad ora
            {orizzonte < 12 && <> · in 12 mesi <strong style={{ color: extra > 0 ? C.green : C.red }}>{euro(extra * 12)}</strong></>}.
            <button type="button" onClick={() => setExtra(0)} style={{ marginLeft: 8, background: "none", border: "none", color: C.purple, fontWeight: 700, padding: 0, fontSize: 14 }}>Azzera</button>
          </div>
        )}
        {extra > 0 && base.U > 0 && (
          <Hint style={{ marginTop: 8 }}>Sono circa {Math.round((extra / base.U) * 100)}% delle vostre spese mensili ({tondo(base.U)} in media).</Hint>
        )}
      </div>

      {/* ===== Mesi pesanti ===== */}
      <SectionHeader title="Mesi pesanti" color={C.amber} />
      <MesiPesanti workspace={workspace} tx={dati.tx} oggi={oggi} readOnly={isReader} onCambiata={segnalaDatiCambiati} />

      </>)}

      {/* ===== Abbonamenti e bollette ===== */}
      <SectionHeader title="Abbonamenti e bollette" color={C.violet} />
      <AbbonamentiPage inline tx={dati.tx} />

      {/* ===== Rischi ===== */}
      <SectionHeader title="Rischi e punti di forza" color={C.red} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {rischi.map((r) => {
          const l = LIVELLI[r.livello];
          return (
            <div key={r.id} style={{ backgroundColor: C.panel, border: `1px solid ${tint(l.colore, 0.35)}`, borderRadius: 20, padding: "14px 16px" }}>
              <div className="flex items-center justify-between" style={{ gap: 8, marginBottom: 4 }}>
                <span style={{ fontSize: 15, fontWeight: 800 }}>{r.titolo}</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: l.colore, backgroundColor: tint(l.colore, 0.14), padding: "3px 9px", borderRadius: 9999, whiteSpace: "nowrap" }}>{l.nome}</span>
              </div>
              <div style={{ fontSize: 14, color: C.muted, lineHeight: 1.5 }}>{r.testo}</div>
            </div>
          );
        })}
      </div>

      {/* ===== Prove di stress ===== */}
      <SectionHeader title="Se le cose si mettono male" color={C.amber} />
      <ListGroup>
        <ListRow icon={ShieldAlert} color={C.sky} title="Come previsto" subtitle="saldo tra 12 mesi" right={euroPlain(stress.normale)} rightColor={stress.normale >= 0 ? C.text : C.red} />
        {stress.prove.map((s) => (
          <ListRow key={s.id} icon={ShieldAlert} color={C.amber} title={s.titolo}
            subtitle={`saldo tra 12 mesi: ${s.saldo < 0 ? "−" : ""}${euroPlain(s.saldo)}`}
            right={euro(s.differenza)} rightColor={C.red} />
        ))}
      </ListGroup>
      <Hint style={{ marginTop: 8 }}>Servono a capire quanto margine avete, non sono previsioni.</Hint>

      {/* ===== Obiettivi ===== */}
      {dati.conti.length > 0 && (
        <>
          <SectionHeader title="I vostri obiettivi" color={C.green} action="Risparmi" onAction={() => navigate("/app/risparmi")} />
          <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 18 }}>
            {dati.conti.map((c) => {
              const mov = dati.movimenti.filter((m) => m.conto_id === c.id);
              const messi = mov.reduce((t, m) => t + (m.tipo === "deposito" ? Number(m.importo) : -Number(m.importo)), 0);
              const target = Number(c.target_amount) || 0;
              const r = ritmoRisparmio(mov, messi, target, oggi);
              const testo = !target ? `${euroPlain(r.alMese)} al mese negli ultimi 3 mesi`
                : messi >= target ? "Obiettivo raggiunto"
                : r.arrivo ? `A questo ritmo ci arrivate a ${meseBreve(r.arrivo)}${r.mesi > orizzonte ? `, oltre i ${orizzonte} mesi` : ""}`
                : mov.length === 0 ? `Ancora nessun versamento: per arrivarci in ${orizzonte} mesi servono ${tondo((target - messi) / orizzonte)} al mese`
                : `Negli ultimi 3 mesi non avete versato: per arrivarci in ${orizzonte} mesi servono ${tondo((target - messi) / orizzonte)} al mese`;
              return (
                <div key={c.id}>
                  <Progress value={messi} max={target || Math.max(messi, 1)} color={C.green} label={c.nome}
                    right={target ? `${euroPlain(messi)} / ${euroPlain(target)}` : euroPlain(messi)} />
                  <div style={{ fontSize: 13, color: C.muted, marginTop: 6 }}>{testo}</div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ===== Pagamenti in arrivo ===== */}
      {prossime.some((m) => m.totale > 0) && (
        <>
          <SectionHeader title="Pagamenti noti nei prossimi 6 mesi" color={C.sky} action="Scadenze" onAction={() => navigate("/app/scadenze")} />
          <ListGroup>
            {prossime.filter((m) => m.totale > 0).map((m) => (
              <ListRow key={m.mese} icon={Receipt} color={C.sky} title={meseLabelFull(m.mese)}
                subtitle={m.voci.slice(0, 3).map((v) => v.titolo).join(", ") + (m.voci.length > 3 ? ` e altre ${m.voci.length - 3}` : "")}
                right={euroPlain(m.totale)} />
            ))}
          </ListGroup>
          {fissi.totale > 0 && <Hint style={{ marginTop: 8 }}>Costi fissi stimati: {euroPlain(fissi.totale)} al mese.</Hint>}
        </>
      )}

      {/* ===== Come è calcolato ===== */}
      <button type="button" onClick={() => setMetodo((v) => !v)} aria-expanded={metodo} className="flex items-center gap-1"
        style={{ marginTop: 24, background: "none", border: "none", padding: 0, color: C.purple, fontWeight: 700, fontSize: 14 }}>
        Come sono calcolate queste stime <ChevronDown size={16} style={{ transform: metodo ? "rotate(180deg)" : "none", transition: "transform 0.2s" }} />
      </button>
      {metodo && (
        <div style={{ fontSize: 14, color: C.muted, lineHeight: 1.6, marginTop: 8 }}>
          <p style={{ margin: "0 0 8px" }}>Si parte dal saldo di oggi ({euroPlain(saldo)}) e dalle medie degli ultimi {Math.min(12, base.mesi)} mesi completi: entrano in media {euroPlain(base.E)} e escono {euroPlain(base.U)} al mese.</p>
          <p style={{ margin: "0 0 8px" }}>Lo scenario atteso segue anche la tendenza recente di entrate e uscite, smorzata per non esagerare. Il caso peggiore e il migliore spostano ogni mese come i vostri mesi più difficili e più tranquilli; nel peggiore le spese crescono anche con un'inflazione del 2% l'anno.</p>
          <p style={{ margin: "0 0 8px" }}>Le scadenze singole già inserite vengono tolte nel mese in cui arrivano. I risparmi messi negli obiettivi non sono contati nel saldo.</p>
          <p style={{ margin: 0 }}>Sono stime fatte con i vostri dati, utili per orientarsi: non sono una consulenza finanziaria.</p>
        </div>
      )}
      <div style={{ height: 12 }} />
    </div>
  );
}

/** Le tre curve: banda tra caso peggiore e migliore, linea dello scenario atteso. Tocca o trascina per leggere un mese. */
function GraficoScenari({ punti, orizzonte, h = 150 }) {
  const visibili = punti.slice(0, orizzonte + 1);
  const { sel, props } = useScrub(visibili.length, { modo: "punti", iniziale: visibili.length - 1 });
  const w = 300;
  const tutti = visibili.flatMap((p) => [p.prudente, p.ottimista, p.atteso]);
  const min = Math.min(0, ...tutti), max = Math.max(1, ...tutti);
  const pad = (max - min) * 0.06 || 1;
  const lo = min - pad, hi = max + pad;
  const y = (v) => h - ((v - lo) / (hi - lo)) * h;
  const x = (i) => (i / (visibili.length - 1)) * w;
  const linea = (k) => visibili.map((p, i) => `${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(" ");
  const banda = `${linea("ottimista")} ${visibili.slice().reverse().map((p, i) => `${x(visibili.length - 1 - i).toFixed(1)},${y(p.prudente).toFixed(1)}`).join(" ")}`;
  const d = sel != null ? visibili[sel] : null;
  const pct = sel != null ? (sel / (visibili.length - 1)) * 100 : 0;

  return (
    <div style={{ marginTop: 16 }}>
      {d && (
        <div aria-live="polite" style={{ fontSize: 13, color: C.muted, marginBottom: 6, minHeight: 38 }}>
          <div className="flex items-baseline justify-between" style={{ gap: 8 }}>
            <span>{d.k === 0 ? "Oggi" : meseLabelFull(d.mese)}</span>
            <strong style={{ color: d.atteso >= 0 ? C.text : C.red, fontSize: 15 }}>{tondo(d.atteso)}</strong>
          </div>
          {d.k > 0 && <div style={{ textAlign: "right", fontSize: 12 }}>tra {tondo(Math.min(d.prudente, d.ottimista))} e {tondo(Math.max(d.prudente, d.ottimista))}</div>}
        </div>
      )}
      <div {...props} role="group" aria-label="Proiezione del saldo mese per mese: tocca o trascina per leggere un mese" style={{ ...props.style, position: "relative", height: h }}>
        <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
          {min < 0 && <line x1="0" x2={w} y1={y(0)} y2={y(0)} stroke="var(--c-red)" strokeOpacity="0.6" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
          <polygon points={banda} fill="var(--accent)" fillOpacity="0.16" />
          <polyline points={linea("atteso")} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {d && (
          <>
            <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: `${pct}%`, width: 1, backgroundColor: C.muted, opacity: 0.5 }} />
            <span aria-hidden="true" style={{ position: "absolute", left: `${pct}%`, top: y(d.atteso), width: 12, height: 12, borderRadius: 9999, backgroundColor: "var(--accent)", border: `3px solid ${C.panel}`, transform: "translate(-50%, -50%)" }} />
          </>
        )}
      </div>
      <div className="flex justify-between" style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
        <span>Oggi</span>
        <span>{meseLabelFull(visibili[Math.floor((visibili.length - 1) / 2)].mese).slice(0, 3)} {visibili[Math.floor((visibili.length - 1) / 2)].mese.slice(2, 4)}</span>
        <span>{meseLabelFull(visibili[visibili.length - 1].mese).slice(0, 3)} {visibili[visibili.length - 1].mese.slice(2, 4)}</span>
      </div>
    </div>
  );
}
