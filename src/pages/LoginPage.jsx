import React, { useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { C } from "../theme";
import { supabase } from "../lib/supabase";
import { Field, TextInput, Button, Notice } from "../components/ds";
import { Mail, Lock, User, Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
  const { signIn, signUp, session } = useAuth();
  const [mode, setMode] = useState("login"); // "login" | "signup" | "reset"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [mostraPassword, setMostraPassword] = useState(false);

  if (session) return <Navigate to="/app" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);

    if (mode === "reset") {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + "/login",
      });
      setLoading(false);
      if (resetError) setError(resetError.message);
      else setInfo("Email inviata: apri il link che trovi nella posta (guarda anche nello spam).");
      return;
    }

    const { data, error: authError } =
      mode === "login" ? await signIn(email, password) : await signUp(email, password, fullName);
    setLoading(false);
    if (authError) { setError(authError.message); return; }
    // Registrazione con conferma dell'email: niente sessione finché non si apre il link.
    if (mode === "signup" && !data?.session) {
      setMode("login");
      setPassword("");
      setInfo(`Ti abbiamo mandato un'email a ${email}: apri il link per confermare l'indirizzo, poi accedi qui (guarda anche nello spam).`);
    }
  };

  const titolo = mode === "login" ? "Bentornati" : mode === "signup" ? "Crea il tuo account" : "Reimposta la password";
  const sottotitolo = mode === "login" ? "Accedi per vedere la giornata e i conti di casa" : mode === "signup" ? "Poi potrai creare la tua casa o entrare con un codice invito" : "Ti mandiamo un link per sceglierne una nuova";
  const cambia = (m) => { setMode(m); setError(""); setInfo(""); };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 16px" }}>
      <div style={{ width: "100%", maxWidth: 380 }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          {/* Il marchio Quadra: la casa fatta di tessere, e il nome */}
          <img src="/icon-512.png" alt="" style={{ width: 96, height: 96, borderRadius: 26, display: "block", margin: "0 auto 10px", boxShadow: "0 0 0 1px color-mix(in srgb, var(--text-c) 12%, transparent), 0 14px 36px rgba(5, 3, 22, 0.45)" }} />
          <div className="display" style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", color: C.muted, marginBottom: 18 }}>quadra</div>
          <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>{titolo}</h1>
          <p style={{ color: C.muted, fontSize: 15, margin: "6px auto 0", maxWidth: 300, lineHeight: 1.45 }}>{sottotitolo}</p>
        </div>

        <form onSubmit={handleSubmit} style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 26, padding: 20 }}>
          {mode === "signup" && (
            <Field label="Nome">
              <TextInput icon={User} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Mario Rossi" required autoComplete="name" />
            </Field>
          )}
          <Field label="Email">
            <TextInput icon={Mail} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@email.it" required autoComplete="email" inputMode="email" />
          </Field>
          {mode !== "reset" && (
            <Field label="Password" hint={mode === "signup" ? "almeno 8 caratteri" : undefined}>
              <div style={{ position: "relative" }}>
                <TextInput icon={Lock} type={mostraPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                  required minLength={mode === "signup" ? 8 : 6} autoComplete={mode === "login" ? "current-password" : "new-password"} style={{ paddingRight: 52 }} />
                <button type="button" onClick={() => setMostraPassword((v) => !v)} aria-label={mostraPassword ? "Nascondi password" : "Mostra password"}
                  style={{ position: "absolute", right: 4, top: 3, width: 44, height: 44, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {mostraPassword ? <EyeOff size={18} style={{ color: C.muted }} /> : <Eye size={18} style={{ color: C.muted }} />}
                </button>
              </div>
            </Field>
          )}

          {error && <Notice tone="danger">{traduciErrore(error)}</Notice>}
          {info && <Notice tone="ok">{info}</Notice>}

          <Button type="submit" variant="primary" full loading={loading}>
            {mode === "login" ? "Accedi" : mode === "signup" ? "Crea account" : "Invia il link"}
          </Button>

          {mode === "login" && (
            <Button variant="ghost" full onClick={() => cambia("reset")} style={{ marginTop: 6 }}>Password dimenticata?</Button>
          )}
          {mode === "signup" && (
            <div style={{ fontSize: 12, color: C.muted, textAlign: "center", marginTop: 10, lineHeight: 1.5 }}>
              Creando l'account accetti i <Link to="/termini" style={{ color: C.purple }}>termini d'uso</Link> e confermi di aver letto l'<Link to="/privacy" style={{ color: C.purple }}>informativa sulla privacy</Link>.
            </div>
          )}
        </form>

        <Button variant="ghost" full style={{ marginTop: 12 }}
          onClick={() => cambia(mode === "reset" ? "login" : mode === "login" ? "signup" : "login")}>
          {mode === "reset" ? "Torna all'accesso" : mode === "login" ? "Non hai un account? Registrati" : "Hai già un account? Accedi"}
        </Button>
        <div className="flex justify-center" style={{ gap: 16, fontSize: 12, marginTop: 8 }}>
          <Link to="/privacy" style={{ color: C.muted }}>Privacy</Link>
          <Link to="/termini" style={{ color: C.muted }}>Termini</Link>
        </div>
      </div>
    </div>
  );
}

// Messaggi di Supabase (in inglese) tradotti in indicazioni chiare.
function traduciErrore(msg) {
  const m = (msg || "").toLowerCase();
  if (m.includes("invalid login")) return "Email o password non corrette.";
  if (m.includes("email not confirmed")) return "Conferma prima l'email: trovi il link nella posta (guarda anche nello spam).";
  if (m.includes("already registered") || m.includes("already exists")) return "Esiste già un account con questa email: prova ad accedere.";
  if (m.includes("password should be")) return "La password è troppo corta o troppo semplice: usane una di almeno 8 caratteri.";
  if (m.includes("weak") || m.includes("pwned")) return "Questa password è troppo facile da indovinare: scegline un'altra.";
  if (m.includes("rate limit") || m.includes("too many")) return "Troppi tentativi: aspetta qualche minuto e riprova.";
  if (m.includes("network") || m.includes("fetch")) return "Connessione assente: controlla internet e riprova.";
  return msg;
}
