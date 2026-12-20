import React, { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { Header, BottomNav, Card, SectionLabel, PillTabs, Sheet } from "../components/ui";
import OrbitaGiorno from "../components/OrbitaGiorno";
import Prossimi30 from "../components/Prossimi30";
import { chiaveCategoria } from "../lib/capacitaGiornaliera";
import { C } from "../theme";
import { Clock, Receipt, Baby, ChevronRight } from "lucide-react";

// Pagina SOLO per sviluppo (/anteprima): mostra i componenti del tema con dati finti,
// per controllare l'aspetto senza dover accedere. Non viene inclusa nella build di produzione.
// Dati finti per i prossimi 30 giorni: stipendio il 27, abbonamenti mensili, spesa di tutti i giorni.
const OGGI = new Date().toISOString().slice(0, 10);
const giorno = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const TX_FINTI = [
  ...[-150, -120, -90, -60, -30].map((n) => ({ tipo: "entrata", date: giorno(n).slice(0, 8) + "27", importo: 1800, macro_categoria: "Entrate", micro_categoria: "Stipendio", voce: "Stipendio" })),
  ...[-150, -120, -90, -60, -30].map((n, i) => ({ tipo: "uscita", date: giorno(n + 3), importo: i < 4 ? 12.99 : 13.99, voce: "Netflix", micro_categoria: "Streaming" })),
  ...[-150, -120, -90, -60, -30].map((n) => ({ tipo: "uscita", date: giorno(n + 8), importo: 21.96, voce: "Bolletta internet", micro_categoria: "Casa - Internet" })),
  ...Array.from({ length: 80 }, (_, i) => ({ tipo: "uscita", date: giorno(-i), importo: 18 + (i % 5) * 4, voce: "Spesa", micro_categoria: "Supermercato" })),
  { tipo: "entrata", date: giorno(-200), importo: 900, voce: "Saldo iniziale", micro_categoria: "Altro" },
];
const SCADENZE_FINTE = [{ titolo: "Rata condominio", importo: 146, data_scadenza: giorno(5), stato: "da_pagare" }];
const FISSE_FINTE = new Set([chiaveCategoria("Entrate", "Stipendio")]);

export default function Anteprima() {
  const [tab, setTab] = useState("mese");
  const [sheet, setSheet] = useState(false);
  const adesso = new Date(); adesso.setHours(10, 20);
  const impegni = [
    { ora: "08:00", oraFine: "14:00", titolo: "Turno 08:00–14:00", sotto: "Luca · Ospedale", colore: C.sky, Icon: Clock },
    { ora: "16:30", titolo: "Nuoto", sotto: "Leo", colore: C.orange, Icon: Baby },
    { ora: "", titolo: "Bolletta luce", sotto: "Giulia · 84,00 €", colore: C.amber, Icon: Receipt },
  ];
  return (
    <MemoryRouter initialEntries={["/app"]}>
      <div style={{ maxWidth: 420, margin: "0 auto", padding: "16px 16px 120px", color: C.text }}>
        <Header workspaceName="Casa Milazzo" unreadCount={3} onSearch={() => {}} onNotifications={() => {}} onWorkspaceClick={() => {}} />
        <div style={{ fontSize: 14, color: C.muted, fontWeight: 500 }}>Ciao Luca, oggi è</div>
        <h1 style={{ fontSize: 26, fontWeight: 700, margin: "2px 0 0" }}>Sabato 28 novembre</h1>
        <OrbitaGiorno impegni={impegni.filter((i) => i.ora)} adesso={adesso}
          capacita={{ perGiornoDaQui: 42.4, residuoMese: 127, pctSpeso: 0.62, giorniRimanenti: 3 }} onCentro={() => setSheet(true)} />
        <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 22, padding: 6 }}>
          {impegni.map((it, i) => (
            <button key={i} className="w-full flex items-center gap-3 text-left" style={{ minHeight: 56, padding: "8px 10px", borderRadius: 16, border: "none", background: "none" }}>
              <span style={{ width: 46, fontSize: 14, fontWeight: 700, color: it.ora ? C.text : C.muted }}>{it.ora || "Oggi"}</span>
              <span style={{ width: 34, height: 34, borderRadius: 9999, backgroundColor: `color-mix(in srgb, ${it.colore} 16%, transparent)`, display: "flex", alignItems: "center", justifyContent: "center" }}><it.Icon size={16} style={{ color: it.colore }} /></span>
              <span style={{ flex: 1 }}><span className="block" style={{ fontSize: 15, fontWeight: 600 }}>{it.titolo}</span><span className="block" style={{ fontSize: 13, color: C.muted }}>{it.sotto}</span></span>
              <ChevronRight size={16} style={{ color: C.muted }} />
            </button>
          ))}
        </div>
        <div style={{ height: 20 }} />
        <Prossimi30 workspaceId="anteprima" tx={TX_FINTI} scadenze={SCADENZE_FINTE} fisse={FISSE_FINTE} oggi={OGGI} />
        <SectionLabel color={C.green}>Uno sguardo d'insieme</SectionLabel>
        <PillTabs value={tab} onChange={setTab} options={[{ key: "mese", label: "Questo mese" }, { key: "sempre", label: "Da sempre" }]} />
        <Card eyebrow="Saldo del mese"><div className="display" style={{ fontSize: 24, fontWeight: 700, color: C.green }}>+ 1.284 €</div></Card>
      </div>
      <BottomNav moduli={{ finanza: true, figli: true }} onAdd={() => setSheet(true)} />
      {sheet && <Sheet title="Cosa vuoi aggiungere?" onClose={() => setSheet(false)}><div style={{ height: 160, color: C.muted }}>Contenuto del pannello</div></Sheet>}
    </MemoryRouter>
  );
}
