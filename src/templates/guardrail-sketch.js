// Croquis coté du garde-corps, en élévation, sous forme de texte SVG.
//
// Code pur : la géométrie et les pièces viennent de computeGuardrail (guardrail.js),
// aucune cote n'est recalculée ici. Le texte SVG se teste sans navigateur. Les
// couleurs viennent des classes CSS sk-* (src/ui/styles.css).
//
// Deux vues (v0.11, 05/12/2026) :
//   - vue d'ensemble : poteaux repérés, chaîne des entraxes, tronçons de main
//     courante, longueur et hauteur totales ;
//   - travée type à grande échelle, lisible quelle que soit la longueur : toutes
//     les cotes de hauteur depuis le sol, longueurs de coupe, rayon du coude,
//     traçage des barreaux, et une bulle de repère sur chaque pièce.

import { fmtNumber } from '../core/format.js';
import { canvas, fmt1, r1, fitFs } from './sketch-kit.js';
import { fishmouth, halfMm } from '../core/fishmouth.js';

// Profondeur du creux d'une gueule de loup : la cote utile à la meuleuse.
const creuxOf = (f) => `creux ${fmt1(halfMm(fishmouth({ branchDiameterMm: f.branchDiameterMm, mainDiameterMm: f.mainDiameterMm }).depthMaxMm))}`;

// Pièce de la liste d'après le début de son repère (« SL » → SL1).
function partOf(guardrail, prefix) {
  return guardrail.parts.find((p) => p.mark === prefix) ?? guardrail.parts.find((p) => p.mark.startsWith(prefix));
}

// ---------------------------------------------------------------------------
// Ossature commune : poteaux, platines, remplissage d'une travée, main courante.

function drawPosts(c, g, upTo = Infinity) {
  const rails = g.fill === 'rails';
  const P = rails ? g.tubeDiameterMm : g.post.widthMm;
  g.postAxesMm.forEach((ax, i) => {
    if (ax > upTo + 1) return;
    const end = i === 0 || i === g.postAxesMm.length - 1;
    const len = rails && end ? g.post.endLengthMm : g.post.lengthMm;
    c.rect(ax - g.plate.lengthMm / 2, 0, g.plate.lengthMm, g.plate.thicknessMm, 'sk-plate');
    c.rect(ax - P / 2, g.plate.thicknessMm, P, len, 'sk-steel');
  });
}

function drawSpanFill(c, g, t, cutAt = Infinity) {
  if (t >= g.spans) return;
  if (g.fill === 'rails') {
    const P = g.tubeDiameterMm;
    const nu = g.postAxesMm[t] + P / 2;
    const w = Math.min(g.spacingMm - P, cutAt - nu);
    if (w <= 0) return;
    for (const a of g.subRails?.axesMm ?? []) {
      c.rect(nu, a - g.subRails.diameterMm / 2, w, g.subRails.diameterMm, 'sk-steel', ` rx="${r1(g.subRails.diameterMm / 2)}"`);
    }
    if (g.plinth) c.rect(nu, g.plinth.bottomMm, w, g.plinth.heightMm, 'sk-fill');
  } else {
    const P = g.post.widthMm;
    const nu = g.postAxesMm[t] + P / 2;
    const w = Math.min(g.bottomRail.lengthMm, cutAt - nu);
    if (w <= 0) return;
    c.rect(nu, g.bottomRail.bottomMm, w, g.bottomRail.heightMm, 'sk-steel');
    const yb = g.bottomRail.bottomMm + g.bottomRail.heightMm;
    for (const m of g.balusters.marksMm) {
      if (nu + m + g.balusters.widthMm <= cutAt) c.rect(nu + m, yb, g.balusters.widthMm, g.balusters.lengthMm, 'sk-fill');
    }
  }
}

