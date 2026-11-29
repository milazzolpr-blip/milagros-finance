import React, { useState } from "react";
import { Home, Ticket } from "lucide-react";
import { C } from "../theme";
import { Field, TextInput, Chips, Button, Notice, ListGroup, ListRow } from "./ds";
import { supabase } from "../lib/supabase";

const SCOPI = [
  { key: "famiglia", label: "Famiglia" },
  { key: "business", label: "Attività / lavoro" },
  { key: "gruppo", label: "Gruppo" },
  { key: "altro", label: "Altro" },
];

export default function OnboardingScreen({ createWorkspace, reload, switchWorkspace }) {
  const [mode, setMode] = useState(null); // null | "crea" | "invito"
  const [nome, setNome] = useState("");
  const [scopo, setScopo] = useState("famiglia");
  const [codice, setCodice] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleCreate = async () => {
    if (!nome.trim()) return;
    setSaving(true);
    setError("");
    try {
      await createWorkspace(nome.trim(), scopo);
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

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 16px" }}>
      <div style={{ width: "100%", maxWidth: 380 }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <img src="/icon-192.png" alt="" style={{ width: 72, height: 72, borderRadius: 22, margin: "0 auto 14px", display: "block" }} />
          <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>Benvenuti</h1>
          <p style={{ color: C.muted, fontSize: 15, marginTop: 6, lineHeight: 1.45 }}>Per iniziare create la vostra casa, oppure entrate in quella di qualcuno con un codice.</p>
        </div>

        {mode === null && (
          <ListGroup>
            <ListRow icon={Home} color={C.purple} title="Crea la vostra casa" subtitle="Famiglia, attività o quello che vuoi" onClick={() => setMode("crea")} />
            <ListRow icon={Ticket} color={C.green} title="Ho un codice invito" subtitle="Qualcuno vi ha invitato nella sua casa" onClick={() => setMode("invito")} />
          </ListGroup>
        )}

        {mode === "crea" && (
          <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 26, padding: 20 }}>
            <Field label="Nome">
              <TextInput value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Famiglia Rossi" autoFocus />
            </Field>
            <Field label="Per cosa">
              <Chips value={scopo} onChange={(k) => k && setScopo(k)} options={SCOPI.map((x) => ({ key: x.key, label: x.label }))} />
            </Field>
            {error && <Notice tone="danger">{error}</Notice>}
            <Button variant="primary" full onClick={handleCreate} disabled={!nome.trim()} loading={saving}>Crea la casa</Button>
            <Button variant="ghost" full onClick={() => { setMode(null); setError(""); }} style={{ marginTop: 6 }}>Indietro</Button>
          </div>
        )}

        {mode === "invito" && (
          <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 26, padding: 20 }}>
            <Field label="Codice invito" hint="te lo manda chi ti invita">
              <TextInput value={codice} onChange={(e) => setCodice(e.target.value.toUpperCase())} placeholder="ABC123" autoFocus autoCapitalize="characters"
                style={{ letterSpacing: "0.2em", textAlign: "center", fontSize: 22, fontWeight: 800 }} />
            </Field>
            {error && <Notice tone="danger">{error}</Notice>}
            <Button variant="success" full onClick={handleRedeem} disabled={!codice.trim()} loading={saving}>Entra</Button>
            <Button variant="ghost" full onClick={() => { setMode(null); setError(""); }} style={{ marginTop: 6 }}>Indietro</Button>
          </div>
        )}
      </div>
    </div>
  );
}
