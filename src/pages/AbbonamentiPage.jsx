import React, { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Repeat, TrendingUp, BellRing, ChevronDown, PauseCircle } from "lucide-react";
import { C, euroPlain, tint, todayLocal } from "../theme";
import { PageTitle, SectionHeader, ListGroup, ListRow, Hint, EmptyState, SkeletonPage, Importo } from "../components/ds";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { dataBreve } from "../lib/date";
import { rilevaRicorrenti, riepilogoRadar } from "../lib/radar";
import ElencoMovimentiSheet from "../components/ElencoMovimentiSheet";

const GRUPPI = [
  { key: "abbonamenti", nome: "Abbonamenti", colore: C.violet },
  { key: "casa", nome: "Casa e bollette", colore: C.sky },
  { key: "altro", nome: "Altri ricorrenti", colore: C.amber },
];
const fraGiorni = (oggi, d) => Math.round((Date.parse(d) - Date.parse(oggi)) / 86400000);

/**
 * Radar di abbonamenti e bollette: le spese che tornano a intervalli regolari, riconosciute da sole.
 * Quanto costano al mese e all'anno, quando arriva il prossimo addebito, quali sono aumentate
 * e quali non si vedono da un po' (forse disdette).
 */
export default function AbbonamentiPage({ inline = false, tx: txDato = null }) {
  const { workspace, refreshKey, isReader } = useOutletContext();
  const oggi = todayLocal();
  const [txLocale, setTx] = useState(null);
  const tx = txDato ?? txLocale;
  const [aperto, setAperto] = useState(null);
  const [mostraFermi, setMostraFermi] = useState(false);

  useEffect(() => {
    if (!workspace || txDato) return;
    let annullato = false;
    fetchAllTransactions(workspace.id).then((d) => { if (!annullato) setTx(d || []); });
    return () => { annullato = true; };
  }, [workspace, refreshKey, txDato]);

  const ricorrenti = useMemo(() => (tx ? rilevaRicorrenti(tx, oggi) : []), [tx, oggi]);
  const tot = useMemo(() => riepilogoRadar(ricorrenti, oggi), [ricorrenti, oggi]);

  if (!workspace) return null;
  if (!tx) return <SkeletonPage righe={4} />;

  const attivi = ricorrenti.filter((r) => r.attivo);
  const fermi = ricorrenti.filter((r) => !r.attivo);
  const sottotitolo = (r) => [
    r.frequenzaNome,
    r.prossima ? (r.prossima === oggi ? "atteso a giorni" : `prossimo ${dataBreve(r.prossima).toLowerCase()}`) : null,
    `${euroPlain(r.costoAnnuo)} l'anno`,
  ].filter(Boolean).join(" · ");

  return (
    <div>
      {!inline && <PageTitle title="Abbonamenti" subtitle="Abbonamenti e bollette, riconosciuti da soli" />}

      {ricorrenti.length === 0 ? (
        <EmptyState icon={Repeat} color={C.violet} title="Ancora nessun ricorrente"
          text="Quando una spesa con lo stesso nome torna ogni mese, ogni due o ogni anno (Netflix, internet, condominio), compare qui con il suo costo annuo e il prossimo addebito." />
      ) : (
        <>
          <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 26, padding: 18, boxShadow: "var(--shadow-card)",
            backgroundImage: `radial-gradient(130% 100% at 0% 0%, ${tint(C.violet, 0.16)}, transparent 60%)` }}>
            <div style={{ fontSize: 14, color: C.muted, fontWeight: 700 }}>Ogni mese in abbonamenti e bollette</div>
            <div style={{ margin: "4px 0 2px" }}><Importo valore={tot.alMese} size={36} segno="nessuno" /></div>
            <div style={{ fontSize: 14, color: C.muted }}>
              <strong style={{ color: C.text }}>{euroPlain(tot.allAnno)}</strong> l'anno per {tot.attivi} {tot.attivi === 1 ? "voce attiva" : "voci attive"}
            </div>
            {(tot.aumentati > 0 || tot.aBreve.length > 0) && (
              <div className="flex" style={{ gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                {tot.aumentati > 0 && <span className="flex items-center gap-1.5" style={{ fontSize: 13, fontWeight: 700, padding: "5px 10px", borderRadius: 9999, color: C.amber, backgroundColor: tint(C.amber, 0.14) }}><TrendingUp size={14} />{tot.aumentati} {tot.aumentati === 1 ? "aumentato" : "aumentati"}</span>}
                {tot.aBreve.length > 0 && <span className="flex items-center gap-1.5" style={{ fontSize: 13, fontWeight: 700, padding: "5px 10px", borderRadius: 9999, color: C.sky, backgroundColor: tint(C.sky, 0.14) }}><BellRing size={14} />{tot.aBreve.length} in arrivo questa settimana</span>}
              </div>
            )}
          </div>

          {attivi.some((r) => r.aumento) && (
            <>
              <SectionHeader title="Prezzi aumentati" color={C.amber} />
              <ListGroup>
                {attivi.filter((r) => r.aumento).map((r) => (
                  <ListRow key={r.chiave} icon={TrendingUp} color={C.amber} title={r.voce}
                    subtitle={`da ${euroPlain(r.aumento.da)} a ${euroPlain(r.aumento.a)} dal ${dataBreve(r.aumento.quando).toLowerCase()} · ${euroPlain((r.aumento.a - r.aumento.da) * (r.costoAnnuo / r.importo))} in più l'anno`}
                    right={euroPlain(r.importo)} onClick={() => setAperto(r)} />
                ))}
              </ListGroup>
            </>
          )}

          {GRUPPI.map((g) => {
            const voci = attivi.filter((r) => r.gruppo === g.key);
            if (!voci.length) return null;
            const totale = voci.reduce((s, r) => s + r.costoMensile, 0);
            return (
              <React.Fragment key={g.key}>
                <SectionHeader title={`${g.nome} · ${euroPlain(totale)} al mese`} color={g.colore} />
                <ListGroup>
                  {voci.map((r) => {
                    const tra = r.prossima ? fraGiorni(oggi, r.prossima) : null;
                    return (
                      <ListRow key={r.chiave} icon={Repeat} color={g.colore} title={r.voce} subtitle={sottotitolo(r)}
                        right={euroPlain(r.importo)} rightSub={tra != null && tra <= 7 ? (tra <= 0 ? "a giorni" : `tra ${tra} ${tra === 1 ? "giorno" : "giorni"}`) : null}
                        rightColor={C.text} onClick={() => setAperto(r)} />
                    );
                  })}
                </ListGroup>
              </React.Fragment>
            );
          })}

          {fermi.length > 0 && (
            <>
              <button type="button" onClick={() => setMostraFermi((v) => !v)} aria-expanded={mostraFermi} className="flex items-center gap-1"
                style={{ marginTop: 24, background: "none", border: "none", padding: 0, color: C.purple, fontWeight: 700, fontSize: 14 }}>
                Non li vedo da un po' · {fermi.length} <ChevronDown size={16} style={{ transform: mostraFermi ? "rotate(180deg)" : "none", transition: "transform 0.2s" }} />
              </button>
              {mostraFermi && (
                <>
                  <Hint style={{ margin: "6px 0 8px" }}>Si ripetevano con regolarità ma l'ultimo addebito è vecchio: forse li avete disdetti o finiti di pagare.</Hint>
                  <ListGroup>
                    {fermi.map((r) => (
                      <ListRow key={r.chiave} icon={PauseCircle} color={C.muted} title={r.voce}
                        subtitle={`${r.frequenzaNome} · ultimo ${dataBreve(r.ultima).toLowerCase()}`} right={euroPlain(r.importo)} onClick={() => setAperto(r)} />
                    ))}
                  </ListGroup>
                </>
              )}
            </>
          )}

          <Hint style={{ marginTop: 18 }}>Li riconosco da soli: spese con lo stesso nome che tornano a intervalli regolari con un importo simile. Per vederne uno qui, registratelo sempre con lo stesso nome.</Hint>
        </>
      )}

      {aperto && (
        <ElencoMovimentiSheet workspace={workspace} titolo={aperto.voce} sottotitolo={aperto.frequenzaNome} movimenti={aperto.movimenti}
          colore={C.violet} readOnly={isReader} onClose={() => setAperto(null)} onCambiata={() => setAperto(null)} />
      )}
    </div>
  );
}
