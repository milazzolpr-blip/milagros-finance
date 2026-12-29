import React, { useEffect, useRef } from "react";
import { Outlet, useNavigate, useLocation, useOutletContext } from "react-router-dom";
import { C } from "../theme";
import { Segmented } from "./ds";

const F = "/app/finanza";
// Sei voci in vista. Le pagine "figlie" restano raggiungibili con gli stessi indirizzi di prima:
// il menu le raggruppa e, dentro un gruppo, una seconda riga permette di passare dall'una all'altra.
const SUB_NAV = [
  { path: F, label: "Home", esatto: true },
  { path: `${F}/mesi`, label: "Mesi" },
  { path: `${F}/futuro`, label: "Futuro", anche: [`${F}/abbonamenti`] },
  { path: `${F}/storico`, label: "Analisi", anche: [`${F}/capitoli`, `${F}/patrimonio`] },
  { path: `${F}/categorie`, label: "Categorie" },
  { path: `${F}/tra-voi`, label: "Altro", anche: [`${F}/730`] },
];
// Dentro questi gruppi si sceglie la pagina con una riga di pulsanti sotto il menu.
const GRUPPI = [
  [{ path: `${F}/storico`, label: "Storico" }, { path: `${F}/capitoli`, label: "Capitoli" }, { path: `${F}/patrimonio`, label: "Patrimonio" }],
  [{ path: `${F}/tra-voi`, label: "Tra voi" }, { path: `${F}/730`, label: "730" }],
];
const dentro = (pathname, path) => pathname === path || pathname.startsWith(path + "/");

export default function FinanzaLayout() {
  const ctx = useOutletContext();
  const navigate = useNavigate();
  const location = useLocation();
  const barra = useRef(null);
  // La voce attiva sempre visibile, anche quando il menu è più largo dello schermo.
  useEffect(() => {
    barra.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [location.pathname]);

  const gruppo = GRUPPI.find((g) => g.some((x) => dentro(location.pathname, x.path)));

  return (
    <div>
      <div ref={barra} style={{ display: "flex", gap: 4, backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 9999, padding: 4, overflowX: "auto", marginBottom: 20, scrollbarWidth: "none" }}>
        {SUB_NAV.map((item) => {
          const active = item.esatto ? location.pathname === item.path : [item.path, ...(item.anche || [])].some((x) => dentro(location.pathname, x));
          return (
            <button key={item.path} aria-current={active ? "page" : undefined} onClick={(e) => { navigate(item.path); e.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" }); }} className="font-semibold" style={{
              flex: "1 0 auto", minHeight: 38, padding: "0 14px", borderRadius: 9999, fontSize: 13, whiteSpace: "nowrap", border: "none",
              backgroundColor: active ? C.purple : "transparent", color: active ? C.onFill : C.muted,
            }}>{item.label}</button>
          );
        })}
      </div>
      {gruppo && (
        <Segmented value={gruppo.find((g) => dentro(location.pathname, g.path))?.path} onChange={(path) => navigate(path)}
          options={gruppo.map((g) => ({ key: g.path, label: g.label }))} style={{ marginBottom: 16 }} />
      )}
      <Outlet context={ctx} />
    </div>
  );
}