function drawHandrail(c, g, to = Infinity) {
  const H = g.heightMm;
  const L = g.lengthMm;
  if (g.fill !== 'rails') {
    c.rect(0, H - g.handrail.heightMm, Math.min(L, to), g.handrail.heightMm, 'sk-steel');
    return;
  }
  const P = g.tubeDiameterMm;
  if (g.corner !== 'elbow') {
    c.rect(0, H - P, Math.min(L, to), P, 'sk-steel', ` rx="${r1(P / 2)}"`);
    return;
  }
  const R = g.elbowRadiusMm;
  c.rect(g.handrail.startMm, H - P, Math.min(g.handrail.endMm, to) - g.handrail.startMm, P, 'sk-steel');
  // Coudes : quart de tore de rayon R à l'axe.
  const Ro = R + P / 2;
  const Ri = R - P / 2;
  const cy = H - P / 2 - R;
  const { X, Y } = c;
  const cl = P / 2 + R;
  c.out.push(`<path class="sk-elbow" d="M${X(cl - Ro)} ${Y(cy)} A${r1(Ro)} ${r1(Ro)} 0 0 1 ${X(cl)} ${Y(cy + Ro)} L${X(cl)} ${Y(cy + Ri)} A${r1(Ri)} ${r1(Ri)} 0 0 0 ${X(cl - Ri)} ${Y(cy)} Z"/>`);
  if (to >= L) {
    const cr = L - P / 2 - R;
    c.out.push(`<path class="sk-elbow" d="M${X(cr)} ${Y(cy + Ro)} A${r1(Ro)} ${r1(Ro)} 0 0 1 ${X(cr + Ro)} ${Y(cy)} L${X(cr + Ri)} ${Y(cy)} A${r1(Ri)} ${r1(Ri)} 0 0 0 ${X(cr)} ${Y(cy + Ri)} Z"/>`);
  }
}

// ---------------------------------------------------------------------------
// Vue d'ensemble

/**
 * @param {object} guardrail résultat de computeGuardrail
 * @returns {string} élément <svg>
 */
export function guardrailOverview(guardrail) {
  const g = guardrail.geometry;
  const L = g.lengthMm;
  const H = g.heightMm;
  const fs = fitFs({ w: Math.max(1500, L), h: H, mx: 3.5, my: 7 });
  // Ouvrage long et bas : bulles des poteaux sous le sol, hauteur écrite à plat.
  const k = Math.min(1, (H * 0.22) / fs);
  const low = k < 0.6;
  const c = canvas({ x0: -fs * (low ? 5.7 : 2.7), x1: L + fs * 0.8, y0: -fs * (low ? 4.4 : 2.6), y1: H + fs * 4.8, fs });

  c.floor(-fs * 1.2, L + fs * 0.8);
  drawPosts(c, g);
  for (let t = 0; t < g.spans; t++) drawSpanFill(c, g, t);
  drawHandrail(c, g);
  for (const j of g.handrail.jointsMm) c.line(j, H - fs * 0.6, j, H + fs * 1.2, 'sk-joint', c.sw * 2);

  // Rangée 1 au-dessus : tronçons de main courante, avec leur repère et leur longueur de coupe.
  const ends = [g.handrail.startMm, ...g.handrail.jointsMm, g.handrail.endMm];
  const yMc = H + fs * 1.4;
  ends.slice(0, -1).forEach((xa, i) => {
    const len = g.handrail.lengthsMm[i];
    const mark = guardrail.parts.find((p) => p.mark.startsWith('MC') && p.lengthMm === len)?.mark ?? 'MC';
    if (!c.hdim(xa, ends[i + 1], yMc, `${mark} ${fmtNumber(len)}`, { cls: 'sk-dim-soft' })) {
      c.text((xa + ends[i + 1]) / 2, yMc + fs * 0.3, mark, { cls: 'sk-dim-text', size: fs * 0.7 });
    }
  });

  // Rangée 2 : chaîne des entraxes, d'un axe de poteau extrême à l'autre.
  const yE = H + fs * 3;
  const axes = g.postAxesMm;
  c.line(axes[0], yE, axes[axes.length - 1], yE, 'sk-dim', c.sw * 0.7);
  for (const ax of axes) c.tick(ax, yE, 'sk-dim');
  const one = fmt1(g.spacingMm);
  if (c.width(one, fs * 0.85) < g.spacingMm * 0.95) {
    for (let t = 0; t < g.spans; t++) c.text((axes[t] + axes[t + 1]) / 2, yE + fs * 0.3, one, { size: fs * 0.85 });
  } else {
    c.text(L / 2, yE + fs * 0.75, `${g.spans} × ${one} entre axes`, { size: fs * 0.85 });
  }

  c.hdim(0, L, -fs * (low ? 3.3 : 1.6), `L = ${fmtNumber(L)}`, { size: fs, force: true });
  const hLabel = `H = ${fmtNumber(H)}`;
  if (low) {
    c.vdim(0, H, -fs * 1.4, null);
    c.text(-fs * 1.9, H / 2 - fs * 0.3, hLabel, { anchor: 'end', size: fs * 0.8 });
  } else {
    c.vdim(0, H, -fs * 1.4, hLabel, { size: Math.min(fs, (H * 0.95) / (hLabel.length * 0.56)), force: true });
  }

  // Repères des poteaux : bulles à mi-hauteur. Ouvrage long : les extrémités et un poteau courant.
  const endMark = g.fill === 'rails' && g.corner === 'elbow' && axes.length > 2 ? 'P2' : 'P1';
  const shown = g.spacingMm < fs * 1.8 ? 2 : 1; // poteau courant repéré, assez loin de l'extrémité
  axes.forEach((ax, i) => {
    const end = i === 0 || i === axes.length - 1;
    if (axes.length > 6 && !end && i !== shown) return;
    if (low) c.bubble(ax, -fs * 1.4, end ? endMark : 'P1', ax, 0);
    else c.bubble(ax, H * 0.5, end ? endMark : 'P1', null, null, k);
  });

  const what = g.fill === 'balusters'
    ? `${g.balusters.perSpan * g.spans} barreaux`
    : `${g.subRails ? g.subRails.count : 0} sous-lisse(s) par travée${g.plinth ? ', plinthe' : ''}`;
  return c.svg(`Vue d'ensemble : ${g.posts} poteaux, ${what}`);
}

