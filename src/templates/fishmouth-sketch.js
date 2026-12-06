// Croquis du développé d'une gueule de loup : le tour du tube déroulé à plat,
// le trait de coupe (ligne des pointes), les repères 0 à N et la profondeur à
// reporter sous le trait à chaque repère.
//
// Code pur : les valeurs viennent de src/core/fishmouth.js, rien n'est recalculé
// ici sauf les points intermédiaires de la courbe (même formule, pour un tracé lisse).

import { canvas, fmt1, fitFs } from './sketch-kit.js';
import { halfMm } from '../core/fishmouth.js';

/**
 * @param {object} fm résultat de fishmouth()
 * @returns {string} élément <svg>
 */
export function fishmouthSketch(fm) {
  const C = fm.circumferenceMm;
  const N = fm.divisions;
  const fs = fitFs({ w: C, mx: 4.4 });
  // Gueule de loup peu profonde (petit tube sur gros) : hauteurs agrandies pour rester lisibles.
  const minDraw = C * 0.14;
  const k = fm.depthMaxMm > 0 && fm.depthMaxMm < minDraw ? minDraw / fm.depthMaxMm : 1;
  const Hd = Math.max(fm.depthMaxMm * k, fs);
  const Hb = Hd + fs * 1.6; // bas du tube dessiné
  const c = canvas({ x0: -fs * 2.2, x1: C + fs * 2.2, y0: -Hb - fs * 4.6, y1: fs * 3.6, fs });
  const { X, Y } = c;

  // Tube (pièce gardée) et chute au-dessus de la courbe.
  c.rect(0, -Hb, C, Hb, 'sk-tube');
  const R = fm.mainDiameterMm / 2;
  const r = fm.branchDiameterMm / 2;
  const curve = [];
  for (let i = 0; i <= 96; i++) {
    const x = (C * i) / 96;
    const cphi = Math.cos((2 * Math.PI * i) / 96);
    const depth = Math.sqrt(Math.max(0, R * R - r * r * cphi * cphi)) - fm.tipFromAxisMm;
    curve.push([x, -depth * k]);
  }
  const pts = curve.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ');
  c.out.push(`<polygon class="sk-waste" points="${X(0)},${Y(0)} ${pts} ${X(C)},${Y(0)}"/>`);

  // Repères : trait vertical, profondeur écrite au-dessus du trait de coupe, numéro en dessous.
  for (const p of fm.points) {
    const x = p.positionMm;
    c.line(x, fs * 0.2, x, -Hb, 'sk-station', c.sw * 0.5);
    c.text(x + fs * 0.27, fs * 0.45, fmt1(halfMm(p.depthMm)), { cls: 'sk-dim-text', anchor: 'start', size: fs * 0.72, rotate: true });
    c.text(x, -Hb - fs * 0.95, String(p.n), { cls: 'sk-text', size: fs * 0.7 });
    if (p.kind) c.text(x, -Hb - fs * 1.75, p.kind === 'tip' ? 'pointe' : 'creux', { cls: 'sk-gap', size: fs * 0.55 });
  }
  c.out.push(`<polyline class="sk-cut" fill="none" stroke-width="${c.sw * 1.6}" points="${pts}"/>`);
  c.line(0, 0, C, 0, 'sk-dim', c.sw * 1.2);
  c.text(-fs * 0.3, -fs * 0.25, 'trait', { cls: 'sk-gap', anchor: 'end', size: fs * 0.7 });

  c.hdim(0, C, -Hb - fs * 3.4, `tour ${fmt1(halfMm(C))} · ${N} repères de ${fmt1(Math.round(fm.stepMm * 10) / 10)}`, { size: fs * 0.72, force: true });
  if (k > 1) c.text(C / 2, -Hb + fs * 0.4, `hauteurs agrandies ×${fmt1(Math.round(k * 10) / 10)}`, { cls: 'sk-gap', size: fs * 0.55 });
  return c.svg(`Développé de gueule de loup, tube Ø${fmt1(fm.branchDiameterMm)} sur Ø${fmt1(fm.mainDiameterMm)}`);
}
