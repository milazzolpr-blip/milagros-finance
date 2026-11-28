import React, { useEffect, useState } from "react";
import { C, euro, euroPlain, meseLabelFull, tint } from "../theme";
import { Sheet } from "./ui";
import { Chips, Stat, Segmented, ListGroup, ListRow, Progress, EmptyState, Hint } from "./ds";
import { ArrowDownRight, ArrowUpRight, ChevronRight, Search } from "lucide-react";
import { fetchAllTransactions } from "../lib/fetchAllTransactions";
import TransactionModal from "./TransactionModal";

const PALETTE = [C.sky, C.amber, C.orange, C.green, C.fuchsia, C.violet, C.red];

function giornoLabel(dateStr) {
  const GIORNI = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];
  const MESI_NOMI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
  const d = new Date(dateStr + "T00:00:00");
  return `${GIORNI[d.getDay()]} ${d.getDate()} ${MESI_NOMI[d.getMonth() + 1]}`;
}

export default function MeseDetailSheet({ workspace, mese, members, onClose, bumpRefresh, readOnly }) {
  const [transazioni, setTransazioni] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtroPersona, setFiltroPersona] = useState("tutti");
  const [vista, setVista] = useState("giorni"); // "giorni" | "categorie"
  const [macroEspansa, setMacroEspansa] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = React.useCallback(() => {
    setLoading(true);
    fetchAllTransactions(workspace.id, { mese }).then((data) => {
      setTransazioni(data || []);
      setLoading(false);
    });
  }, [workspace.id, mese]);

  useEffect(() => { load(); }, [load]);

  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));

  const filtrate = transazioni.filter((t) => filtroPersona === "tutti" || t.member_id === filtroPersona);
  const totaleFiltrato = filtrate.reduce((s, t) => s + (t.tipo === "uscita" ? -Number(t.importo) : Number(t.importo)), 0);

  const byDay = {};
  filtrate.forEach((t) => {
    if (!byDay[t.date]) byDay[t.date] = [];
    byDay[t.date].push(t);
  });
  const giorni = Object.keys(byDay).sort((a, b) => (a < b ? 1 : -1));

  // breakdown per macro/microcategoria, sulla stessa base filtrata per persona (solo uscite)
  const usciteFiltrate = filtrate.filter((t) => t.tipo === "uscita" && t.macro_categoria);
  const totaleUsciteFiltrate = usciteFiltrate.reduce((s, t) => s + Number(t.importo), 0) || 1;
  const macroMap = {};
  usciteFiltrate.forEach((t) => {
    if (!macroMap[t.macro_categoria]) macroMap[t.macro_categoria] = { amount: 0, micro: {} };
    macroMap[t.macro_categoria].amount += Number(t.importo);
    const chiaveMicro = t.micro_categoria || "Senza sottocategoria";
    macroMap[t.macro_categoria].micro[chiaveMicro] = (macroMap[t.macro_categoria].micro[chiaveMicro] || 0) + Number(t.importo);
  });
  const categorieOrdinate = Object.entries(macroMap)
    .map(([name, d]) => ({ name, amount: d.amount, pct: (d.amount / totaleUsciteFiltrate) * 100, micro: Object.entries(d.micro).map(([mn, ma]) => ({ name: mn, amount: ma })).sort((a, b) => b.amount - a.amount) }))
    .sort((a, b) => b.amount - a.amount)
    .map((c, i) => ({ ...c, color: PALETTE[i % PALETTE.length] }));

  // breakdown per modalità di pagamento, sulla stessa base filtrata per persona (entrate e uscite insieme)
  const modalitaMap = {};
  filtrate.filter((t) => t.modalita).forEach((t) => {
    if (!modalitaMap[t.modalita]) modalitaMap[t.modalita] = { entrate: 0, uscite: 0 };
    if (t.tipo === "entrata") modalitaMap[t.modalita].entrate += Number(t.importo); else modalitaMap[t.modalita].uscite += Number(t.importo);
  });
  const totaleModalitaFiltrata = Object.values(modalitaMap).reduce((s, d) => s + d.entrate + d.uscite, 0) || 1;
  const modalitaOrdinate = Object.entries(modalitaMap)
    .map(([name, d]) => ({ name, entrate: d.entrate, uscite: d.uscite, totale: d.entrate + d.uscite, pct: ((d.entrate + d.uscite) / totaleModalitaFiltrata) * 100 }))
    .sort((a, b) => b.totale - a.totale)
    .map((m, i) => ({ ...m, color: PALETTE[i % PALETTE.length] }));

  const handleEditDone = () => {
    setEditing(null);
    load();
    bumpRefresh?.();
  };

  const entrateFiltrate = filtrate.filter((t) => t.tipo === "entrata").reduce((x, t) => x + Number(t.importo), 0);
  const usciteFiltrate2 = filtrate.filter((t) => t.tipo === "uscita").reduce((x, t) => x + Number(t.importo), 0);

  return (
    <Sheet onClose={onClose} title={meseLabelFull(mese)}>
      {members.length > 1 && (
        <Chips style={{ marginBottom: 14 }} value={filtroPersona} onChange={(k) => setFiltroPersona(k || "tutti")}
          options={[{ key: "tutti", label: "Tutti" }, ...members.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || C.purple, dot: true }))]} />
      )}

      {loading && <div style={{ color: C.muted, fontSize: 14, textAlign: "center", padding: "30px 0" }}>Caricamento…</div>}

      {!loading && (
        <>
          <div className="flex" style={{ gap: 8, marginBottom: 8 }}>
            <Stat label="Entrate" value={euroPlain(entrateFiltrate)} color={C.green} />
            <Stat label="Uscite" value={euroPlain(usciteFiltrate2)} color={C.red} />
          </div>
          <div className="flex items-center justify-between" style={{ padding: "4px 4px 16px", fontSize: 14 }}>
            <span style={{ color: C.muted }}>{filtrate.length} movimenti · saldo</span>
            <span style={{ fontSize: 18, fontWeight: 800, color: totaleFiltrato >= 0 ? C.green : C.red }}>{euro(totaleFiltrato)}</span>
          </div>
        </>
      )}

      {!loading && giorni.length === 0 && (
        <EmptyState icon={Search} title="Nessun movimento" text="Non ci sono movimenti per questo filtro." />
      )}

      {!loading && giorni.length > 0 && (
        <Segmented value={vista} onChange={setVista} options={[
          { key: "giorni", label: "Giorni" }, { key: "categorie", label: "Categorie" }, { key: "modalita", label: "Metodi" },
        ]} />
      )}

      {vista === "categorie" && !loading && giorni.length > 0 && (
        <ListGroup style={{ padding: 10 }}>
          {categorieOrdinate.length === 0 && <Hint style={{ padding: 8 }}>Nessuna uscita con categoria per questo filtro.</Hint>}
          {categorieOrdinate.map((c) => {
            const espansa = macroEspansa === c.name;
            return (
              <div key={c.name}>
                <button onClick={() => setMacroEspansa(espansa ? null : c.name)} aria-expanded={espansa} className="w-full text-left"
                  style={{ background: "none", border: "none", padding: "10px 6px", borderRadius: 14 }}>
                  <Progress value={c.amount} max={totaleUsciteFiltrate} color={c.color}
                    label={<span className="flex items-center gap-1">{c.name}<ChevronRight size={14} style={{ color: C.muted, transform: espansa ? "rotate(90deg)" : "none", transition: "transform 0.15s" }} /></span>}
                    right={`${euroPlain(c.amount)} · ${c.pct.toFixed(0)}%`} />
                </button>
                {espansa && (
                  <div style={{ margin: "0 6px 8px 14px", borderLeft: `2px solid ${tint(c.color, 0.45)}`, paddingLeft: 12 }}>
                    {c.micro.map((m) => (
                      <div key={m.name} className="flex items-center justify-between" style={{ minHeight: 36, fontSize: 14 }}>
                        <span style={{ color: C.muted }}>{m.name}</span>
                        <span style={{ color: C.text, fontWeight: 600 }}>{euroPlain(m.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </ListGroup>
      )}

      {vista === "modalita" && !loading && giorni.length > 0 && (
        <ListGroup style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 16 }}>
          {modalitaOrdinate.length === 0 && <Hint>Nessun movimento con metodo di pagamento per questo filtro.</Hint>}
          {modalitaOrdinate.map((m) => (
            <div key={m.name}>
              <Progress value={m.totale} max={totaleModalitaFiltrata} color={m.color} label={m.name} right={`${euroPlain(m.totale)} · ${m.pct.toFixed(0)}%`} />
              <div className="flex" style={{ gap: 12, fontSize: 13, marginTop: 4 }}>
                {m.entrate > 0 && <span style={{ color: C.green }}>+{euroPlain(m.entrate)}</span>}
                {m.uscite > 0 && <span style={{ color: C.red }}>−{euroPlain(m.uscite)}</span>}
              </div>
            </div>
          ))}
        </ListGroup>
      )}

      {vista === "giorni" && giorni.map((day) => {
        const items = byDay[day];
        const dayTotal = items.reduce((x, t) => x + (t.tipo === "uscita" ? -Number(t.importo) : Number(t.importo)), 0);
        return (
          <div key={day} style={{ marginBottom: 14 }}>
            <div className="flex items-baseline justify-between" style={{ padding: "0 6px 6px" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{giornoLabel(day)}</span>
              <span style={{ fontSize: 14, fontWeight: 700, color: dayTotal >= 0 ? C.green : C.red }}>{euro(dayTotal)}</span>
            </div>
            <ListGroup>
              {items.map((t) => {
                const member = memberById[t.member_id];
                return (
                  <ListRow key={t.id} onClick={() => setEditing(t)} chevron={false}
                    icon={t.tipo === "uscita" ? ArrowDownRight : ArrowUpRight} color={t.tipo === "uscita" ? C.red : C.green}
                    title={t.voce}
                    subtitle={[member?.display_name, t.micro_categoria || t.macro_categoria].filter(Boolean).join(" · ")}
                    right={`${t.tipo === "uscita" ? "−" : "+"}${euroPlain(t.importo)}`} rightColor={t.tipo === "uscita" ? C.red : C.green}
                    rightSub={t.modalita || null} />
                );
              })}
            </ListGroup>
          </div>
        );
      })}

      {editing && (
        <TransactionModal
          workspace={workspace}
          existing={editing}
          zIndex={55}
          onClose={() => setEditing(null)}
          onSaved={handleEditDone}
          onDeleted={handleEditDone}
          readOnly={readOnly}
        />
      )}
    </Sheet>
  );
}