// ---------------------------------------------------------------------------
// Travée type

/**
 * Première travée, avec son poteau d'extrémité, à grande échelle.
 * @param {object} guardrail résultat de computeGuardrail
 * @returns {string} élément <svg>
 */
export function guardrailSpanDetail(guardrail) {
  return guardrail.geometry.fill === 'rails' ? railsDetail(guardrail) : balustersDetail(guardrail);
}

function railsDetail(guardrail) {
  // Premier tracé pour mesurer les petites cotes écrites à plat dans la chaîne de
  // droite, second tracé avec les cotes d'axe et « H = » juste après elles.
  const probe = railsDetailDraw(guardrail, 0);
  const need = probe.flatRight + probe.fs * 1.1 - probe.xa;
  return need > 0 ? railsDetailDraw(guardrail, need).svg : probe.svg;
}

function railsDetailDraw(guardrail, dx) {
  const g = guardrail.geometry;
  const H = g.heightMm;
  const P = g.tubeDiameterMm;
  const ax1 = g.postAxesMm[1];
  const last = g.postAxesMm.length === 2;
  const cutAt = last ? g.lengthMm : ax1 + P / 2 + P * 2.5; // vue coupée un peu après le 2e poteau
  const nAx = Math.max(1, g.subRails?.axesMm.length ?? 0);
  const fs = fitFs({ w: Math.max(cutAt, 900), h: H, mx: 10.6 + 1.5 * (nAx - 1), my: 6.2 });
  // Une cote d'axe par sous-lisse, côte à côte : la place à droite grandit avec leur nombre.
  const nAxes = Math.max(1, g.subRails?.axesMm.length ?? 0);
  // La mention « gueule de loup » en tête du 2e poteau doit tenir à droite.
  const p1Mouth = (guardrail.fishmouths ?? []).some((f) => f.mark === 'P1');
  const x1 = Math.max(cutAt + fs * (6.6 + 1.5 * (nAxes - 1)) + dx, p1Mouth ? ax1 + fs * 8.9 : -Infinity);
  // Place au-dessus pour « creux … » sur la mention de la tête de poteau.
  const c = canvas({ x0: -fs * 3.4, x1, y0: -fs * 3.6, y1: H + fs * (p1Mouth ? 3.4 : 2.6), fs });

  c.floor(-fs * 2, cutAt + fs * 0.5);
  drawPosts(c, g, ax1);
  drawSpanFill(c, g, 0);
  drawSpanFill(c, g, 1, cutAt);
  drawHandrail(c, g, last ? Infinity : cutAt);
  if (!last) c.line(cutAt, -fs * 0.3, cutAt, H + fs * 0.6, 'sk-break', c.sw * 0.8);

  const nu0 = P;
  const nu1 = ax1 - P / 2;
  const sub = g.subRails;
  const plinth = g.plinth;
  const top = H - P;

  // Chaîne verticale à droite : sol, jeu, plinthe, vides, sous-lisses, main courante.
  const xc = cutAt + fs * 1.6;
  const levels = [0];
  if (plinth) levels.push(plinth.bottomMm, plinth.bottomMm + plinth.heightMm);
  for (const a of sub?.axesMm ?? []) levels.push(a - sub.diameterMm / 2, a + sub.diameterMm / 2);
  levels.push(top, H);
  for (let i = 0; i < levels.length - 1; i++) {
    c.vdim(levels[i], levels[i + 1], xc, fmt1(levels[i + 1] - levels[i]), { size: fs * 0.85, ext: cutAt + fs * 0.15 });
  }
  const xa = xc + fs * 2.4 + dx; // les petites cotes de la chaîne s'écrivent à plat entre les deux
  (sub?.axesMm ?? []).forEach((a, i) => c.vdim(0, a, xa + i * fs * 1.5, `axe ${fmt1(a)}`, { cls: 'sk-dim-aux', size: fs * 0.85, force: true }));
  c.vdim(0, H, xa + fs * (2 + 1.5 * (nAxes - 1)), `H = ${fmtNumber(H)}`, { size: fs * 0.85, force: true });

  // Poteau d'extrémité (longueur de coupe) et platine, à gauche.
  const endPost = partOf(guardrail, g.corner === 'elbow' && g.posts > 2 ? 'P2' : 'P1');
  const yTopEnd = g.plate.thicknessMm + g.post.endLengthMm;
  c.vdim(g.plate.thicknessMm, yTopEnd, -fs * 1.1, `${endPost.mark} ${fmtNumber(endPost.lengthMm)}`, { size: fs * 0.8, force: true });

  // Sous le sol : entraxe, puis longueur libre entre poteaux.
  c.hdim(P / 2, ax1, -fs * 1.3, `entraxe ${fmt1(g.spacingMm)}`, { size: fs * 0.8, force: true, ext: -fs * 0.2 });
  c.hdim(nu0, nu1, -fs * 2.7, `entre poteaux ${fmt1(nu1 - nu0)}`, { cls: 'sk-dim-aux', size: fs * 0.8, force: true });

  // Vides, au milieu de la travée.
  const edges = [g.clearSpaceMm.bottomMm];
  for (const a of sub?.axesMm ?? []) edges.push(a - sub.diameterMm / 2, a + sub.diameterMm / 2);
  edges.push(top);
  const xm = (nu0 + nu1) / 2;
  // Zones déjà prises par les bulles et leurs textes : les « vide » s'écrivent ailleurs.
  const busy = [];
  const take = (x0, x1, y0, y1) => busy.push({ x0, x1, y0, y1 });
  const takeBubble = (x, y, r = fs * 0.85) => take(x - r, x + r, y - r, y + r);
  const takeText = (x, y, t, size, anchor = 'start') => {
    const w = c.width(t, size);
    const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    take(x0, x0 + w, y - size * 0.25, y + size * 0.85);
  };

  // Bulles de repère, avec la longueur de coupe à côté quand elle n'est pas déjà cotée.
  const mc = partOf(guardrail, 'MC');
  c.bubble(xm - fs * 2.6, H + fs * 1.4, mc.mark, xm - fs * 2.6, H);
  takeBubble(xm - fs * 2.6, H + fs * 1.4);
  if (sub) {
    const a = sub.axesMm[0];
    const sl = partOf(guardrail, 'SL');
    c.bubble(xm - fs * 3.2, a + fs * 1.4, sl.mark, xm - fs * 3.2, a);
    c.text(xm - fs * 2, a + fs * 1.15, `coupe ${fmtNumber(sl.lengthMm)}`, { cls: 'sk-dim-text', anchor: 'start', size: fs * 0.85 });
    takeBubble(xm - fs * 3.2, a + fs * 1.4);
    takeText(xm - fs * 2, a + fs * 1.15, `coupe ${fmtNumber(sl.lengthMm)}`, fs * 0.85);
  }
  if (plinth) {
    const pt = partOf(guardrail, 'PT');
    const yp = plinth.bottomMm + plinth.heightMm / 2;
    c.bubble(xm - fs * 3.2, yp, pt.mark);
    c.text(xm - fs * 2, yp - fs * 0.25, `coupe ${fmtNumber(pt.lengthMm)}`, { cls: 'sk-dim-text', anchor: 'start', size: fs * 0.85 });
    takeBubble(xm - fs * 3.2, yp);
    takeText(xm - fs * 2, yp - fs * 0.25, `coupe ${fmtNumber(pt.lengthMm)}`, fs * 0.85);
  }
  c.bubble(-fs * 2.3, g.plate.thicknessMm + fs * 1.2, 'PL1', P / 2 - g.plate.lengthMm / 2, g.plate.thicknessMm / 2);
  let elbowLabel = null; // rayon du coude, écrit après les pastilles (il a plus de places possibles)
  if (g.corner === 'elbow') {
    const R = g.elbowRadiusMm;
    const cx = P / 2 + R;
    const cy = H - P / 2 - R;
    const mx = cx - R * Math.SQRT1_2;
    const my = cy + R * Math.SQRT1_2;
    c.bubble(mx - fs * 1.6, my + fs * 1.6, 'CD1', mx, my);
    takeBubble(mx - fs * 1.6, my + fs * 1.6);
    elbowLabel = { mx, my, R };
  }
  // Gueules de loup : pastille à toucher pour ouvrir le développé.
  for (const f of guardrail.fishmouths ?? []) {
    if (f.mark === 'P1') c.pastille(ax1 + fs * 1.5, H + fs * 1.5, 'P1', ax1, H - P * 0.6, { sub: creuxOf(f), subAbove: true });
    if (f.mark === 'SL1' && sub) {
      // Sous la sous-lisse, ou au-dessus si la plinthe ou une rangée de texte prend la place.
      // Côté du 2e poteau d'abord (mention à gauche), sinon côté du 1er (mention à droite) :
      // la sous-lisse a une gueule de loup à chaque bout.
      const a = sub.axesMm[0];
      const lw = c.width('gueule de loup', fs * 0.72);
      // Mention sur deux lignes : « gueule de loup », puis « creux … » dessous.
      const boxOf = ({ x, y, end }) => (end
        ? { x0: x - fs * 1.35 - lw, x1: x + fs * 1.1, y0: y - fs * 1.45, y1: y + fs * 1.1 }
        : { x0: x - fs * 1.1, x1: x + fs * 1.35 + lw, y0: y - fs * 1.45, y1: y + fs * 1.1 });
      const free = (bx) => bx.y0 > fs * 0.2 && bx.y1 < H - P && bx.x0 > nu0 && bx.x1 < nu1 && !busy.some((b) => bx.x0 < b.x1 && b.x0 < bx.x1 && bx.y0 < b.y1 && b.y0 < bx.y1);
      const cands = [];
      const dys = [-1.7, 1.7, -2.5, 2.5, 3.3, 4.1, -3.3, 4.9, -4.1];
      for (const dy of dys) cands.push({ x: nu1 - fs * 1.4, y: a + fs * dy, end: true, to: nu1 });
      for (const dy of dys) cands.push({ x: nu0 + fs * 1.4, y: a + fs * dy, end: false, to: nu0 });
      // Plus loin du poteau, si les deux bouts sont encombrés.
      for (const dy of dys) cands.push({ x: nu1 - fs * 3.2, y: a + fs * dy, end: true, to: nu1 });
      // Aucune place libre (travée très courte) : celle qui recouvre le moins.
      const overlap = (bx) => busy.reduce((sum, b) => sum + Math.max(0, Math.min(bx.x1, b.x1) - Math.max(bx.x0, b.x0)) * Math.max(0, Math.min(bx.y1, b.y1) - Math.max(bx.y0, b.y0)), 0)
        + (bx.x0 < nu0 || bx.x1 > nu1 || bx.y0 < 0 ? 1e12 : 0);
      const spot = cands.find((k) => free(boxOf(k))) ?? cands.reduce((u, v) => (overlap(boxOf(v)) < overlap(boxOf(u)) ? v : u));
      c.pastille(spot.x, spot.y, 'SL1', spot.to, a, { anchor: spot.end ? 'end' : 'start', sub: creuxOf(f) });
      const bx = boxOf(spot);
      take(bx.x0, bx.x1, bx.y0, bx.y1);
    }
  }
  if (elbowLabel) {
    const { mx, my, R } = elbowLabel;
    // Rayon du coude : sous le coude, sinon à droite de la bulle CD1, à la première place libre.
    const rt = `R ${fmtNumber(R)}`;
    const rw = c.width(rt, fs * 0.85);
    const spots = [[mx + fs * 0.8, my - fs * 0.9], [mx - fs * 0.5, my + fs * 1.35], [mx + fs * 0.8, my - fs * 2.2], [P + fs * 0.4, my - fs * 2.2]];
    const freeAt = ([x, y]) => !busy.some((b) => x < b.x1 && b.x0 < x + rw && y - fs * 0.2 < b.y1 && b.y0 < y + fs * 0.75);
    const [rx, ry] = spots.find(freeAt) ?? spots[0];
    c.text(rx, ry, rt, { cls: 'sk-dim-text', anchor: 'start', size: fs * 0.85 });
    takeText(rx, ry, rt, fs * 0.85);
  }
  // Bulle du poteau d'extrémité : vers le milieu de sa hauteur, à la première place libre.
  {
    const xe = P + fs * 1.3;
    const r = fs * 0.85;
    const ys = [];
    for (let k = 0; fs * 1.2 + k * fs * 0.4 <= yTopEnd - fs * 1.2; k++) ys.push(fs * 1.2 + k * fs * 0.4);
    ys.sort((u, v) => Math.abs(u - yTopEnd * 0.45) - Math.abs(v - yTopEnd * 0.45));
    const clearAt = (y) => !busy.some((b) => xe - r < b.x1 && b.x0 < xe + r && y - r < b.y1 && b.y0 < y + r);
    const yE = ys.find(clearAt) ?? yTopEnd * 0.45;
    c.bubble(xe, yE, endPost.mark, P, yE);
    takeBubble(xe, yE);
  }
  // Bulle P1 du 2e poteau et sa longueur dessous : première place libre le long du
  // poteau, en partant du tiers de la hauteur, au-dessus de la cote d'entraxe.
  const p1 = partOf(guardrail, 'P1');
  if (!last && p1 !== endPost) {
    const xb = nu1 - fs * 1.3;
    const len = fmtNumber(p1.lengthMm);
    const lw = c.width(len, fs * 0.85);
    // Longueur sous la bulle, ou à gauche d'elle quand la place manque dessous.
    const boxes = {
      below: (y) => ({ x0: Math.min(xb - fs * 0.9, xb - lw / 2), x1: Math.max(xb + fs * 0.9, xb + lw / 2), y0: y - fs * 2.1, y1: y + fs * 0.9 }),
      left: (y) => ({ x0: xb - fs * 1.2 - lw, x1: xb + fs * 0.9, y0: y - fs * 0.9, y1: y + fs * 0.9 }),
    };
    const clear = (box) => box.x0 > nu0 + fs * 0.2 && !busy.some((b) => box.x0 < b.x1 && b.x0 < box.x1 && box.y0 < b.y1 && b.y0 < box.y1);
    const lo = fs * 2.4;
    const hi = H - P - fs * 1.1;
    const ys = [];
    for (let k = 0; lo + k * fs * 0.4 <= hi; k++) ys.push(lo + k * fs * 0.4);
    ys.sort((u, v) => Math.abs(u - H * 0.3) - Math.abs(v - H * 0.3));
    let mode = 'below';
    let yP = ys.find((y) => clear(boxes.below(y)));
    if (yP === undefined) {
      yP = ys.find((y) => clear(boxes.left(y)));
      mode = 'left';
    }
    if (yP === undefined) {
      // Aucune place libre : la position qui recouvre le moins.
      const overlap = (bx) => busy.reduce((sum, b) => sum + Math.max(0, Math.min(bx.x1, b.x1) - Math.max(bx.x0, b.x0)) * Math.max(0, Math.min(bx.y1, b.y1) - Math.max(bx.y0, b.y0)), 0);
      let best = Infinity;
      for (const y of ys.length ? ys : [H * 0.3]) for (const m of ['below', 'left']) {
        const o = overlap(boxes[m](y));
        if (o < best) { best = o; yP = y; mode = m; }
      }
    }
    c.bubble(xb, yP, 'P1', nu1, yP);
    if (mode === 'below') c.text(xb, yP - fs * 1.7, len, { cls: 'sk-dim-text', size: fs * 0.85 });
    else c.text(xb - fs * 1.05, yP - fs * 0.3, len, { cls: 'sk-dim-text', anchor: 'end', size: fs * 0.85 });
    const bx = boxes[mode](yP);
    take(bx.x0, bx.x1, bx.y0, bx.y1);
  }
  // Vides : au milieu de la travée si la place est libre, sinon à côté ; rien s'il n'y a
  // pas de place (les vides sont égaux, et cotés dans la chaîne de droite).
  for (let i = 0; i < edges.length; i += 2) {
    const t = `vide ${fmt1(edges[i + 1] - edges[i])}`;
    const size = fs * 0.7;
    const w = c.width(t, size);
    const ym = (edges[i] + edges[i + 1]) / 2 - fs * 0.25;
    const lo = edges[i] + fs * 0.15;
    const hi = edges[i + 1] - size - fs * 0.1;
    const free = (x, y) => y >= lo && y <= hi && x - w / 2 >= nu0 + fs * 0.2 && x + w / 2 <= nu1 - fs * 0.2
      && !busy.some((b) => x - w / 2 < b.x1 && b.x0 < x + w / 2 && y - size * 0.25 < b.y1 && b.y0 < y + size * 0.85);
    const cands = [];
    for (const dy of [0, 0.7, -0.7, 1.4, -1.4]) for (const dx of [1.6, 0, 3.2, -1.6, 4.8, -3.2]) cands.push([xm + fs * dx, ym + fs * dy]);
    const spot = cands.find(([x, y]) => free(x, y));
    if (spot) {
      c.text(spot[0], spot[1], t, { cls: 'sk-gap', size });
      takeText(spot[0], spot[1], t, size, 'middle');
    }
  }
  return { svg: c.svg('Travée type cotée'), flatRight: c.flatRight, fs, xa };
}

