import React, { useMemo, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { C, tint } from "../theme";
import { TextInput, Chips, Hint } from "./ds";

/**
 * Scelta della categoria, uguale ovunque (transazioni, scadenze).
 * - Categoria scelta: un'unica barra colorata con "Cambia".
 * - Nessuna scelta: le più usate come pulsanti subito visibili + ricerca su tutte, con sottocategorie apribili.
 *
 * @param categorie  [{ macro, color, micro: [nomi] }]
 * @param piuUsate   [{ macro, micro, color }] (facoltativo)
 * @param value      { macro, micro, color } | null
 */
export default function CategoriaPicker({ categorie, piuUsate = [], value, onChange, loading }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(null);

  const filtrate = useMemo(() => {
    if (!query) return categorie;
    const q = query.toLowerCase();
    return categorie
      .map((g) => {
        if (g.macro.toLowerCase().includes(q)) return g;
        const micro = g.micro.filter((m) => m.toLowerCase().includes(q));
        return micro.length ? { ...g, micro } : null;
      })
      .filter(Boolean);
  }, [categorie, query]);

  const scegli = (sel) => { onChange(sel); setOpen(false); setQuery(""); };

  if (value) {
    return (
      <button type="button" onClick={() => { onChange(null); setOpen(true); }} className="w-full flex items-center justify-between"
        style={{ minHeight: 52, backgroundColor: tint(value.color, 0.14), border: `1.5px solid ${value.color}`, borderRadius: 16, padding: "0 16px", gap: 10 }}>
        <span className="flex items-center gap-2.5" style={{ fontSize: 15, fontWeight: 700, color: value.color, minWidth: 0 }}>
          <span style={{ width: 12, height: 12, borderRadius: 9999, backgroundColor: value.color, flexShrink: 0 }} />
          <span className="truncate">{value.micro ? `${value.macro} · ${value.micro}` : value.macro}</span>
        </span>
        <span style={{ fontSize: 14, fontWeight: 600, color: value.color, flexShrink: 0 }}>Cambia</span>
      </button>
    );
  }

  return (
    <>
      {!query && piuUsate.length > 0 && (
        <Chips style={{ marginBottom: 10 }} value={null}
          onChange={(k) => { const p = piuUsate.find((x) => `${x.macro}|${x.micro}` === k); if (p) scegli(p); }}
          options={piuUsate.map((p) => ({ key: `${p.macro}|${p.micro}`, label: p.micro || p.macro, color: p.color, dot: true }))} />
      )}
      <div style={{ position: "relative" }}>
        <TextInput icon={Search} value={query} onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} autoComplete="off"
          placeholder={loading ? "Caricamento categorie…" : piuUsate.length ? "Cerca tra tutte le categorie" : "Cerca una categoria"} />
        {open && (
          <div style={{ position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0, backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 18, padding: 6, zIndex: 10, maxHeight: 300, overflowY: "auto", boxShadow: "0 16px 32px rgba(8,6,30,0.45)" }}>
            {filtrate.length === 0 && (
              <Hint style={{ padding: 10 }}>
                {loading ? "Caricamento…" : "Nessuna categoria con questo nome. Puoi aggiungerla da Finanza → Categorie."}
              </Hint>
            )}
            {filtrate.map((g) => {
              const isExpanded = query ? true : expanded === g.macro;
              const hasChildren = g.micro.length > 0;
              return (
                <div key={g.macro}>
                  <div className="flex items-center">
                    <button type="button" onMouseDown={(e) => { e.preventDefault(); scegli({ macro: g.macro, micro: null, color: g.color }); }}
                      className="flex-1 flex items-center gap-2.5" style={{ minHeight: 46, padding: "0 10px", borderRadius: 12, fontSize: 15, color: C.text, textAlign: "left", fontWeight: 600, background: "none", border: "none" }}>
                      <span style={{ width: 10, height: 10, borderRadius: 9999, backgroundColor: g.color, flexShrink: 0 }} />
                      {g.macro}
                    </button>
                    {hasChildren && (
                      <button type="button" onMouseDown={(e) => { e.preventDefault(); setExpanded(isExpanded ? null : g.macro); }}
                        aria-label={isExpanded ? "Chiudi sottocategorie" : "Mostra sottocategorie"}
                        className="flex items-center gap-1" style={{ minHeight: 46, padding: "0 10px", borderRadius: 12, flexShrink: 0, background: "none", border: "none", color: C.muted, fontSize: 13 }}>
                        {g.micro.length}
                        <ChevronRight size={16} style={{ transform: isExpanded ? "rotate(90deg)" : "none", transition: "transform 0.15s" }} />
                      </button>
                    )}
                  </div>
                  {hasChildren && isExpanded && (
                    <div style={{ marginLeft: 15, borderLeft: `2px solid ${tint(g.color, 0.4)}`, paddingLeft: 6, marginBottom: 4 }}>
                      {g.micro.map((m) => (
                        <button type="button" key={m} onMouseDown={(e) => { e.preventDefault(); scegli({ macro: g.macro, micro: m, color: g.color }); }}
                          className="w-full text-left" style={{ minHeight: 44, padding: "0 10px", borderRadius: 12, fontSize: 15, color: C.text, background: "none", border: "none" }}>
                          {m}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
