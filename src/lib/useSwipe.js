import React from "react";

/**
 * Scorrimento laterale a dito su un'area qualsiasi (es. calendario: mese dopo/prima).
 * Scatta solo se il gesto è chiaramente orizzontale, così non disturba lo scroll verticale.
 * Uso: <div {...useSwipe({ onSinistra: avanti, onDestra: indietro })}>
 */
export function useSwipe({ onSinistra, onDestra, soglia = 50 }) {
  const inizio = React.useRef(null);
  return {
    onTouchStart: (e) => { const t = e.touches[0]; inizio.current = { x: t.clientX, y: t.clientY }; },
    onTouchEnd: (e) => {
      if (!inizio.current) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - inizio.current.x;
      const dy = t.clientY - inizio.current.y;
      inizio.current = null;
      if (Math.abs(dx) < soglia || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx < 0) onSinistra?.(); else onDestra?.();
    },
  };
}
