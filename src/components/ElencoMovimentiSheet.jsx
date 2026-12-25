import React, { useState } from "react";
import { C } from "../theme";
import { Sheet } from "./ui";
import { ListGroup, ListRow, Importo, EmptyState } from "./ds";
import { dataBreve } from "../lib/date";
import RigaTransazione from "./RigaTransazione";
import TransactionModal from "./TransactionModal";
import { Receipt } from "lucide-react";

const PAGINA = 40;

/**
 * I movimenti dietro un numero (una categoria, una persona, un metodo di pagamento).
 * movimenti: già filtrati, dal più recente. tipo: "uscita" mostra il totale come spesa.
 */
export default function ElencoMovimentiSheet({ workspace, titolo, sottotitolo, movimenti, colore = C.red, readOnly, onClose, onCambiata }) {
  const [quanti, setQuanti] = useState(PAGINA);
  const [editing, setEditing] = useState(null);
  const uscite = movimenti.filter((t) => t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0);
  const entrate = movimenti.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0);
  const fatto = () => { setEditing(null); onCambiata?.(); };

  return (
    <Sheet onClose={onClose} title={titolo}>
      <div style={{ marginBottom: 14 }}>
        {uscite === 0 && entrate > 0
          ? <Importo valore={entrate} size={30} color={C.green} />
          : <Importo valore={-uscite} size={30} color={uscite ? colore : C.text} />}
        <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
          {movimenti.length} {movimenti.length === 1 ? "movimento" : "movimenti"}{sottotitolo ? ` · ${sottotitolo}` : ""}
          {entrate > 0 && uscite > 0 && <> · <span style={{ color: C.green, fontWeight: 700 }}>entrate +{entrate.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €</span></>}
        </div>
      </div>
      {movimenti.length === 0 ? (
        <EmptyState icon={Receipt} color={C.muted} title="Nessun movimento" text="Non c'è niente in questo periodo." />
      ) : (
        <ListGroup>
          {movimenti.slice(0, quanti).map((t) => (
            <RigaTransazione key={t.id} t={t} onApri={setEditing} readOnly={readOnly} onCambiata={onCambiata}
              subtitle={t.micro_categoria || t.macro_categoria || "Senza categoria"} rightSub={dataBreve(t.date)} />
          ))}
          {movimenti.length > quanti && (
            <ListRow title={`Mostra altri ${Math.min(PAGINA, movimenti.length - quanti)}`} onClick={() => setQuanti((q) => q + PAGINA)} style={{ color: C.purple }} />
          )}
        </ListGroup>
      )}
      {editing && (
        <TransactionModal workspace={workspace} existing={editing} zIndex={55} onClose={() => setEditing(null)} onSaved={fatto} onDeleted={fatto} readOnly={readOnly} />
      )}
    </Sheet>
  );
}
