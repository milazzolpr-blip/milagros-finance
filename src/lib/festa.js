// Una piccola festa (coriandoli) per i momenti che contano davvero: un obiettivo raggiunto,
// un mese chiuso in attivo. Rara apposta. Niente librerie: un canvas che si toglie da solo.
import { vibra } from "./vibra";

const COLORI_VAR = ["--accent", "--c-green", "--c-amber", "--c-sky", "--c-fuchsia", "--c-violet"];

/** Lancia i coriandoli dal basso al centro. Con "Riduci movimento" attivo fa solo vibrare. */
export function festeggia({ quanti = 110, durata = 1800 } = {}) {
  vibra([20, 40, 20]);
  if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const stile = getComputedStyle(document.documentElement);
  const colori = COLORI_VAR.map((v) => stile.getPropertyValue(v).trim()).filter(Boolean);
  const canvas = document.createElement("canvas");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "100" });
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const pezzi = Array.from({ length: quanti }, () => {
    const angolo = -Math.PI / 2 + (Math.random() - 0.5) * 1.3;
    const v = 9 + Math.random() * 8;
    return {
      x: w / 2 + (Math.random() - 0.5) * 60, y: h * 0.82,
      vx: Math.cos(angolo) * v, vy: Math.sin(angolo) * v,
      r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
      lw: 6 + Math.random() * 5, lh: 3 + Math.random() * 3,
      c: colori[Math.floor(Math.random() * colori.length)] || "#FF8A3D",
    };
  });

  const inizio = performance.now();
  const passo = (ora) => {
    const t = ora - inizio;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - durata * 0.6) / (durata * 0.4));
    pezzi.forEach((p) => {
      p.vy += 0.32; p.vx *= 0.99; p.vy *= 0.99;
      p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.lw / 2, -p.lh / 2, p.lw, p.lh);
      ctx.restore();
    });
    if (t < durata) requestAnimationFrame(passo); else canvas.remove();
  };
  requestAnimationFrame(passo);
}

/** Festeggia una volta sola per chiave (es. "mese-2026-11"), su questo dispositivo. */
export function festeggiaUnaVolta(chiave, opzioni) {
  try {
    const k = `fam-festa-${chiave}`;
    if (localStorage.getItem(k)) return false;
    localStorage.setItem(k, "1");
  } catch { /* senza memoria festeggiamo comunque */ }
  festeggia(opzioni);
  return true;
}
