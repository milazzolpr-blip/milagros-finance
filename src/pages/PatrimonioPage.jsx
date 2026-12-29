import React, { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Home, Car, Wallet, TrendingUp, Package, Landmark, CreditCard, HandCoins, Plus } from "lucide-react";
import { supabase } from "../lib/supabase";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import { segnalaDatiCambiati } from "../lib/deleteWithUndo";
import { C, euro, euroPlain, meseLabelFull, tint, todayLocal } from "../theme";
import { PageTitle, SectionHeader, ListGroup, ListRow, Hint, Notice, SkeletonPage, Button, Importo, useScrub } from "../components/ds";
import { VoceSheet } from "../components/PatrimonioSheets";
import { curvaPatrimonio, valoreVoce, CATEGORIE_BENI, CATEGORIE_DEBITI } from "../lib/patrimonio";
import { dataBreve } from "../lib/date";

const ICONE = { casa: Home, veicolo: Car, conto: Wallet, investimento: TrendingUp, mutuo: Landmark, finanziamento: CreditCard, prestito: HandCoins };
const tondo = (n) => `${n < 0 ? "−" : ""}${Math.round(Math.abs(n)).toLocaleString("it-IT")} €`;

/** Patrimonio netto della casa: carica i dati e li passa alla vista. */
export default function PatrimonioPage() {
  const { workspace, refreshKey, isReader } = useOutletContext();
  const [dati, setDati] = useState(null);
  const [errore, setErrore] = useState("");

  useEffect(() => {
    if (!workspace) return;
    let annullato = false;
    (async () => {
      const [tx, voci, conti] = await Promise.all([
        fetchAllTransactions(workspace.id),
        supabase.from("patrimonio_voci").select("*").eq("workspace_id", workspace.id).order("created_at"),
        supabase.from("conti_deposito").select("id").eq("workspace_id", workspace.id),
      ]);
      const idVoci = (voci.data || []).map((v) => v.id), idConti = (conti.data || []).map((c) => c.id);
      const [valori, versamenti] = await Promise.all([
        idVoci.length ? supabase.from("patrimonio_valori").select("*").in("voce_id", idVoci) : { data: [] },
        idConti.length ? supabase.from("deposito_movimenti").select("importo, tipo").in("conto_id", idConti) : { data: [] },
      ]);
      if (annullato) return;
      const e = voci.error || valori.error;
      setErrore(e ? e.message : "");
      const messiDaParte = (versamenti.data || []).reduce((s, m) => s + (m.tipo === "deposito" ? Number(m.importo) : -Number(m.importo)), 0);
      setDati({ tx, voci: voci.data || [], valori: valori.data || [], messiDaParte });
    })().catch((e) => { if (!annullato) setErrore(e.message); });
    return () => { annullato = true; };
  }, [workspace, refreshKey]);

  if (!workspace) return null;
  if (errore) return <Notice tone="danger">Non riesco a caricare il patrimonio: {errore}</Notice>;
  if (!dati) return <SkeletonPage righe={3} />;
  return <PatrimonioVista workspace={workspace} {...dati} oggi={todayLocal()} isReader={isReader} />;
}

