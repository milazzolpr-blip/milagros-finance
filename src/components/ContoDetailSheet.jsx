import React, { useEffect, useState } from "react";
import { ArrowUpRight, ArrowDownRight, Pencil, Trash2 } from "lucide-react";
import { C, euroPlain, todayLocal } from "../theme";
import { Sheet } from "./ui";
import { Field, TextInput, AmountInput, Segmented, Button, Notice, Hint, Progress, ListGroup, ListRow, SkeletonList, SwipeRow } from "./ds";
import { dataBreve } from "../lib/date";
import { supabase } from "../lib/supabase";
import { useToast } from "../contexts/ToastContext";
import { deleteWithUndo, segnalaDatiCambiati, EVENTO_DATI_CAMBIATI } from "../lib/deleteWithUndo";
import ContoFormSheet from "./ContoFormSheet";
import { festeggia } from "../lib/festa";
import MovimentoDepositoSheet from "./MovimentoDepositoSheet";

export default function ContoDetailSheet({ conto: contoIniziale, workspace, onClose, onChanged, readOnly }) {
  const [conto, setConto] = useState(contoIniziale);
  const [modificaConto, setModificaConto] = useState(false);
  const [modificaMov, setModificaMov] = useState(null);
  const showToast = useToast();
  const [movimenti, setMovimenti] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tipo, setTipo] = useState("deposito");
  const [importo, setImporto] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = React.useCallback(() => {
    setLoading(true);
    supabase.from("deposito_movimenti").select("*").eq("conto_id", conto.id).order("date", { ascending: false }).then(({ data }) => {
      setMovimenti(data || []);
      setLoading(false);
    });
  }, [conto.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    window.addEventListener(EVENTO_DATI_CAMBIATI, load);
    return () => window.removeEventListener(EVENTO_DATI_CAMBIATI, load);
  }, [load]);

  const eliminaMov = async (m) => {
    const { error: e } = await deleteWithUndo({ table: "deposito_movimenti", id: m.id, showToast, messaggio: "Movimento eliminato" });
    if (e) { showToast("Eliminazione non riuscita: " + e.message, "error"); return; }
    segnalaDatiCambiati();
    onChanged?.();
  };

  const saldo = movimenti.reduce((s, m) => s + (m.tipo === "deposito" ? Number(m.importo) : -Number(m.importo)), 0);

  const handleAdd = async () => {
    const val = parseFloat(String(importo).replace(",", "."));
    if (!val || val <= 0) return;
    setSaving(true);
    setError("");
    const { error: insertError } = await supabase.from("deposito_movimenti").insert({
      conto_id: conto.id,
      importo: val,
      tipo,
      note: note || null,
      date: todayLocal(),
    });
    setSaving(false);
    if (insertError) { setError(insertError.message); return; }
    const obiettivo = conto.target_amount ? Number(conto.target_amount) : null;
    if (tipo === "deposito" && obiettivo && saldo < obiettivo && saldo + val >= obiettivo) {
      festeggia();
      showToast(`Obiettivo "${conto.nome}" raggiunto!`);
    } else {
      showToast(tipo === "deposito" ? "Deposito registrato" : "Prelievo registrato");
    }
    setImporto(""); setNote("");
    load();
    onChanged?.();
  };

  const target = conto.target_amount ? Number(conto.target_amount) : null;
  const manca = target != null ? Math.max(0, target - saldo) : null;

  return (
    <Sheet onClose={onClose} title={`${conto.icona || "🐷"} ${conto.nome}`} zIndex={55}
      right={!readOnly && <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setModificaConto(true)} aria-label="Modifica obiettivo">Modifica</Button>}>
      {conto.descrizione && <Hint style={{ marginBottom: 12 }}>{conto.descrizione}</Hint>}

      <div style={{ backgroundColor: C.panel2, border: `1px solid ${C.border}`, borderRadius: 22, padding: 18, marginBottom: 18 }}>
        <div style={{ fontSize: 14, color: C.muted, fontWeight: 600 }}>Messi da parte</div>
        <div className="display" style={{ fontSize: 32, fontWeight: 700, color: C.green, margin: "4px 0 10px" }}>{euroPlain(saldo)}</div>
        {target != null && (
          <>
            <Progress value={saldo} max={target} color={C.green} height={10} />
            <div className="flex justify-between" style={{ fontSize: 13, color: C.muted, marginTop: 8, gap: 8 }}>
              <span>{manca === 0 ? "Obiettivo raggiunto" : `Mancano ${euroPlain(manca)}`}</span>
              <span>su {euroPlain(target)}{conto.target_date ? ` · entro ${dataBreve(conto.target_date)}` : ""}</span>
            </div>
          </>
        )}
      </div>

      {!readOnly && (
        <>
          <Segmented value={tipo} onChange={setTipo} options={[
            { key: "deposito", label: "Metti da parte", icon: ArrowUpRight, color: C.green },
            { key: "prelievo", label: "Prendi", icon: ArrowDownRight, color: C.red },
          ]} />
          <AmountInput value={importo} onChange={setImporto} tono={tipo === "deposito" ? "entrata" : "uscita"} />
          <Field label="Nota" hint="facoltativo">
            <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder={tipo === "deposito" ? "Tredicesima" : "Acconto hotel"} />
          </Field>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button variant="primary" full onClick={handleAdd} loading={saving} disabled={!(parseFloat(String(importo).replace(",", ".")) > 0)} style={{ marginBottom: 20 }}>
            {tipo === "deposito" ? "Metti da parte" : "Registra il prelievo"}
          </Button>
        </>
      )}

      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>Movimenti</div>
      {loading && <SkeletonList righe={3} />}
      {!loading && movimenti.length === 0 && <Hint>Nessun movimento ancora.</Hint>}
      {movimenti.length > 0 && (
        <ListGroup>
          {movimenti.map((m) => (
            <SwipeRow key={m.id} disabled={readOnly} azioni={[
              { label: "Modifica", icon: Pencil, color: C.sky, onClick: () => setModificaMov(m) },
              { label: "Elimina", icon: Trash2, color: C.red, onClick: () => eliminaMov(m) },
            ]}>
              <ListRow icon={m.tipo === "deposito" ? ArrowUpRight : ArrowDownRight} color={m.tipo === "deposito" ? C.green : C.red}
                onClick={readOnly ? undefined : () => setModificaMov(m)} chevron={false}
                title={m.note || (m.tipo === "deposito" ? "Messo da parte" : "Prelievo")} subtitle={dataBreve(m.date)}
                right={`${m.tipo === "deposito" ? "+" : "−"}${euroPlain(m.importo)}`} rightColor={m.tipo === "deposito" ? C.green : C.red} />
            </SwipeRow>
          ))}
        </ListGroup>
      )}
      {movimenti.length > 0 && !readOnly && <Hint style={{ marginTop: 8 }}>Tocca un movimento per correggerlo, o scorrilo a sinistra.</Hint>}

      {modificaConto && (
        <ContoFormSheet workspace={workspace} existing={conto} zIndex={60} onClose={() => setModificaConto(false)}
          onSaved={(c) => { setConto(c); setModificaConto(false); onChanged?.(); }}
          onDeleted={() => { setModificaConto(false); onChanged?.(); onClose(); }} />
      )}
      {modificaMov && (
        <MovimentoDepositoSheet movimento={modificaMov} onClose={() => setModificaMov(null)}
          onChanged={() => { setModificaMov(null); load(); onChanged?.(); }} />
      )}
    </Sheet>
  );
}