function balustersDetail(guardrail) {
  const g = guardrail.geometry;
  const H = g.heightMm;
  const P = g.post.widthMm;
  const ax1 = g.postAxesMm[1];
  const last = g.postAxesMm.length === 2;
  const cutAt = last ? g.lengthMm : ax1 + P / 2 + 120;
  const fs = fitFs({ w: Math.max(cutAt, 900), h: H, mx: 7.2, my: 9.7 });
  const c = canvas({ x0: -fs * 3.2, x1: cutAt + fs * 4, y0: -fs * 7.1, y1: H + fs * 2.6, fs });

  c.floor(-fs * 2, cutAt + fs * 0.5);
  drawPosts(c, g, ax1);
  drawSpanFill(c, g, 0);
  drawSpanFill(c, g, 1, cutAt);
  drawHandrail(c, g, cutAt);
  if (!last) c.line(cutAt, -fs * 0.3, cutAt, H + fs * 0.6, 'sk-break', c.sw * 0.8);

  const br = g.bottomRail;
  const b = g.balusters;
  const yb = br.bottomMm + br.heightMm;
  const xc = cutAt + fs * 1.4;
  const levels = [0, br.bottomMm, yb, yb + b.lengthMm, H];
  for (let i = 0; i < levels.length - 1; i++) {
    c.vdim(levels[i], levels[i + 1], xc, fmtNumber(levels[i + 1] - levels[i]), { size: fs * 0.85, ext: cutAt + fs * 0.15 });
  }
  c.vdim(0, H, xc + fs * 2, `H = ${fmtNumber(H)}`, { size: fs * 0.85, force: true });
  const p1 = partOf(guardrail, 'P1');
  c.vdim(g.plate.thicknessMm, g.plate.thicknessMm + g.post.lengthMm, -fs * 1.1, `P1 ${fmtNumber(p1.lengthMm)}`, { size: fs * 0.8, force: true });

  // Sous le sol : entraxe, lisse basse (= longueur libre), traçage des barreaux depuis le nu du poteau.
  const nu0 = P;
  c.hdim(P / 2, ax1, -fs * 1.3, `entraxe ${fmt1(g.spacingMm)}`, { size: fs * 0.8, force: true });
  c.hdim(nu0, nu0 + br.lengthMm, -fs * 2.7, `LB1 ${fmtNumber(br.lengthMm)}`, { cls: 'sk-dim-soft', size: fs * 0.8, force: true });
  const yt = -fs * 3.6;
  c.line(nu0, yt, nu0 + br.lengthMm, yt, 'sk-dim-soft', c.sw * 0.7);
  c.tick(nu0, yt, 'sk-dim-soft');
  for (const m of b.marksMm) {
    c.tick(nu0 + m, yt, 'sk-dim-soft');
    c.text(nu0 + m + fs * 0.22, yt - fs * 0.3, fmtNumber(m), { cls: 'sk-dim-text', anchor: 'end', size: fs * 0.7, rotate: true });
  }
  c.text(nu0, -fs * 6.5, `traçage depuis le nu du poteau · vide ${fmtNumber(b.gapMm, 1)}`, { cls: 'sk-gap', anchor: 'start', size: fs * 0.72 });

  const xm = nu0 + br.lengthMm / 2;
  c.bubble(nu0 + fs * 1.3, H * 0.3, 'P1', nu0, H * 0.3);
  c.bubble(xm, H + fs * 1.4, partOf(guardrail, 'MC').mark, xm, H);
  c.bubble(xm + fs * 2, yb + fs * 1.6, 'LB1', xm + fs * 2, yb);
  if (b.perSpan > 0) {
    const xb = nu0 + b.marksMm[Math.floor(b.perSpan / 2)] + b.widthMm / 2;
    c.bubble(xb, yb + b.lengthMm * 0.55, 'B1');
    c.text(xb, yb + b.lengthMm * 0.55 - fs * 1.7, fmtNumber(partOf(guardrail, 'B1').lengthMm), { cls: 'sk-dim-text', size: fs * 0.85 });
  }
  c.bubble(-fs * 2.3, g.plate.thicknessMm + fs * 1.2, 'PL1', P / 2 - g.plate.lengthMm / 2, g.plate.thicknessMm / 2);
  return c.svg('Travée type cotée');
}

/** Ancienne entrée (v0.1) : la vue d'ensemble. */
export const guardrailSketch = guardrailOverview;
