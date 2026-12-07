import React from "react";
import { Outlet, useNavigate, useLocation, useOutletContext } from "react-router-dom";
import { C } from "../theme";

const SUB_NAV = [
  { path: "/app/finanza", label: "Home" },
  { path: "/app/finanza/futuro", label: "Futuro" },
  { path: "/app/finanza/mesi", label: "Mesi" },
  { path: "/app/finanza/capitoli", label: "Capitoli" },
  { path: "/app/finanza/storico", label: "Storico" },
  { path: "/app/finanza/categorie", label: "Categorie" },
];

export default function FinanzaLayout() {
  const ctx = useOutletContext();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div>
      <div style={{ display: "flex", gap: 4, backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 9999, padding: 4, overflowX: "auto", marginBottom: 20, scrollbarWidth: "none" }}>
        {SUB_NAV.map((item) => {
          const active = item.path === "/app/finanza" ? location.pathname === item.path : location.pathname.startsWith(item.path);
          return (
            <button key={item.path} onClick={(e) => { navigate(item.path); e.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" }); }} className="font-semibold" style={{
              flex: "1 0 auto", minHeight: 38, padding: "0 14px", borderRadius: 9999, fontSize: 13, whiteSpace: "nowrap", border: "none",
              backgroundColor: active ? C.purple : "transparent", color: active ? C.onFill : C.muted,
            }}>{item.label}</button>
          );
        })}
      </div>
      <Outlet context={ctx} />
    </div>
  );
}
