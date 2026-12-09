import React, { useState } from "react";
import { Lock, Eye, EyeOff, KeyRound } from "lucide-react";
import { C } from "../theme";
import { Field, TextInput, Button, Notice, IconBubble } from "./ds";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";

/** Dopo il link "password dimenticata": si sceglie la nuova password, poi si entra nell'app. */
export default function NuovaPasswordScreen() {
  const { fineRecupero } = useAuth();
  const [password, setPassword] = useState("");
  const [ripeti, setRipeti] = useState("");
  const [mostra, setMostra] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fatto, setFatto] = useState(false);

  const valida = password.length >= 8 && password === ripeti;
  const salva = async (e) => {
    e.preventDefault();
    if (!valida) return;
    setSaving(true);
    setError("");
    const { error: err } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (err) { setError(/weak|pwned|should be/i.test(err.message) ? "Questa password è troppo semplice: scegline una più lunga o meno comune." : err.message); return; }
    setFatto(true);
    setTimeout(fineRecupero, 1200);
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 16px" }}>
      <form onSubmit={salva} style={{ width: "100%", maxWidth: 380 }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}><IconBubble icon={KeyRound} color={C.purple} size={60} /></div>
          <h1 style={{ fontSize: 26, fontWeight: 700, margin: 0 }}>Scegli la nuova password</h1>
          <p style={{ color: C.muted, fontSize: 15, marginTop: 6 }}>Almeno 8 caratteri. Poi entri direttamente.</p>
        </div>
        <div style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 26, padding: 20 }}>
          <Field label="Nuova password">
            <div style={{ position: "relative" }}>
              <TextInput icon={Lock} type={mostra ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" autoFocus style={{ paddingRight: 52 }} />
              <button type="button" onClick={() => setMostra((v) => !v)} aria-label={mostra ? "Nascondi password" : "Mostra password"}
                style={{ position: "absolute", right: 4, top: 3, width: 44, height: 44, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {mostra ? <EyeOff size={18} style={{ color: C.muted }} /> : <Eye size={18} style={{ color: C.muted }} />}
              </button>
            </div>
          </Field>
          <Field label="Ripetila" hint={ripeti && ripeti !== password ? "non coincidono" : undefined}>
            <TextInput icon={Lock} type={mostra ? "text" : "password"} value={ripeti} onChange={(e) => setRipeti(e.target.value)} autoComplete="new-password" />
          </Field>
          {error && <Notice tone="danger">{error}</Notice>}
          {fatto && <Notice tone="ok">Password cambiata. Ti porto nell'app…</Notice>}
          <Button type="submit" variant="primary" full loading={saving} disabled={!valida || fatto}>Salva la password</Button>
        </div>
      </form>
    </div>
  );
}
