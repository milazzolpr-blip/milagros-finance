import React, { useEffect, useState } from "react";
import { Home, Ticket, Wallet, CalendarDays, Receipt, ListChecks, Baby, Briefcase, Check, Tags, Sparkles } from "lucide-react";
import { C, tint } from "../theme";
import { Field, TextInput, Chips, Button, Notice, ListGroup, ListRow, Hint } from "./ds";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";

const SCOPI = [
  { key: "famiglia", label: "Famiglia" },
  { key: "coppia", label: "Coppia" },
  { key: "coinquilini", label: "Coinquilini" },
  { key: "altro", label: "Altro" },
];

// Le sezioni che si possono accendere o spegnere (poi si cambiano quando si vuole, da Impostazioni).
const SEZIONI = [
  { key: "finanza", label: "Soldi", desc: "Spese, entrate, budget, risparmi e 730", icon: Wallet, colore: C.green, base: true },
  { key: "calendario", label: "Calendario", desc: "Appuntamenti di tutta la casa", icon: CalendarDays, colore: C.sky, base: true },
  { key: "scadenzePagamenti", label: "Scadenze", desc: "Bollette, rate e promemoria", icon: Receipt, colore: C.amber, base: true },
  { key: "liste", label: "Liste", desc: "Spesa e cose da fare, condivise", icon: ListChecks, colore: C.fuchsia, base: true },
  { key: "figli", label: "Figli e animali", desc: "Visite, sport, chi accompagna e chi riprende", icon: Baby, colore: C.orange, base: false },
  { key: "turni", label: "Turni di lavoro", desc: "Orari e turni di chi lavora a turni", icon: Briefcase, colore: C.violet, base: false },
];

const GRUPPI_PRONTI = ["Casa", "Spesa", "Trasporti", "Salute", "Figli", "Tempo libero", "Personali", "Animali", "Tasse", "Entrate"];

