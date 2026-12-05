// Croquis cotés des menuiseries : cadre, portillon, porte. Élévation vue de face.
//
// Code pur : la géométrie et les repères viennent du gabarit, aucune cote n'est
// recalculée. Chaîne des hauteurs à droite, chaîne des largeurs en dessous,
// une bulle de repère par pièce.

import { canvas, fmt1 } from './sketch-kit.js';

const findPart = (result, mark) => result.parts.find((p) => p.mark === mark);

// Cadre soudé (membres, barreaux, tôle) posé à (ox, oy).
function drawFrame(c, g, ox, oy, W, H) {
  if (g.sheet) c.rect(ox, oy, W, H, 'sk-sheet');
  for (const m of g.frame.members) c.rect(ox + m.x, oy + m.y, m.w, m.h, 'sk-steel');
  if (g.bars) {
    for (const o of g.frame.openings) {
      if (g.bars.orientation === 'h') for (const y of g.bars.xsMm) c.rect(ox + o.x, oy + o.y + y, o.w, g.bars.widthMm, 'sk-fill');
      else for (const x of g.bars.xsMm) c.rect(ox + o.x + x, oy + o.y, g.bars.widthMm, o.h, 'sk-fill');
    }
  }
}

// Cotes communes à un cadre : chaîne verticale à droite (xc), chaîne horizontale en dessous (yc).
function frameChains(c, g, ox, oy, W, H, xc, yc, extraLevels = []) {
  const w = g.faceMm;
  const levels = [...new Set([oy, oy + w, ...g.frame.railYsMm.flatMap((y) => [oy + y, oy + y + w]), oy + H - w, oy + H, ...extraLevels])]
    .sort((a, b) => a - b);
  // Les épaisseurs de profil (w) ne sont écrites que si elles tiennent le long du trait :
  // écrites à côté, elles se chevauchent avec les petits jeux.
  const small = (v) => Math.abs(v - w) < 0.5 && c.width(fmt1(v), c.fs * 0.75) > v;
  for (let i = 0; i < levels.length - 1; i++) {
    const v = levels[i + 1] - levels[i];
    c.vdim(levels[i], levels[i + 1], xc, small(v) ? null : fmt1(v), { size: c.fs * 0.75 });
  }
  const xs = [...new Set([ox, ox + w, ...g.frame.stileXsMm.flatMap((x) => [ox + x, ox + x + w]), ox + W - w, ox + W])].sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) {
    const v = xs[i + 1] - xs[i];
    c.hdim(xs[i], xs[i + 1], yc, small(v) ? null : fmt1(v), { size: c.fs * 0.75 });
  }
}

// Bulles du cadre et de son remplissage, avec la longueur de coupe à côté.
function frameBubbles(c, result, g, ox, oy, W, H) {
  const w = g.faceMm;
  const fs = c.fs;
  const label = (mark, x, y, tx, ty) => {
    const p = findPart(result, mark);
    if (!p) return;
    c.bubble(x, y, mark, tx, ty);
    c.text(x + fs * 1.1, y - fs * 0.25, fmt1(p.lengthMm), { cls: 'sk-dim-text', anchor: 'start', size: fs * 0.7 });
  };
  // Vantail large et bas (portail) : la bulle M1 descend pour ne pas toucher T1.
  const wide = W > 0.8 * H && H * 0.2 < w + fs * 3;
  const my = oy + H * (wide ? 0.55 : 0.8);
  const tx = ox + W * 0.3;
  label('M1', ox + w + fs * 1.4, my, ox + w / 2, my);
  label('T1', tx, oy + H - w - fs * 1.4, tx, oy + H - w / 2);
  if (g.frame.railYsMm.length) {
    const y = g.frame.railYsMm[0];
    label('TI1', ox + W * 0.55, oy + y + w + fs * 1.3, ox + W * 0.55, oy + y + w / 2);
  }
  if (g.frame.stileXsMm.length) {
    const x = g.frame.stileXsMm[0];
    label('MI1', ox + x + w + fs * 1.4, oy + H * 0.35, ox + x + w / 2, oy + H * 0.35);
  }
  if (g.bars && g.bars.count > 0) {
    const o = g.frame.openings[0];
    const mid = g.bars.xsMm[Math.floor(g.bars.count / 2)] + g.bars.widthMm / 2;
    if (g.bars.orientation === 'h') {
      // Vantail large : lisse du bas, au milieu, loin de M1, T1 et de la serrure.
      const yl = wide ? g.bars.xsMm[Math.floor(g.bars.count * 0.3)] + g.bars.widthMm / 2 : mid;
      label(g.bars.mark ?? 'L1', ox + o.x + o.w * (wide ? 0.55 : 0.42), oy + o.y + yl);
      c.text(ox + o.x + fs * 0.3, oy + o.y + fs * 0.5, `${g.bars.count} lisses · vide ${fmt1(g.bars.gapMm)}`, { cls: 'sk-gap', anchor: 'start', size: fs * 0.6 });
    } else {
      label(g.bars.mark ?? 'B1', ox + o.x + mid, oy + o.y + o.h * 0.45);
      c.text(ox + o.x + fs * 0.3, oy + o.y + fs * 0.5, `${g.bars.count} barreaux · vide ${fmt1(g.bars.gapMm)}`, { cls: 'sk-gap', anchor: 'start', size: fs * 0.6 });
    }
  }
  const to = result.sheets.find((s) => s.mark === 'TO1');
  if (to) {
    c.bubble(ox + W * 0.68, oy + H * 0.25, 'TO1');
    c.text(ox + W * 0.68, oy + H * 0.25 - fs * 1.6, `${fmt1(to.widthMm)} × ${fmt1(to.heightMm)} · ${fmt1(to.thicknessMm)}`, { cls: 'sk-dim-text', size: fs * 0.62 });
  }
}

