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
  const Hb = Hd + fs * 2.2; // bas du tube dessiné (place pour « creux … » sous le fond)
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

  // Cotes fléchées sous le trait, celles qui servent à la meuleuse (retour de Fred, 06/12/2026) :
  // la profondeur du creux au repère du milieu (N/4), bien visible ; à mi-chemin des pointes
  // (repères N/8 et 3N/8, soit 2 et 6 sur 16), deux cotes estompées pour guider l'arrondi.
  // Sur un gros tube (Ø100 et plus), les mêmes sur le second creux.
  const arrow = (station, { main, outward = 0 }) => {
    const p = fm.points[station];
    const xv = p.positionMm;
    const yv = -p.depthMm * k;
    const a = fs * (main ? 0.35 : 0.25);
    const cls = main ? 'sk-key' : 'sk-key-soft';
    c.line(xv, -a * 0.2, xv, yv + a * 0.2, cls, c.sw * (main ? 1.6 : 0.9));
    const head = (y, dir) => c.out.push(`<polygon class="${cls}-fill" points="${X(xv)},${Y(y)} ${X(xv - a * 0.55)},${Y(y + dir * a)} ${X(xv + a * 0.55)},${Y(y + dir * a)}"/>`);
    head(0, -1);
    head(yv, 1);
    const v = fmt1(halfMm(p.depthMm));
    // Cote principale sous le fond du creux ; cotes estompées vers l'extérieur (côté pointe).
    if (main) c.text(xv, yv - fs * 1.05, `creux ${v}`, { cls: 'sk-key-text', size: fs * 1.05 });
    else c.text(xv + (outward < 0 ? -fs * 0.25 : fs * 0.25), yv / 2 - fs * 0.25, v, { cls: 'sk-key-soft-text', anchor: outward < 0 ? 'end' : 'start', size: fs * 0.7 });
  };
  const sets = fm.branchDiameterMm >= 100 ? [0, N / 2] : [0];
  for (const off of sets) {
    arrow(off + N / 8, { main: false, outward: -1 });
    arrow(off + (3 * N) / 8, { main: false, outward: 1 });
    arrow(off + N / 4, { main: true });
  }

  c.hdim(0, C, -Hb - fs * 3.4, `tour ${fmt1(halfMm(C))} · ${N} repères de ${fmt1(Math.round(fm.stepMm * 10) / 10)}`, { size: fs * 0.72, force: true });
  if (k > 1) c.text(C / 2, -Hb + fs * 0.4, `hauteurs agrandies ×${fmt1(Math.round(k * 10) / 10)}`, { cls: 'sk-gap', size: fs * 0.55 });
  return c.svg(`Développé de gueule de loup, tube Ø${fmt1(fm.branchDiameterMm)} sur Ø${fmt1(fm.mainDiameterMm)}`);
}