/** Primo avvio: si crea la propria casa (in tre passi) oppure si entra in quella di qualcuno con un codice. */
export default function OnboardingScreen({ createWorkspace, reload, switchWorkspace }) {
  const { user } = useAuth();
  const [mode, setMode] = useState(null); // null | "crea" | "invito"
  const [passo, setPasso] = useState(1);
  const [nome, setNome] = useState("");
  const [nomeUtente, setNomeUtente] = useState("");
  const [scopo, setScopo] = useState("famiglia");
  const [sezioni, setSezioni] = useState(() => Object.fromEntries(SEZIONI.map((s) => [s.key, s.base])));
  const [categoriePronte, setCategoriePronte] = useState(true);
  const [codice, setCodice] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Il nome dato alla registrazione, come proposta.
  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle()
      .then(({ data }) => { if (data?.full_name) setNomeUtente((n) => n || data.full_name.split(" ")[0]); });
  }, [user]);

  const handleCreate = async () => {
    if (!nome.trim()) return;
    setSaving(true);
    setError("");
    try {
      await createWorkspace(nome.trim(), scopo, {
        nomeUtente: nomeUtente.trim(),
        moduli: { ...sezioni, luoghi: false, tasks: false },
        categorie: categoriePronte,
      });
    } catch (e) {
      setError(e.message);
    }
    setSaving(false);
  };

  const handleRedeem = async () => {
    if (!codice.trim()) return;
    setSaving(true);
    setError("");
    const { data, error: rpcError } = await supabase.rpc("redeem_invite", { invite_code: codice.trim().toUpperCase() });
    setSaving(false);
    if (rpcError) {
      setError(rpcError.message.replace(/^.*: /, ""));
      return;
    }
    await reload();
    if (data?.workspace_id) switchWorkspace(data.workspace_id);
  };

  const scatola = { backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 26, padding: 20 };
  const indietro = () => { setError(""); if (mode === "crea" && passo > 1) setPasso(passo - 1); else { setMode(null); setPasso(1); } };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 16px" }}>
      <div style={{ width: "100%", maxWidth: 400 }}>
        <div style={{ textAlign: "center", marginBottom: 22 }}>
          <img src="/icon-192.png" alt="" style={{ width: 72, height: 72, borderRadius: 22, margin: "0 auto 14px", display: "block" }} />
          <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>
            {mode !== "crea" ? "Benvenuti" : passo === 1 ? "La vostra casa" : passo === 2 ? "Cosa vi serve" : "Le categorie"}
          </h1>
          <p style={{ color: C.muted, fontSize: 15, marginTop: 6, lineHeight: 1.45 }}>
            {mode !== "crea" ? "Per iniziare create la vostra casa, oppure entrate in quella di qualcuno con un codice."
              : passo === 1 ? "Un nome per ritrovarla e il tuo, per gli altri membri."
              : passo === 2 ? "Accendete solo quello che userete: il resto si aggiunge quando volete."
              : "Per classificare spese ed entrate. Si possono cambiare in ogni momento."}
          </p>
          {mode === "crea" && (
            <div className="flex justify-center" style={{ gap: 6, marginTop: 12 }} aria-label={`Passo ${passo} di 3`}>
              {[1, 2, 3].map((n) => <span key={n} style={{ width: n === passo ? 22 : 8, height: 8, borderRadius: 9999, backgroundColor: n <= passo ? C.purple : C.border, transition: "width 0.25s ease" }} />)}
            </div>
          )}
        </div>

        {mode === null && (
          <ListGroup>
            <ListRow icon={Home} color={C.purple} title="Crea la vostra casa" subtitle="In tre passi, con categorie pronte" onClick={() => setMode("crea")} />
            <ListRow icon={Ticket} color={C.green} title="Ho un codice invito" subtitle="Qualcuno vi ha invitato nella sua casa" onClick={() => setMode("invito")} />
          </ListGroup>
        )}

        {mode === "crea" && passo === 1 && (
          <div style={scatola}>
            <Field label="Nome della casa">
              <TextInput value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Famiglia Rossi, Casa al mare…" autoFocus />
            </Field>
            <Field label="Il tuo nome" hint="come ti vedranno gli altri">
              <TextInput value={nomeUtente} onChange={(e) => setNomeUtente(e.target.value)} placeholder="Anna" autoComplete="given-name" />
            </Field>
            <Field label="Chi siete">
              <Chips value={scopo} onChange={(k) => k && setScopo(k)} options={SCOPI.map((x) => ({ key: x.key, label: x.label }))} />
            </Field>
            <Button variant="primary" full onClick={() => setPasso(2)} disabled={!nome.trim()}>Avanti</Button>
          </div>
        )}

        {mode === "crea" && passo === 2 && (
          <div style={scatola}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
              {SEZIONI.map((s) => {
                const on = !!sezioni[s.key];
                return (
                  <button key={s.key} type="button" role="switch" aria-checked={on} onClick={() => setSezioni((x) => ({ ...x, [s.key]: !x[s.key] }))}
                    className="flex items-center text-left" style={{ gap: 12, padding: 12, borderRadius: 18, border: `1.5px solid ${on ? tint(s.colore, 0.6) : C.border}`, backgroundColor: on ? tint(s.colore, 0.1) : "transparent", color: C.text }}>
                    <span style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: tint(s.colore, 0.18), display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <s.icon size={20} style={{ color: s.colore }} />
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="block" style={{ fontSize: 15, fontWeight: 700 }}>{s.label}</span>
                      <span className="block" style={{ fontSize: 13, color: C.muted }}>{s.desc}</span>
                    </span>
                    <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 9999, border: `2px solid ${on ? s.colore : C.border}`, backgroundColor: on ? s.colore : "transparent", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {on && <Check size={14} color={C.onFill} strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <Button variant="primary" full onClick={() => setPasso(3)} disabled={!Object.values(sezioni).some(Boolean)}>Avanti</Button>
          </div>
        )}

        {mode === "crea" && passo === 3 && (
          <div style={scatola}>
            <ListGroup style={{ marginBottom: 12 }}>
              <ListRow icon={Sparkles} color={C.green} title="Categorie pronte" subtitle="Consigliato: 45 voci pensate per una famiglia italiana"
                right={categoriePronte ? <Check size={20} style={{ color: C.green }} /> : null} onClick={() => setCategoriePronte(true)} chevron={false} />
              <ListRow icon={Tags} color={C.muted} title="Parto da zero" subtitle="Le creo io, man mano"
                right={!categoriePronte ? <Check size={20} style={{ color: C.green }} /> : null} onClick={() => setCategoriePronte(false)} chevron={false} />
            </ListGroup>
            {categoriePronte && (
              <Hint style={{ marginBottom: 14, lineHeight: 1.6 }}>
                {GRUPPI_PRONTI.join(" · ")}. Stipendio, pensione e assegno unico contano già come entrate fisse.
              </Hint>
            )}
            {error && <Notice tone="danger">{error}</Notice>}
            <Button variant="primary" full onClick={handleCreate} loading={saving}>Crea la casa</Button>
          </div>
        )}

        {mode === "invito" && (
          <div style={scatola}>
            <Field label="Codice invito" hint="te lo manda chi ti invita">
              <TextInput value={codice} onChange={(e) => setCodice(e.target.value.toUpperCase())} placeholder="ABC123" autoFocus autoCapitalize="characters"
                style={{ letterSpacing: "0.2em", textAlign: "center", fontSize: 22, fontWeight: 800 }} />
            </Field>
            {error && <Notice tone="danger">{error}</Notice>}
            <Button variant="success" full onClick={handleRedeem} disabled={!codice.trim()} loading={saving}>Entra</Button>
          </div>
        )}

        {mode !== null && <Button variant="ghost" full onClick={indietro} style={{ marginTop: 8 }}>Indietro</Button>}
      </div>
    </div>
  );
}
