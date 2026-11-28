import React from "react";
import { Wallet, Receipt, Clock, CalendarPlus, Baby, ListPlus } from "lucide-react";
import { C, tint } from "../theme";
import { Sheet } from "./ui";

export default function AddMenuSheet({ moduli, onClose, onSelect }) {
  const opzioni = [
    { key: "transazione", label: "Spesa o entrata", desc: "Registra un movimento in Finanza", Icon: Wallet, color: C.green, visibile: moduli?.finanza !== false },
    { key: "scadenza", label: "Scadenza", desc: "Bolletta o rata con promemoria", Icon: Receipt, color: C.amber, visibile: moduli?.scadenzePagamenti !== false },
    { key: "turno", label: "Turno", desc: "Lavoro o ferie, anche più giorni", Icon: Clock, color: C.sky, visibile: moduli?.turni },
    { key: "evento", label: "Appuntamento", desc: "Un impegno in calendario", Icon: CalendarPlus, color: C.violet, visibile: moduli?.calendario !== false },
    { key: "figlio", label: "Attività", desc: "Visita, sport, uscita dei figli", Icon: Baby, color: C.orange, visibile: moduli?.figli },
    { key: "lista", label: "Alla lista", desc: "Aggiungi a una lista", Icon: ListPlus, color: C.fuchsia, visibile: moduli?.liste },
  ].filter((o) => o.visibile);

  return (
    <Sheet onClose={onClose} title="Cosa vuoi aggiungere?">
      <div className="grid grid-cols-2" style={{ gap: 10 }}>
        {opzioni.map((o, i) => {
          const principale = i === 0 && opzioni.length % 2 === 1; // la prima occupa tutta la riga se sono dispari
          return (
            <button key={o.key} onClick={() => onSelect(o.key)} className="text-left"
              style={{ gridColumn: principale ? "span 2" : undefined, minHeight: principale ? 84 : 112, display: "flex", flexDirection: principale ? "row" : "column", alignItems: principale ? "center" : "flex-start", gap: 10,
                backgroundColor: tint(o.color, 0.12), border: `1.5px solid ${tint(o.color, 0.35)}`, borderRadius: 22, padding: 16 }}>
              <span style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: tint(o.color, 0.22), display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <o.Icon size={22} style={{ color: o.color }} />
              </span>
              <span>
                <span className="block" style={{ fontSize: 16, fontWeight: 700, color: C.text }}>{o.label}</span>
                <span className="block" style={{ fontSize: 13, color: C.muted, marginTop: 2, lineHeight: 1.35 }}>{o.desc}</span>
              </span>
            </button>
          );
        })}
      </div>
      {moduli?.finanza !== false && (
        <div style={{ fontSize: 13, color: C.muted, textAlign: "center", marginTop: 14 }}>
          Suggerimento: tieni premuto il + per aprire subito una nuova spesa.
        </div>
      )}
    </Sheet>
  );
}