/** Croquis coté d'un cadre seul. */
function frameSketch(result) {
  const g = result.geometry;
  const W = g.widthMm;
  const H = g.heightMm;
  const fs = Math.max(W, H, 700) / 16;
  const c = canvas({ x0: -fs * 3, x1: W + fs * 4.6, y0: -fs * 3.2, y1: H + fs * 1.2, fs });
  c.outside = true;
  drawFrame(c, g, 0, 0, W, H);
  frameChains(c, g, 0, 0, W, H, W + fs * 1.4, -fs * 1.3);
  c.vdim(0, H, W + fs * 3.4, `H = ${fmt1(H)}`, { size: fs * 0.85, force: true });
  c.hdim(0, W, -fs * 2.6, `L = ${fmt1(W)}`, { size: fs * 0.85, force: true });
  frameBubbles(c, result, g, 0, 0, W, H);
  return c.svg(`Cadre ${fmt1(W)} × ${fmt1(H)}, ${g.jointLabel}`);
}

/** Croquis coté d'un portillon ou d'un portail à deux vantaux, entre ses poteaux. */
function gateSketch(result) {
  const g = result.geometry;
  const pw = g.posts ? g.posts.widthMm : 0;
  const O = g.openingMm;
  const H = g.heightMm;
  const gg = g.groundGapMm;
  const top = gg + H;
  const L = g.leafWidthMm;
  const double = g.leaves === 2;
  const fs = Math.max(O + 2 * pw, top, 700) / 16;
  const c = canvas({ x0: -pw - fs * 3, x1: O + pw + fs * 4.8, y0: -fs * 4.4, y1: top + fs * 1.4, fs });
  c.outside = true;
  c.floor(-pw - fs * 1.5, O + pw + fs * 1);
  if (g.posts) {
    for (const x of [-pw, O]) {
      c.rect(x + pw / 2 - g.posts.plate.lengthMm / 2, 0, g.posts.plate.lengthMm, g.posts.plate.thicknessMm, 'sk-plate');
      c.rect(x, g.posts.plate.thicknessMm, pw, g.posts.lengthMm, 'sk-steel');
    }
  }
  const w = g.faceMm;
  const [ox, ox2] = g.leafXsMm;
  for (const x of g.leafXsMm) drawFrame(c, g, x, gg, L, H);
  // Gonds côté poteau, serrure au milieu (deux vantaux) ou côté droit (un vantail).
  for (const f of [0.15, 0.85]) {
    c.rect(ox - g.hingeGapMm, gg + H * f - 25, g.hingeGapMm + w * 0.5, 50, 'sk-hw');
    if (double) c.rect(O - g.hingeGapMm - w * 0.5, gg + H * f - 25, g.hingeGapMm + w * 0.5, 50, 'sk-hw');
  }
  c.rect(ox + L - w - 20, gg + H * 0.55 - 60, 40, 120, 'sk-hw');
  if (double) c.rect(ox2 + w * 0.3, 0, w * 0.4, gg + H * 0.3, 'sk-hw');

  frameChains(c, g, ox, gg, L, H, O + pw + fs * 1.4, -fs * 1.4, [0]);
  c.vdim(0, top, O + pw + fs * 3.4, `${fmt1(top)}`, { cls: 'sk-dim-soft', size: fs * 0.85, force: true });
  c.hdim(0, O, -fs * 2.8, `passage ${fmt1(O)}`, { size: fs * 0.85, force: true });
  c.hdim(0, ox, -fs * 4, fmt1(g.hingeGapMm), { cls: 'sk-dim-soft', size: fs * 0.7 });
  if (double) {
    c.hdim(ox + L, ox2, -fs * 4, fmt1(g.centerGapMm), { cls: 'sk-dim-soft', size: fs * 0.7 });
    c.hdim(ox2 + L, O, -fs * 4, fmt1(g.hingeGapMm), { cls: 'sk-dim-soft', size: fs * 0.7 });
    c.text(ox + L / 2, -fs * 4 + fs * 0.2, `vantail ${fmt1(L)}`, { cls: 'sk-dim-text', size: fs * 0.7 });
    c.text(ox2 + L / 2, -fs * 4 + fs * 0.2, `vantail ${fmt1(L)}`, { cls: 'sk-dim-text', size: fs * 0.7 });
  } else {
    c.hdim(ox + L, O, -fs * 4, fmt1(g.latchGapMm), { cls: 'sk-dim-soft', size: fs * 0.7 });
    c.text(O / 2, -fs * 4 + fs * 0.2, `vantail ${fmt1(L)}`, { cls: 'sk-dim-text', size: fs * 0.7 });
  }
  if (g.posts) {
    const p1 = findPart(result, 'P1');
    c.vdim(g.posts.plate.thicknessMm, g.posts.plate.thicknessMm + g.posts.lengthMm, -pw - fs * 1.1, `P1 ${fmt1(p1.lengthMm)}`, { size: fs * 0.8, force: true });
    c.bubble(-pw - fs * 2.4, fs * 1.4, 'PL1', -pw / 2 - g.posts.plate.lengthMm / 2, g.posts.plate.thicknessMm / 2);
    c.bubble(-pw / 2, top * 0.4, 'P1');
  }
  frameBubbles(c, result, g, ox, gg, L, H);
  c.bubble(ox + w + fs * 1.4, gg + H * 0.15 + fs * 1.3, 'GO1', ox, gg + H * 0.15);
  c.bubble(ox + L - w - fs * 1.4, gg + H * 0.55 + fs * 1.6, 'SE1', ox + L - w, gg + H * 0.55);
  if (double) c.bubble(ox2 + w + fs * 1.6, gg + H * 0.12, 'VE1', ox2 + w * 0.5, gg * 0.5 + H * 0.12);
  const what = double ? `Portail 2 vantaux, passage ${fmt1(O)}, vantaux ${fmt1(L)} × ${fmt1(H)}` : `Portillon, passage ${fmt1(O)}, vantail ${fmt1(L)} × ${fmt1(H)}`;
  return c.svg(what);
}

