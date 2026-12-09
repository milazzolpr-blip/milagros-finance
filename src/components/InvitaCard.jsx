import React, { useEffect, useState } from "react";
import { UserPlus, Share2, Copy, X } from "lucide-react";
import { C, tint } from "../theme";
import { Button, Hint } from "./ds";
import { supabase } from "../lib/supabase";
import { generateInviteCode } from "../lib/inviteCode";
import { useToast } from "../contexts/ToastContext";

/**
 * In Home, finché nella casa c'è solo chi l'ha creata: invito a far entrare gli altri.
 * Genera un codice e lo condivide (WhatsApp, messaggi…) con le istruzioni. Si può chiudere.
 */
export default function InvitaCard({ workspace, member, userId }) {
  const showToast = useToast();
  const chiave = `fam-invito-chiuso-${workspace.id}`;
  const [visibile, setVisibile] = useState(false);
  const [codice, setCodice] = useState(null);
  const [lavoro, setLavoro] = useState(false);

  useEffect(() => {
    let chiusa = false;
    try { chiusa = !!localStorage.getItem(chiave); } catch { /* niente */ }
    if (chiusa || member?.role !== "admin") return;
    supabase.from("workspace_members").select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace.id).eq("status", "active").not("user_id", "is", null)
      .then(({ count }) => setVisibile((count || 0) <= 1));
  }, [workspace.id, member?.role, chiave]);

  if (!visibile) return null;

  const chiudi = () => { try { localStorage.setItem(chiave, "1"); } catch { /* niente */ } setVisibile(false); };
  const testo = (c) => `Entra nella nostra casa "${workspace.nome}" su F.A.M.: apri ${window.location.origin}/login, crea l'account e scegli "Ho un codice invito". Il codice è ${c}`;

  const crea = async () => {
    setLavoro(true);
    const c = generateInviteCode();
    const { error } = await supabase.from("workspace_invites").insert({ workspace_id: workspace.id, code: c, created_by_user_id: userId, status: "active" });
    setLavoro(false);
    if (error) { showToast("Non sono riuscito a creare il codice: " + error.message, "error"); return; }
    setCodice(c);
  };
  const condividi = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: "Invito a F.A.M.", text: testo(codice) }); return; } catch { /* annullato */ return; }
    }
    copia();
  };
  const copia = async () => {
    try { await navigator.clipboard.writeText(testo(codice)); showToast("Invito copiato: incollalo in un messaggio"); }
    catch { showToast(`Il codice è ${codice}`); }
  };

  return (
    <div style={{ position: "relative", backgroundColor: C.panel, border: `1px solid ${tint(C.green, 0.45)}`, borderRadius: 22, padding: 16, margin: "4px 0 14px",
      backgroundImage: `radial-gradient(120% 100% at 100% 0%, ${tint(C.green, 0.14)}, transparent 60%)` }}>
      <button type="button" onClick={chiudi} aria-label="Più tardi" style={{ position: "absolute", top: 6, right: 6, width: 40, height: 40, border: "none", background: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <X size={17} style={{ color: C.muted }} />
      </button>
      <div className="flex items-center" style={{ gap: 10, marginBottom: 6, paddingRight: 30 }}>
        <UserPlus size={20} style={{ color: C.green }} />
        <span style={{ fontSize: 16, fontWeight: 800 }}>Invita chi vive con te</span>
      </div>
      {!codice ? (
        <>
          <Hint style={{ marginBottom: 12 }}>Spese, liste e calendario funzionano meglio in due: ognuno registra dal suo telefono e vedete tutto insieme.</Hint>
          <Button size="sm" variant="success" icon={UserPlus} onClick={crea} loading={lavoro}>Crea un codice invito</Button>
        </>
      ) : (
        <>
          <div className="display" style={{ fontSize: 28, fontWeight: 700, letterSpacing: "0.18em", color: C.green, margin: "6px 0 4px" }}>{codice}</div>
          <Hint style={{ marginBottom: 12 }}>Chi lo riceve crea l'account e sceglie "Ho un codice invito". I codici si gestiscono in Impostazioni → Membri.</Hint>
          <div className="flex" style={{ gap: 8 }}>
            <Button size="sm" variant="success" icon={Share2} onClick={condividi}>Condividi</Button>
            <Button size="sm" variant="ghost" icon={Copy} onClick={copia}>Copia</Button>
          </div>
        </>
      )}
    </div>
  );
}