export function PatrimonioVista({ workspace, tx, voci, valori, messiDaParte = 0, oggi, isReader }) {
  const [aperta, setAperta] = useState(null); // voce esistente, oppure { tipo } per una nuova
  const punti = useMemo(() => curvaPatrimonio(oggi, { tx, voci, valori }), [oggi, tx, voci, valori]);
  const ora = punti.at(-1);
  const inizio = punti[0];
  const differenza = ora.netto - inizio.netto;
  const mesi = punti.length - 1;

  const righe = (tipo) => voci.filter((v) => v.tipo === tipo).map((v) => ({ v, valore: valoreVoce(v, valori, oggi) })).sort((a, b) => b.valore - a.valore);
  const riga = ({ v, valore }) => {
    const debito = v.tipo === "debito";
    const cat = (debito ? CATEGORIE_DEBITI : CATEGORIE_BENI).find((c) => c.key === v.categoria)?.label || "Altro";
    const ultimo = valori.filter((x) => x.voce_id === v.id && x.data <= oggi).reduce((m, x) => (x.data > m ? x.data : m), "");
    const var_ = Number(v.variazione_mensile) || 0;
    return (
      <ListRow key={v.id} icon={ICONE[v.categoria] || Package} color={debito ? C.red : C.green} title={v.nome}
        subtitle={var_ ? `${var_ > 0 ? "+" : "−"}${tondo(Math.abs(var_))} al mese` : ultimo ? `valore: ${dataBreve(ultimo, oggi).toLowerCase()}` : cat}
        right={tondo(debito ? -valore : valore)} rightColor={debito ? C.red : C.text}
        onClick={isReader ? undefined : () => setAperta(v)} />
    );
  };
  const beni = righe("bene"), debiti = righe("debito");

  return (
    <div>
      <PageTitle title="Patrimonio" subtitle="Quello che avete, meno quello che dovete" />

      <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 26, padding: 18, boxShadow: "var(--shadow-card)",
        backgroundImage: `radial-gradient(130% 100% at 0% 0%, ${tint(differenza >= 0 ? C.green : C.red, 0.14)}, transparent 60%)` }}>
        <div style={{ fontSize: 14, color: C.muted, fontWeight: 700 }}>Patrimonio netto di oggi</div>
        <div style={{ margin: "4px 0 2px" }}><Importo valore={ora.netto} size={36} color={ora.netto >= 0 ? C.text : C.red} /></div>
        {mesi > 0 && (
          <div style={{ fontSize: 14, color: differenza >= 0 ? C.green : C.red, fontWeight: 700 }}>
            {euro(differenza)} da fine {meseLabelFull(inizio.mese).toLowerCase()}
          </div>
        )}
        {punti.length > 1 && <Curva punti={punti} />}
      </div>

      <SectionHeader title="Quello che avete" color={C.green} action={!isReader ? "Aggiungi" : null} onAction={() => setAperta({ tipo: "bene" })} />
      <ListGroup>
        <ListRow icon={Wallet} color={C.sky} title="Saldo in Quadra"
          subtitle="entrate meno uscite"
          right={tondo(ora.saldo)} rightColor={ora.saldo < 0 ? C.red : C.text} />
        {beni.map(riga)}
      </ListGroup>
      {messiDaParte > 0 && <Hint style={{ marginTop: 8 }}>I {euroPlain(messiDaParte)} messi negli obiettivi sono già dentro il saldo.</Hint>}

      <SectionHeader title="Quello che dovete" color={C.red} action={!isReader ? "Aggiungi" : null} onAction={() => setAperta({ tipo: "debito" })} />
      {debiti.length ? <ListGroup>{debiti.map(riga)}</ListGroup> : <Hint>Nessun debito segnato. Se avete un mutuo o un finanziamento, aggiungetelo per vedere il numero vero.</Hint>}

      {voci.length === 0 && !isReader && (
        <div style={{ marginTop: 18 }}>
          <Hint style={{ marginBottom: 10 }}>Per ora c'è solo il saldo. Aggiungete la casa, l'auto o altri risparmi: basta una stima, e potete correggerla quando volete.</Hint>
          <Button variant="primary" full icon={Plus} onClick={() => setAperta({ tipo: "bene" })}>Aggiungi il primo bene</Button>
        </div>
      )}
      <Hint style={{ marginTop: 18 }}>I beni valgono quanto dite voi: aggiornateli una o due volte l'anno. Prima del primo valore inserito la curva usa quello stesso valore, a meno che non indichiate da quando l'avete.</Hint>

      {aperta && <VoceSheet workspace={workspace} voce={aperta} valori={valori.filter((v) => v.voce_id === aperta.id)}
        onClose={() => setAperta(null)} onSalvato={() => { setAperta(null); segnalaDatiCambiati(); }} />}
    </div>
  );
}

/** Il patrimonio mese per mese: tocca o trascina per leggere un mese e da cosa è composto. */
function Curva({ punti, h = 120 }) {
  const { sel, props } = useScrub(punti.length, { modo: "punti", iniziale: punti.length - 1 });
  const w = 300;
  const valori = punti.map((p) => p.netto);
  // Lo zero entra nella scala solo se il patrimonio ci arriva vicino: altrimenti la curva sembrerebbe piatta.
  let min = Math.min(...valori), max = Math.max(...valori);
  const escursione = max - min;
  if (min > 0 && min < escursione * 0.5) min = 0;
  if (max < 0 && -max < escursione * 0.5) max = 0;
  const pad = (max - min) * 0.1 || 10;
  const y = (v) => h - ((v - (min - pad)) / (max - min + 2 * pad)) * h;
  const pct = (i) => (i / (punti.length - 1)) * 100;
  const d = punti[sel ?? punti.length - 1] || punti.at(-1);
  const i = punti.indexOf(d);
  const etichetta = (p) => `${meseLabelFull(p.mese).slice(0, 3)} ${p.mese.slice(2, 4)}`;
  return (
    <div style={{ marginTop: 16 }}>
      <div aria-live="polite" style={{ fontSize: 13, color: C.muted, marginBottom: 8 }}>
        <div className="flex items-baseline justify-between" style={{ gap: 8 }}>
          <span>{i === punti.length - 1 ? "Oggi" : `Fine ${meseLabelFull(d.mese).toLowerCase()}`}</span>
          <strong style={{ color: d.netto < 0 ? C.red : C.text, fontSize: 15 }}>{tondo(d.netto)}</strong>
        </div>
        <div style={{ fontSize: 12 }}>saldo {tondo(d.saldo)} · beni {tondo(d.beni)} · debiti {tondo(d.debiti)}</div>
      </div>
      <div {...props} role="group" aria-label="Patrimonio mese per mese: tocca o trascina per leggere un mese" style={{ ...props.style, position: "relative", height: h }}>
        <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
          {min <= 0 && max >= 0 && <line x1="0" x2={w} y1={y(0)} y2={y(0)} stroke="var(--muted-c)" strokeOpacity="0.6" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
          <polyline points={punti.map((p, k) => `${((pct(k) / 100) * w).toFixed(1)},${y(p.netto).toFixed(1)}`).join(" ")} fill="none" stroke="var(--c-green)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: `${pct(i)}%`, width: 1, backgroundColor: C.muted, opacity: 0.5 }} />
        <span aria-hidden="true" style={{ position: "absolute", left: `${pct(i)}%`, top: y(d.netto), width: 12, height: 12, borderRadius: 9999, backgroundColor: C.green, border: `3px solid ${C.panel}`, transform: "translate(-50%, -50%)" }} />
      </div>
      <div className="flex justify-between" style={{ fontSize: 11, color: C.muted, marginTop: 4 }}><span>{etichetta(punti[0])}</span><span>Oggi</span></div>
    </div>
  );
}
