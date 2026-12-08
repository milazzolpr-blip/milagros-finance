import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Receipt, Clock, CalendarPlus, Baby, BellOff, ShieldAlert, Wallet, PiggyBank, BellRing, CalendarCheck } from "lucide-react";
import { C } from "../theme";
import { Sheet } from "./ui";
import { Button, Hint, EmptyState, ListGroup, ListRow, SkeletonList, Notice } from "./ds";
import { statoPush, attivaPush } from "../lib/push";
import { useToast } from "../contexts/ToastContext";
import { dataBreve, toISODate } from "../lib/date";
import { supabase } from "../lib/supabase";

const ICONE = { scadenza: Receipt, turno: Clock, evento: CalendarPlus, figlio: Baby, richiesta_admin: ShieldAlert, transazione: Wallet, budget: PiggyBank };
const COLORI = { scadenza: C.amber, turno: C.sky, evento: C.violet, figlio: C.orange, richiesta_admin: C.purple, transazione: C.green, budget: C.red };

export default function NotificationsSheet({ userId, onClose, onChanged }) {
  const navigate = useNavigate();
  const [notifiche, setNotifiche] = useState([]);
  const [loading, setLoading] = useState(true);
  const [push, setPush] = useState(null);
  const showToast = useToast();
  useEffect(() => { statoPush().then(setPush).catch(() => setPush(null)); }, []);
  const attiva = async () => {
    try {
      const s = await attivaPush();
      setPush(s);
      if (s === "attivo") showToast("Notifiche attive su questo telefono");
    } catch (e) { showToast(e.message, "error"); }
  };

  const load = React.useCallback(() => {
    setLoading(true);
    supabase.from("notifications").select("*").eq("recipient_user_id", userId).eq("read", false).order("created_at", { ascending: false }).limit(50)
      .then(({ data }) => { setNotifiche(data || []); setLoading(false); });
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const handleTap = async (n) => {
    await supabase.from("notifications").update({ read: true }).eq("id", n.id);
    setNotifiche((prev) => prev.filter((x) => x.id !== n.id));
    onChanged?.();
    onClose();
    if (n.navigate_to) navigate(n.navigate_to);
  };

  const handleSegnaTutteLette = async () => {
    const idsNonLette = notifiche.map((n) => n.id);
    if (idsNonLette.length === 0) return;
    await supabase.from("notifications").update({ read: true }).in("id", idsNonLette);
    setNotifiche([]);
    onChanged?.();
  };

  return (
    <Sheet onClose={onClose} title="Notifiche" right={
      notifiche.length > 0 ? <Button size="sm" variant="ghost" onClick={handleSegnaTutteLette}>Segna lette</Button> : null
    }>
      {push === "spento" && (
        <Notice icon={BellRing} action={<Button size="sm" variant="primary" onClick={attiva}>Attiva</Button>}>
          Ricevile anche ad app chiusa, su questo telefono.
        </Notice>
      )}
      {loading && <SkeletonList righe={3} />}

      {!loading && notifiche.length === 0 && (
        <EmptyState icon={BellOff} color={C.muted} title="Tutto letto" text="Qui arrivano promemoria, avvisi sul budget e le novità dagli altri membri della casa." />
      )}

      {notifiche.length > 0 && (
        <ListGroup>
          {notifiche.map((n) => (
            <ListRow key={n.id} onClick={() => handleTap(n)} icon={n.type === "riepilogo" ? CalendarCheck : ICONE[n.entity_type] || CalendarPlus} color={n.type === "riepilogo" ? C.green : COLORI[n.entity_type] || C.violet}
              title={n.title} subtitle={n.body} rightSub={n.created_at ? dataBreve(toISODate(new Date(n.created_at))) : null} />
          ))}
        </ListGroup>
      )}
      {push !== "attivo" && push !== "spento" && push && (
        <Hint style={{ marginTop: 14, textAlign: "center" }}>
          {push === "ios-installa" ? "Su iPhone, per riceverle ad app chiusa, aggiungi F.A.M. alla schermata Home." : push === "bloccato" ? "Hai bloccato le notifiche per questo sito: riattivale dalle impostazioni del browser." : "Qui le notifiche compaiono quando apri l'app."}
        </Hint>
      )}
    </Sheet>
  );
}
