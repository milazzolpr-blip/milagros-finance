import React, { useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { C } from "../theme";
import { Header, BottomNav } from "./ui";
import { useWorkspace } from "../hooks/useWorkspace";
import { useAuth } from "../contexts/AuthContext";
import TransactionModal from "./TransactionModal";
import SearchSheet from "./SearchSheet";
import WorkspaceSwitcherSheet from "./WorkspaceSwitcherSheet";
import OnboardingScreen from "./OnboardingScreen";
import AddMenuSheet from "./AddMenuSheet";
import ScadenzaSheet from "./ScadenzaSheet";
import TurnoSheet from "./TurnoSheet";
import EventoGenericoSheet from "./EventoGenericoSheet";
import AttivitaFiglioSheet from "./AttivitaFiglioSheet";
import QuickAddListaSheet from "./QuickAddListaSheet";
import OnboardingTour from "./OnboardingTour";
import NotificationsSheet from "./NotificationsSheet";
import { generateDueRecurring } from "../lib/generateRecurring";
import { checkUpcomingReminders } from "../lib/checkUpcomingReminders";
import { checkBudgetAlerts } from "../lib/checkBudgetAlerts";
import { useToast } from "../contexts/ToastContext";
import { supabase } from "../lib/supabase";
import { EVENTO_DATI_CAMBIATI } from "../lib/deleteWithUndo";
import { invalidateTransactions } from "../lib/fetchAllTransactions";
import { inviaCoda, inAttesa, EVENTO_CODA } from "../lib/codaOffline";
import { CloudOff, RefreshCw } from "lucide-react";
import { vibra } from "../lib/vibra";
import { impostaMembri } from "../lib/membri";
import { useTempoReale } from "../lib/tempoReale";

export default function Layout() {
  const navigate = useNavigate();
  const showToast = useToast();
  const { user } = useAuth();
  const { workspace, member, workspaces, loading, error, switchWorkspace, createWorkspace, reload } = useWorkspace();
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [activeSheet, setActiveSheet] = useState(null); // "transazione" | "scadenza" | "turno" | "evento" | "figlio"
  const [showSearch, setShowSearch] = useState(false);
  const [showSwitcher, setShowSwitcher] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showTour, setShowTour] = useState(false);
  const recurringChecked = useRef(null);
  const remindersChecked = useRef(null);
  const tourChecked = useRef(null);
  const [params, setParams] = useSearchParams();
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  const [inCoda, setInCoda] = useState(() => inAttesa().length);
  const [scrollato, setScrollato] = useState(false);
  const location = useLocation();
  const sezione = sezioneDi(location.pathname);
  const sezionePrec = useRef(sezione);
  const [direzione, setDirezione] = useState("fade");
  const [tirato, setTirato] = useState(0); // trascina in basso per aggiornare: quanti px
  const [aggiorno, setAggiorno] = useState(false);

  // Cambio sezione: la nuova pagina entra dal lato verso cui ci si sposta, e si riparte dall'alto.
  useEffect(() => {
    if (sezione.nome === sezionePrec.current.nome) return;
    setDirezione(sezione.ordine > sezionePrec.current.ordine ? "dx" : sezione.ordine < sezionePrec.current.ordine ? "sx" : "fade");
    sezionePrec.current = sezione;
    window.scrollTo(0, 0);
  }, [sezione.nome]); // eslint-disable-line

  // Trascina in basso, dall'alto della pagina, per ricaricare i dati (nell'app installata il browser non lo fa).
  const bumpRef = useRef(null);
  useEffect(() => {
    const SOGLIA = 72;
    let g = null;
    const start = (e) => {
      if (window.scrollY > 0 || e.touches.length !== 1 || document.querySelector(".fam-sheet")) { g = null; return; }
      if (e.target.closest("input, textarea, select, [data-no-ptr], .fam-carousel")) { g = null; return; }
      g = { x: e.touches[0].clientX, y: e.touches[0].clientY, asse: null, d: 0, oltre: false };
    };
    const move = (e) => {
      if (!g) return;
      const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
      if (!g.asse) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        g.asse = dy > Math.abs(dx) ? "giu" : "altro";
      }
      if (g.asse !== "giu" || window.scrollY > 0) { g = null; setTirato(0); return; }
      e.preventDefault();
      g.d = Math.min(120, dy * 0.5);
      setTirato(g.d);
      const oltre = g.d >= SOGLIA;
      if (oltre !== g.oltre) { g.oltre = oltre; if (oltre) vibra(8); }
    };
    const end = () => {
      if (!g) return;
      const lancia = g.d >= SOGLIA;
      g = null;
      setTirato(0);
      if (!lancia) return;
      setAggiorno(true);
      bumpRef.current?.();
      setTimeout(() => setAggiorno(false), 900);
    };
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", end);
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", end);
    };
  }, []);

  // L'intestazione diventa "vetro" appena il contenuto le passa sotto.
  useEffect(() => {
    const su = () => setScrollato(window.scrollY > 6);
    su();
    window.addEventListener("scroll", su, { passive: true });
    return () => window.removeEventListener("scroll", su);
  }, []);

  // Senza rete: le spese nuove restano sul telefono; appena torna la connessione partono da sole.
  useEffect(() => {
    if (!workspace) return;
    const prova = () => inviaCoda().then((n) => {
      if (n > 0) {
        showToast(`${n} ${n === 1 ? "spesa registrata senza rete è stata inviata" : "spese registrate senza rete sono state inviate"}`);
        invalidateTransactions();
        setRefreshKey((k) => k + 1);
      }
    });
    const suOnline = () => { setOnline(true); prova(); };
    const suOffline = () => setOnline(false);
    const suCoda = () => setInCoda(inAttesa().length);
    window.addEventListener("online", suOnline);
    window.addEventListener("offline", suOffline);
    window.addEventListener(EVENTO_CODA, suCoda);
    if (navigator.onLine !== false) prova();
    return () => {
      window.removeEventListener("online", suOnline);
      window.removeEventListener("offline", suOffline);
      window.removeEventListener(EVENTO_CODA, suCoda);
    };
  }, [workspace?.id]); // eslint-disable-line

  // Scorciatoie dall'icona dell'app (manifest): /app?nuovo=spesa apre subito la nuova spesa.
  useEffect(() => {
    const nuovo = params.get("nuovo");
    if (!nuovo || !workspace || isReaderRef.current) return;
    if (nuovo === "spesa") setActiveSheet("transazione");
    if (nuovo === "lista") setActiveSheet("lista");
    params.delete("nuovo");
    setParams(params, { replace: true });
  }, [params, workspace]); // eslint-disable-line

  const isReader = member?.role === "reader";
  const isReaderRef = useRef(isReader);
  isReaderRef.current = isReader;
  const moduli = workspace?.moduli_attivi || {};
  // Ogni "ricarica" svuota prima la cache delle transazioni, così le pagine rileggono dati freschi.
  const bumpRefresh = () => { invalidateTransactions(); setRefreshKey((k) => k + 1); };
  bumpRef.current = () => { bumpRefresh(); loadUnreadCount?.(); };

  const handleSheetSaved = (msg) => {
    setActiveSheet(null);
    if (msg) showToast(msg);
    bumpRefresh();
  };

  const loadUnreadCount = React.useCallback(() => {
    if (!user) return;
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_user_id", user.id).eq("read", false)
      .then(({ count }) => setUnreadCount(count || 0));
  }, [user]);

  useEffect(() => { loadUnreadCount(); }, [loadUnreadCount, refreshKey]);

  // In diretta: le modifiche degli altri membri ricaricano le pagine; una notifica nuova aggiorna la campanella.
  useTempoReale(workspace?.id, user?.id, {
    onNotifica: (n) => {
      loadUnreadCount();
      if (n?.title && document.visibilityState === "visible") showToast(n.title);
    },
  });

  // Nomi e colori dei membri, per il pallino "chi" nelle righe dei movimenti.
  useEffect(() => {
    if (!workspace) return;
    supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active")
      .then(({ data, error }) => { if (!error) impostaMembri(data); });
  }, [workspace?.id, refreshKey]); // eslint-disable-line

  // Ricarica tutte le pagine quando qualcosa cambia fuori dal loro controllo (es. "Annulla" su un'eliminazione).
  useEffect(() => {
    const ricarica = () => { invalidateTransactions(); setRefreshKey((k) => k + 1); };
    window.addEventListener(EVENTO_DATI_CAMBIATI, ricarica);
    return () => window.removeEventListener(EVENTO_DATI_CAMBIATI, ricarica);
  }, []);

  useEffect(() => {
    if (!workspace || tourChecked.current === workspace.id) return;
    tourChecked.current = workspace.id;
    try {
      const visto = localStorage.getItem(`milagros-tour-seen-${workspace.id}`);
      if (!visto) setShowTour(true);
    } catch (e) { /* storage non disponibile, pazienza */ }
  }, [workspace]);

  const finishTour = (nonMostrarePiu) => {
    setShowTour(false);
    if (nonMostrarePiu && workspace) {
      try { localStorage.setItem(`milagros-tour-seen-${workspace.id}`, "1"); } catch (e) { /* pazienza */ }
    }
  };
  const restartTour = () => setShowTour(true);

  // Spese ricorrenti scadute
  useEffect(() => {
    if (!workspace || recurringChecked.current === workspace.id) return;
    recurringChecked.current = workspace.id;
    generateDueRecurring(workspace.id).then((count) => {
      if (count > 0) {
        bumpRefresh();
        showToast(`${count} ${count === 1 ? "spesa ricorrente generata" : "spese ricorrenti generate"} automaticamente`);
      }
    });
  }, [workspace]); // eslint-disable-line

  // Promemoria in-app (scadenze/turni/eventi/attività nelle prossime 24 ore)
  useEffect(() => {
    if (!workspace || !user || remindersChecked.current === workspace.id) return;
    remindersChecked.current = workspace.id;
    Promise.all([
      checkUpcomingReminders(workspace.id, user.id),
      checkBudgetAlerts(workspace.id, user.id).then((a) => a.length).catch(() => 0), // anche spese inserite da altri membri
    ]).then(([promemoria, budget]) => {
      if (promemoria + budget > 0) loadUnreadCount();
    });
  }, [workspace, user]); // eslint-disable-line

  // La casa non si carica (rete o server): niente schermata di benvenuto, che farebbe pensare di non averne una.
  if (!loading && error && workspaces.length === 0) {
    return (
      <div style={{ maxWidth: 420, margin: "0 auto", padding: "calc(80px + env(safe-area-inset-top)) 24px", textAlign: "center", color: C.text }}>
        <CloudOff size={36} style={{ color: C.muted }} />
        <div className="display" style={{ fontSize: 20, fontWeight: 700, marginTop: 14 }}>Non riesco a caricare la vostra casa</div>
        <div style={{ fontSize: 14, color: C.muted, marginTop: 8, lineHeight: 1.5 }}>
          {navigator.onLine === false ? "Il telefono è senza connessione." : "Il server non risponde come dovrebbe."} I vostri dati non sono persi: riprova tra poco.
        </div>
        <button onClick={reload} style={{ marginTop: 20, padding: "12px 20px", borderRadius: 18, border: "none", backgroundColor: C.purple, color: C.onFill, fontWeight: 700, fontSize: 15, display: "inline-flex", alignItems: "center", gap: 8 }}>
          <RefreshCw size={16} /> Riprova
        </button>
      </div>
    );
  }

  if (!loading && workspaces.length === 0) {
    return <OnboardingScreen createWorkspace={createWorkspace} reload={reload} switchWorkspace={switchWorkspace} />;
  }

  return (
    <div style={{ minHeight: "100vh", width: "100%" }}>
      <div style={{ maxWidth: 420, margin: "0 auto", padding: "0 16px 136px", color: C.text }}>
        <div className="fam-topbar" data-scrollato={scrollato ? "1" : "0"}>
        <Header
          onSearch={() => setShowSearch(true)}
          onWorkspaceClick={() => setShowSwitcher(true)}
          onNotifications={() => setShowNotifications(true)}
          unreadCount={unreadCount}
          workspaceName={workspace?.nome}
        />
        </div>
        {(!online || inCoda > 0) && (
          <div role="status" className="flex items-center" style={{ gap: 8, margin: "-4px 0 14px", padding: "10px 14px", borderRadius: 16, backgroundColor: C.panel2, border: `1px solid ${C.border}`, fontSize: 13, color: C.muted }}>
            <CloudOff size={16} style={{ color: C.amber, flexShrink: 0 }} />
            <span>
              {!online ? "Senza rete: le spese nuove restano sul telefono" : "Invio delle spese registrate senza rete…"}
              {inCoda > 0 && ` · ${inCoda} in attesa`}
            </span>
          </div>
        )}

        {(tirato > 0 || aggiorno) && (
          <div aria-live="polite" style={{ display: "flex", justifyContent: "center", height: aggiorno ? 44 : tirato * 0.6, overflow: "visible", transition: tirato ? "none" : "height 0.25s ease" }}>
            <span style={{ width: 36, height: 36, borderRadius: 9999, backgroundColor: C.panel, border: `1px solid ${C.border}`, boxShadow: "var(--shadow-card)", display: "flex", alignItems: "center", justifyContent: "center", opacity: aggiorno ? 1 : Math.min(1, tirato / 72) }}>
              <RefreshCw size={17} className={aggiorno ? "fam-gira" : undefined} aria-label={aggiorno ? "Aggiornamento" : "Rilascia per aggiornare"}
                style={{ color: tirato >= 72 || aggiorno ? C.purple : C.muted, transform: aggiorno ? undefined : `rotate(${tirato * 3}deg)` }} />
            </span>
          </div>
        )}

        <div key={sezione.nome} className={`fam-pagina fam-pagina-${direzione}`}>
          <Outlet context={{ workspace, member, refreshKey, bumpRefresh, isReader, restartTour, showToast, apriSwitcherWorkspace: () => setShowSwitcher(true) }} />
        </div>
      </div>

      <BottomNav
        moduli={moduli}
        onAdd={isReader ? null : () => setShowAddMenu(true)}
        menuAperto={showAddMenu}
        onAddLong={!isReader && moduli?.finanza !== false ? () => { setShowAddMenu(false); setActiveSheet("transazione"); } : undefined}
      />

      {showAddMenu && (
        <AddMenuSheet moduli={moduli} onClose={() => setShowAddMenu(false)} onSelect={(key) => {
          setShowAddMenu(false);
          setActiveSheet(key);
        }} />
      )}

      {activeSheet === "transazione" && workspace && member && (
        <TransactionModal workspace={workspace} member={member} onClose={() => setActiveSheet(null)} onSaved={() => handleSheetSaved("Transazione salvata")} />
      )}
      {activeSheet === "scadenza" && workspace && (
        <ScadenzaSheet workspace={workspace} onClose={() => setActiveSheet(null)} onSaved={() => handleSheetSaved("Scadenza creata")} />
      )}
      {activeSheet === "turno" && workspace && (
        <TurnoSheet workspace={workspace} member={member} onClose={() => setActiveSheet(null)} onSaved={() => handleSheetSaved("Turno salvato")} />
      )}
      {activeSheet === "evento" && workspace && (
        <EventoGenericoSheet workspace={workspace} onClose={() => setActiveSheet(null)} onSaved={() => handleSheetSaved("Appuntamento salvato")} />
      )}
      {activeSheet === "figlio" && workspace && (
        <AttivitaFiglioSheet workspace={workspace} onClose={() => setActiveSheet(null)} onSaved={() => handleSheetSaved("Attività salvata")} />
      )}
      {activeSheet === "lista" && workspace && (
        <QuickAddListaSheet workspace={workspace} onClose={() => setActiveSheet(null)} onSaved={bumpRefresh} />
      )}

      {showSearch && workspace && (
        <SearchSheet workspace={workspace} onClose={() => setShowSearch(false)} bumpRefresh={bumpRefresh} readOnly={isReader} />
      )}
      {showSwitcher && (
        <WorkspaceSwitcherSheet
          workspaces={workspaces}
          currentWorkspaceId={workspace?.id}
          onSwitch={switchWorkspace}
          onCreate={createWorkspace}
          onClose={() => setShowSwitcher(false)}
        />
      )}
      {showNotifications && user && (
        <NotificationsSheet userId={user.id} onClose={() => setShowNotifications(false)} onChanged={loadUnreadCount} />
      )}
      {showTour && workspace && (
        <OnboardingTour moduli={moduli} nomeFigli={workspace.nome_modulo_figli} onFinish={finishTour} />
      )}
    </div>
  );
}

// Le sezioni principali in ordine di barra: serve a far entrare la pagina dal lato giusto.
const SEZIONI = [
  { nome: "home", ordine: 0, test: (p) => p === "/app" || p === "/app/" },
  { nome: "finanza", ordine: 1, test: (p) => p.startsWith("/app/finanza") || p.startsWith("/app/risparmi") },
  { nome: "calendario", ordine: 2, test: (p) => p.startsWith("/app/calendario") },
  { nome: "attivita", ordine: 3, test: (p) => p.startsWith("/app/attivita") || p.startsWith("/app/scadenze") },
  { nome: "impostazioni", ordine: 4, test: (p) => p.startsWith("/app/impostazioni") },
];
function sezioneDi(pathname) {
  return SEZIONI.find((s) => s.test(pathname)) || { nome: pathname, ordine: 2 };
}