/** Croquis coté d'une porte : maçonnerie, dormant en cornière, un ou deux ouvrants. */
function doorSketch(result) {
  const g = result.geometry;
  const BW = g.bayWidthMm;
  const BH = g.bayHeightMm;
  const lay = g.layingGapMm;
  const a = g.dormant.faceMm;
  const dW = g.dormant.widthMm;
  const dH = g.dormant.heightMm;
  const LH = g.leafHeightMm;
  const double = g.leaves === 2;
  const fs = Math.max(BW, BH, 700) / 16;
  const c = canvas({ x0: -fs * 3.4, x1: BW + fs * 5.2, y0: -fs * 5.6, y1: BH + fs * 2.4, fs });
  c.outside = true;
  // Maçonnerie (tableaux et linteau)
  c.rect(-fs * 1.2, 0, fs * 1.2, BH + fs, 'sk-wall');
  c.rect(BW, 0, fs * 1.2, BH + fs, 'sk-wall');
  c.rect(0, BH, BW, fs, 'sk-wall');
  c.floor(-fs * 2, BW + fs * 2);
  // Dormant 3 côtés
  c.rect(lay, 0, a, dH, 'sk-steel');
  c.rect(lay + dW - a, 0, a, dH, 'sk-steel');
  c.rect(lay, dH - a, dW, a, 'sk-steel');
  // Ouvrants
  const oy = g.bottomGapMm;
  const [m, s2] = g.leavesGeo;
  for (const lf of g.leavesGeo) drawFrame(c, lf, lf.x, oy, lf.widthMm, LH);
  const ox = m.x;
  const w = g.faceMm;
  const hingeYs = g.hinges === 3 ? [0.1, 0.5, 0.9] : [0.15, 0.85];
  for (const f of hingeYs) {
    c.rect(ox - g.leafGapMm - 4, oy + LH * f - 40, g.leafGapMm + 8, 80, 'sk-hw');
    if (double) c.rect(s2.x + s2.widthMm - 4, oy + LH * f - 40, g.leafGapMm + 8, 80, 'sk-hw');
  }
  const lockY = g.frame.railYsMm.length ? oy + g.frame.railYsMm[0] + w / 2 : oy + 1000;
  c.rect(ox + m.widthMm - w - 20, lockY - 80, 40, 160, 'sk-hw');
  if (double) {
    // Battement sur le principal, verrous haut et bas sur le semi-fixe.
    c.rect(ox + m.widthMm - 10, oy, 30, LH, 'sk-fill');
    for (const y of [oy + 60, oy + LH - 200]) c.rect(s2.x + w * 0.2, y, w * 0.6, 140, 'sk-hw');
  }

  // Chaînes : hauteurs de l'ouvrant, puis dormant et baie ; largeurs en dessous.
  frameChains(c, m, ox, oy, m.widthMm, LH, BW + fs * 2, -fs * 1.4, [0, dH]);
  c.vdim(0, BH, BW + fs * 4.1, `baie ${fmt1(BH)}`, { size: fs * 0.8, force: true });
  if (double) {
    c.hdim(s2.x, s2.x + s2.widthMm, -fs * 1.4, fmt1(s2.widthMm), { cls: 'sk-dim-soft', size: fs * 0.75, force: true });
  }
  c.hdim(lay, lay + dW, -fs * 2.8, `dormant ${fmt1(dW)}`, { cls: 'sk-dim-soft', size: fs * 0.8, force: true });
  c.hdim(0, BW, -fs * 4.2, `baie ${fmt1(BW)}`, { size: fs * 0.8, force: true });
  c.hdim(0, lay, -fs * 5.3, fmt1(lay), { cls: 'sk-dim-soft', size: fs * 0.65 });
  c.vdim(0, dH, -fs * 1.8, `D1 ${fmt1(findPart(result, 'D1').lengthMm)}`, { size: fs * 0.8, force: true });

  frameBubbles(c, result, m, ox, oy, m.widthMm, LH);
  c.bubble(lay + dW * 0.62, dH + fs * 1.3, 'D2', lay + dW * 0.62, dH - a / 2);
  c.text(lay + dW * 0.62 + fs * 1.1, dH + fs * 1.05, fmt1(findPart(result, 'D2').lengthMm), { cls: 'sk-dim-text', anchor: 'start', size: fs * 0.7 });
  c.bubble(lay + a / 2, dH * 0.5, 'D1');
  c.bubble(ox + w + fs * 1.4, oy + LH * hingeYs[0] + fs * 1.3, 'PA1', ox, oy + LH * hingeYs[0]);
  c.bubble(ox + m.widthMm - w - fs * 1.4, lockY - fs * 1.9, 'SE1', ox + m.widthMm - w, lockY);
  if (double) {
    c.bubble(ox + m.widthMm - fs * 1.2, oy + LH * 0.72, 'BT1', ox + m.widthMm + 5, oy + LH * 0.72);
    c.bubble(s2.x + w + fs * 1.3, oy + LH - 130, 'VE1', s2.x + w * 0.5, oy + LH - 130);
  }
  const what = double
    ? `Porte 2 vantaux, baie ${fmt1(BW)} × ${fmt1(BH)}, ouvrants ${fmt1(m.widthMm)} et ${fmt1(s2.widthMm)} × ${fmt1(LH)}`
    : `Porte, baie ${fmt1(BW)} × ${fmt1(BH)}, ouvrant ${fmt1(m.widthMm)} × ${fmt1(LH)}`;
  return c.svg(what);
}

/**
 * @param {object} result résultat d'un gabarit cadre, portillon ou porte
 * @returns {string} élément <svg>
 */
export function menuiserieSketch(result) {
  if (result.type === 'gate') return gateSketch(result);
  if (result.type === 'door') return doorSketch(result);
  return frameSketch(result);
}
