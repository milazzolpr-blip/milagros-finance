import React, { useState } from "react";
import { Home, CalendarDays, Wallet, Receipt, Clock, Baby, ListChecks, Plus } from "lucide-react";
import { C, tint } from "../theme";
import { Button, Toggle } from "./ds";

function buildSteps(moduli, nomeFigli) {
  const steps = [
    { Icon: Home, colore: C.purple, titolo: "La vostra giornata", testo: "In Home il quadrante mostra le 24 ore: gli archi sono turni e impegni, il puntino è adesso. Al centro, quanto potete spendere al giorno fino a fine mese." },
    { Icon: Plus, colore: C.purple, titolo: "Il + al centro", testo: "Tocca il + in basso per aggiungere qualunque cosa. Tienilo premuto per registrare subito una spesa." },
    { Icon: CalendarDays, colore: C.violet, titolo: "Calendario", testo: "Tutto quello che pianificate, di ogni sezione, in un solo posto. Può anche sincronizzarsi con Google Calendar." },
  ];
  if (moduli.finanza !== false) steps.push({ Icon: Wallet, colore: C.green, titolo: "Finanza", testo: "Saldo da sempre e del mese, budget per categoria con avvisi, riepilogo di fine mese da guardare insieme." });
  if (moduli.scadenzePagamenti !== false) steps.push({ Icon: Receipt, colore: C.amber, titolo: "Scadenze", testo: "Bollette e rate con promemoria. Quando le segnate pagate, la spesa va in Finanza e, se si ripetono, viene creata la prossima." });
  if (moduli.turni) steps.push({ Icon: Clock, colore: C.sky, titolo: "Turni", testo: "Turni e ferie anche su più giorni; salvate quelli ricorrenti per inserirli in un tocco." });
  if (moduli.figli) steps.push({ Icon: Baby, colore: C.orange, titolo: nomeFigli || "Figli", testo: "Visite, sport e uscite: chi accompagna, chi riprende, dove." });
  if (moduli.liste) steps.push({ Icon: ListChecks, colore: C.fuchsia, titolo: "Liste", testo: "Spesa e cose da fare condivise. Quando spuntate l'ultima voce, l'app propone di registrare la spesa." });
  return steps;
}

export default function OnboardingTour({ moduli, nomeFigli, onFinish }) {
  const steps = buildSteps(moduli, nomeFigli);
  const [i, setI] = useState(0);
  const [nonMostrare, setNonMostrare] = useState(true);
  const step = steps[i];
  const ultimo = i === steps.length - 1;

  const chiudi = () => onFinish(nonMostrare);

  return (
    <div className="fam-backdrop" style={{ position: "fixed", inset: 0, backgroundColor: "rgba(8,6,30,0.8)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-label={step.titolo} className="fam-sheet"
        style={{ width: "100%", maxWidth: 380, backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 28, padding: 24, textAlign: "center" }}>
        <div className="flex justify-between items-center" style={{ marginBottom: 4 }}>
          <span style={{ fontSize: 13, color: C.muted, fontWeight: 600 }}>{i + 1} di {steps.length}</span>
          <Button size="sm" variant="ghost" onClick={chiudi}>Salta</Button>
        </div>
        <div style={{ width: 72, height: 72, borderRadius: 9999, backgroundColor: tint(step.colore, 0.16), boxShadow: `0 0 0 8px ${tint(step.colore, 0.07)}`, display: "flex", alignItems: "center", justifyContent: "center", margin: "12px auto 18px" }}>
          <step.Icon size={32} style={{ color: step.colore }} />
        </div>
        <h2 style={{ fontSize: 21, fontWeight: 700, margin: "0 0 10px" }}>{step.titolo}</h2>
        <p style={{ fontSize: 15, color: C.muted, lineHeight: 1.55, margin: "0 0 20px" }}>{step.testo}</p>

        <div className="flex items-center justify-center" style={{ gap: 6, marginBottom: 20 }}>
          {steps.map((_, idx) => (
            <span key={idx} style={{ width: idx === i ? 20 : 7, height: 7, borderRadius: 9999, backgroundColor: idx === i ? step.colore : C.border, transition: "width 0.2s" }} />
          ))}
        </div>

        <div className="flex" style={{ gap: 8 }}>
          {i > 0 && <Button full onClick={() => setI(i - 1)}>Indietro</Button>}
          <Button full variant="primary" onClick={() => (ultimo ? chiudi() : setI(i + 1))}>{ultimo ? "Iniziamo" : "Avanti"}</Button>
        </div>

        <div style={{ marginTop: 6 }}>
          <Toggle checked={nonMostrare} onChange={setNonMostrare} label="Non mostrare più" hint="Puoi rivederlo da Impostazioni" />
        </div>
      </div>
    </div>
  );
}
