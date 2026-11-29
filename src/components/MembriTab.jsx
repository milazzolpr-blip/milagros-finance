import React, { useEffect, useState } from "react";
import { Ticket, X, UserX, Share2, Check } from "lucide-react";
import { C } from "../theme";
import { Card } from "./ui";
import { Avatar, Button, Hint } from "./ds";
import { supabase } from "../lib/supabase";
import { generateInviteCode } from "../lib/inviteCode";
import { useToast } from "../contexts/ToastContext";

const RUOLI = [
  { key: "admin", label: "Admin" },
  { key: "member", label: "Membro" },
  { key: "reader", label: "Sola lettura" },
];

export default function MembriTab({ workspace, currentUserId }) {
  const showToast = useToast();
  const [members, setMembers] = useState([]);
  const [invites, setInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [copiedCode, setCopiedCode] = useState(null);

  const load = React.useCallback(() => {
    setLoading(true);
    Promise.all([
      supabase.from("workspace_members").select("*").eq("workspace_id", workspace.id).eq("status", "active").order("role"),
      supabase.from("workspace_invites").select("*").eq("workspace_id", workspace.id).eq("status", "active").order("created_at", { ascending: false }),
    ]).then(([memRes, invRes]) => {
      setMembers(memRes.data || []);
      setInvites(invRes.data || []);
      setLoading(false);
    });
  }, [workspace.id]);

  useEffect(() => { load(); }, [load]);

  const handleRoleChange = async (memberId, newRole, precedente) => {
    setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, role: newRole } : m)));
    const { error } = await supabase.from("workspace_members").update({ role: newRole }).eq("id", memberId);
    if (error) {
      setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, role: precedente } : m)));
      showToast("Cambio ruolo non riuscito: " + error.message, "error");
    }
  };

  const [daRimuovere, setDaRimuovere] = useState(null);
  const handleRemove = async (memberId) => {
    // Primo tocco: chiede conferma. Secondo tocco: rimuove.
    if (daRimuovere !== memberId) { setDaRimuovere(memberId); setTimeout(() => setDaRimuovere((x) => (x === memberId ? null : x)), 4000); return; }
    setDaRimuovere(null);
    const { error } = await supabase.from("workspace_members").update({ status: "removed" }).eq("id", memberId);
    if (error) { showToast("Rimozione non riuscita: " + error.message, "error"); return; }
    showToast("Membro rimosso");
    load();
  };

  const handleGenerateInvite = async () => {
    setGenerating(true);
    const code = generateInviteCode();
    const { error } = await supabase.from("workspace_invites").insert({
      workspace_id: workspace.id,
      code,
      created_by_user_id: currentUserId,
      status: "active",
    });
    setGenerating(false);
    if (error) { showToast("Generazione codice non riuscita: " + error.message, "error"); return; }
    showToast("Codice invito generato");
    load();
  };

  const handleRevoke = async (inviteId) => {
    const { error } = await supabase.from("workspace_invites").update({ status: "revoked" }).eq("id", inviteId);
    if (error) { showToast("Revoca non riuscita: " + error.message, "error"); return; }
    showToast("Codice revocato");
    load();
  };

  const handleCopy = (code) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  // Condivide il codice con WhatsApp / Messaggi (menu del telefono); se non disponibile, lo copia.
  const handleShare = async (code) => {
    const testo = `Entra nella nostra casa su F.A.M. con questo codice: ${code}`;
    if (navigator.share) {
      try { await navigator.share({ text: testo }); return; } catch { /* annullato: si copia */ }
    }
    handleCopy(code);
    showToast("Codice copiato");
  };

  if (loading) return <div style={{ color: C.muted, fontSize: 14, textAlign: "center", padding: "30px 0" }}>Caricamento…</div>;

  const bottoneIcona = { width: 44, height: 44, borderRadius: 14, backgroundColor: C.panel2, border: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };

  return (
    <>
      <Card eyebrow={`Membri · ${members.length}`} style={{ marginBottom: 10 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {members.map((m) => (
            <div key={m.id} className="flex items-center" style={{ gap: 12 }}>
              <Avatar name={m.display_name} color={m.colore || C.purple} size={40} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="truncate" style={{ fontSize: 15, fontWeight: 700 }}>{m.display_name}{m.user_id === currentUserId && " (tu)"}</div>
                <div className="truncate" style={{ fontSize: 13, color: C.muted }}>{m.user_email || "Invito in sospeso"}</div>
              </div>
              <select value={m.role} onChange={(e) => handleRoleChange(m.id, e.target.value, m.role)} aria-label={`Ruolo di ${m.display_name}`}
                style={{ backgroundColor: C.panel2, border: `1px solid ${C.border}`, borderRadius: 14, padding: "10px 10px", minHeight: 44, fontSize: 16, color: C.text, outline: "none", flexShrink: 0 }}>
                {RUOLI.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
              {m.user_id !== currentUserId && (
                daRimuovere === m.id
                  ? <Button size="sm" variant="danger-solid" onClick={() => handleRemove(m.id)}>Conferma</Button>
                  : <button onClick={() => handleRemove(m.id)} aria-label={`Rimuovi ${m.display_name}`} title="Rimuovi" style={bottoneIcona}>
                      <UserX size={18} style={{ color: C.red }} />
                    </button>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card eyebrow="Invita qualcuno">
        <Hint style={{ marginBottom: 12 }}>Crea un codice e mandalo: chi lo inserisce entra come "Membro" (puoi cambiare il ruolo dopo).</Hint>
        {invites.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
            {invites.map((inv) => (
              <div key={inv.id} className="flex items-center" style={{ gap: 8 }}>
                <div className="flex items-center" style={{ flex: 1, minWidth: 0, gap: 8, minHeight: 48, backgroundColor: C.panel2, border: `1px solid ${C.border}`, borderRadius: 14, padding: "0 14px" }}>
                  <Ticket size={16} style={{ color: C.green, flexShrink: 0 }} />
                  <span style={{ fontSize: 17, fontWeight: 800, letterSpacing: "0.12em", color: C.text }}>{inv.code}</span>
                  <span style={{ fontSize: 12, color: C.muted, marginLeft: "auto" }}>{inv.uses_count} {inv.uses_count === 1 ? "uso" : "usi"}</span>
                </div>
                <button onClick={() => handleShare(inv.code)} aria-label="Condividi codice" title="Condividi" style={bottoneIcona}>
                  {copiedCode === inv.code ? <Check size={18} style={{ color: C.green }} /> : <Share2 size={18} style={{ color: C.text }} />}
                </button>
                <button onClick={() => handleRevoke(inv.id)} aria-label="Revoca codice" title="Revoca" style={bottoneIcona}>
                  <X size={18} style={{ color: C.red }} />
                </button>
              </div>
            ))}
          </div>
        )}
        <Button full variant={invites.length ? "secondary" : "primary"} icon={Ticket} onClick={handleGenerateInvite} loading={generating}>Crea un codice invito</Button>
      </Card>
    </>
  );
}
