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

// ---------------------------------------------------------------------------
// Petit outil de dessin : coordonnées en mm (x le long de l'ouvrage, y depuis le sol).

function canvas({ x0, x1, y0, y1, fs }) {
  const X = (x) => r1(x - x0);
  const Y = (y) => r1(y1 - y);
  const sw = fs / 9;
  const out = [];
  const c = {
    fs,
    sw,
    X,
    Y,
    out,
    rect(x, y, w, h, cls, extra = '') {
      out.push(`<rect class="${cls}" x="${X(x)}" y="${Y(y + h)}" width="${r1(w)}" height="${r1(h)}"${extra}/>`);
    },
    line(xa, ya, xb, yb, cls, width = sw) {
      out.push(`<line class="${cls}" x1="${X(xa)}" y1="${Y(ya)}" x2="${X(xb)}" y2="${Y(yb)}" stroke-width="${r1(width)}"/>`);
    },
    text(x, y, s, { cls = 'sk-text', anchor = 'middle', size = fs, rotate = false } = {}) {
      const tx = X(x);
      const ty = Y(y);
      const tr = rotate ? ` transform="rotate(-90 ${tx} ${ty})"` : '';
      out.push(`<text class="${cls}" x="${tx}" y="${ty}" font-size="${r1(size)}" text-anchor="${anchor}"${tr}>${s}</text>`);
    },
    // Largeur approximative d'un texte, pour savoir s'il tient entre deux traits.
    width(s, size = fs) {
      return String(s).length * size * 0.56;
    },
    // Cote horizontale : ligne, deux traits obliques, texte au-dessus (rien s'il ne tient pas, sauf force).
    hdim(xa, xb, y, label, { cls = 'sk-dim', size = fs * 0.85, force = false } = {}) {
      c.line(xa, y, xb, y, cls);
      c.tick(xa, y, cls);
      c.tick(xb, y, cls);
      if (label !== null && (force || c.width(label, size) < Math.abs(xb - xa) * 0.95)) {
        c.text((xa + xb) / 2, y + size * 0.3, label, { cls: cls === 'sk-dim' ? 'sk-text' : 'sk-dim-text', size });
        return true;
      }
      return false;
    },
    // Cote verticale : texte tourné, à gauche de la ligne.
    vdim(ya, yb, x, label, { cls = 'sk-dim', size = fs * 0.85, force = false } = {}) {
      c.line(x, ya, x, yb, cls);
      c.tick(x, ya, cls);
      c.tick(x, yb, cls);
      if (label === null) return false;
      const textCls = cls === 'sk-dim' ? 'sk-text' : 'sk-dim-text';
      if (force || c.width(label, size) < Math.abs(yb - ya) * 0.95) {
        c.text(x - size * 0.3, (ya + yb) / 2, label, { cls: textCls, size, rotate: true });
      } else {
        // Trop court pour écrire le long du trait : le texte se met à droite, à plat.
        c.text(x + size * 0.45, (ya + yb) / 2 - size * 0.35, label, { cls: textCls, size: size * 0.9, anchor: 'start' });
      }
      return true;
    },
    // Trait oblique d'extrémité de cote, à la façon des plans d'atelier.
    tick(x, y, cls) {
      const t = fs * 0.28;
      out.push(`<line class="${cls}" x1="${X(x - t)}" y1="${Y(y - t)}" x2="${X(x + t)}" y2="${Y(y + t)}" stroke-width="${r1(sw)}"/>`);
    },
    // Bulle de repère : cercle blanc, repère au centre, trait vers la pièce (facultatif).
    bubble(x, y, mark, toX = null, toY = null, k = 1) {
      const big = mark.length > 2;
      const u = fs * k;
      if (toX !== null) c.line(x, y, toX, toY, 'sk-leader', sw * 0.8);
      out.push(`<circle class="sk-bubble" cx="${X(x)}" cy="${Y(y)}" r="${r1(u * (big ? 0.95 : 0.8))}" stroke-width="${r1(sw * k)}"/>`);
      c.text(x, y - u * 0.27, mark, { cls: 'sk-mark', size: u * (big ? 0.68 : 0.8) });
    },
    floor(xa, xb) {
      out.push(`<line class="sk-floor" x1="${X(xa)}" y1="${Y(0)}" x2="${X(xb)}" y2="${Y(0)}" stroke-width="${r1(sw)}" stroke-dasharray="${r1(fs / 2)} ${r1(fs / 4)}"/>`);
    },
    svg(label) {
      return `<svg class="sketch" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(x1 - x0)} ${r1(y1 - y0)}" role="img" aria-label="${label}">${out.join('')}</svg>`;
    },
  };
  return c;
}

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
  const fs = Math.max(1500, L) / 15;
  const c = canvas({ x0: -fs * 2.7, x1: L + fs * 0.8, y0: -fs * 2.6, y1: H + fs * 4.4, fs });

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
  c.line(axes[0], yE, axes[axes.length - 1], yE, 'sk-dim');
  for (const ax of axes) c.tick(ax, yE, 'sk-dim');
  const one = fmt1(g.spacingMm);
  if (c.width(one, fs * 0.85) < g.spacingMm * 0.95) {
    for (let t = 0; t < g.spans; t++) c.text((axes[t] + axes[t + 1]) / 2, yE + fs * 0.3, one, { size: fs * 0.85 });
  } else {
    c.text(L / 2, yE + fs * 0.3, `${g.spans} × ${one} entre axes`, { size: fs * 0.85 });
  }

  c.hdim(0, L, -fs * 1.6, `L = ${fmtNumber(L)}`, { size: fs, force: true });
  // Ouvrage long et bas : le texte de hauteur et les bulles se règlent sur la hauteur dessinée.
  const hLabel = `H = ${fmtNumber(H)}`;
  c.vdim(0, H, -fs * 1.4, hLabel, { size: Math.min(fs, (H * 0.95) / (hLabel.length * 0.56)), force: true });
  const k = Math.min(1, (H * 0.22) / fs);

  // Repères des poteaux : bulles à mi-hauteur. Ouvrage long : les extrémités et un poteau courant.
  const endMark = g.fill === 'rails' && g.corner === 'elbow' && axes.length > 2 ? 'P2' : 'P1';
  axes.forEach((ax, i) => {
    const end = i === 0 || i === axes.length - 1;
    if (axes.length > 6 && !end && i !== 1) return;
    c.bubble(ax, H * 0.5, end ? endMark : 'P1', null, null, k);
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
  const g = guardrail.geometry;
  const H = g.heightMm;
  const P = g.tubeDiameterMm;
  const ax1 = g.postAxesMm[1];
  const last = g.postAxesMm.length === 2;
  const cutAt = last ? g.lengthMm : ax1 + P / 2 + P * 2.5; // vue coupée un peu après le 2e poteau
  const fs = Math.max(cutAt, 900) / 17;
  const c = canvas({ x0: -fs * 3.4, x1: cutAt + fs * 6.2, y0: -fs * 3.6, y1: H + fs * 2.6, fs });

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
    c.vdim(levels[i], levels[i + 1], xc, fmt1(levels[i + 1] - levels[i]), { size: fs * 0.75 });
  }
  const xa = xc + fs * 2;
  for (const a of sub?.axesMm ?? []) c.vdim(0, a, xa, `axe ${fmt1(a)}`, { cls: 'sk-dim-soft', size: fs * 0.75 });
  c.vdim(0, H, xa + fs * 2, `H = ${fmtNumber(H)}`, { size: fs * 0.85, force: true });

  // Poteau d'extrémité (longueur de coupe) et platine, à gauche.
  const endPost = partOf(guardrail, g.corner === 'elbow' && g.posts > 2 ? 'P2' : 'P1');
  const yTopEnd = g.plate.thicknessMm + g.post.endLengthMm;
  c.vdim(g.plate.thicknessMm, yTopEnd, -fs * 1.1, `${endPost.mark} ${fmtNumber(endPost.lengthMm)}`, { size: fs * 0.8, force: true });

  // Sous le sol : entraxe, puis longueur libre entre poteaux.
  c.hdim(P / 2, ax1, -fs * 1.3, `entraxe ${fmt1(g.spacingMm)}`, { size: fs * 0.8, force: true });
  c.hdim(nu0, nu1, -fs * 2.7, `entre poteaux ${fmt1(nu1 - nu0)}`, { cls: 'sk-dim-soft', size: fs * 0.8, force: true });

  // Vides, au milieu de la travée.
  const edges = [g.clearSpaceMm.bottomMm];
  for (const a of sub?.axesMm ?? []) edges.push(a - sub.diameterMm / 2, a + sub.diameterMm / 2);
  edges.push(top);
  const xm = (nu0 + nu1) / 2;
  for (let i = 0; i < edges.length; i += 2) {
    c.text(xm + fs * 1.6, (edges[i] + edges[i + 1]) / 2 - fs * 0.25, `vide ${fmt1(edges[i + 1] - edges[i])}`, { cls: 'sk-gap', size: fs * 0.7 });
  }

  // Bulles de repère, avec la longueur de coupe à côté quand elle n'est pas déjà cotée.
  const yMid = yTopEnd * 0.45;
  c.bubble(P + fs * 1.3, yMid, endPost.mark, P, yMid);
  const p1 = partOf(guardrail, 'P1');
  if (!last && p1 !== endPost) {
    c.bubble(nu1 - fs * 1.3, H * 0.3, 'P1', nu1, H * 0.3);
    c.text(nu1 - fs * 1.3, H * 0.3 - fs * 1.7, fmtNumber(p1.lengthMm), { cls: 'sk-dim-text', size: fs * 0.7 });
  }
  const mc = partOf(guardrail, 'MC');
  c.bubble(xm - fs * 2.6, H + fs * 1.4, mc.mark, xm - fs * 2.6, H);
  if (sub) {
    const a = sub.axesMm[0];
    const sl = partOf(guardrail, 'SL');
    c.bubble(xm - fs * 3.2, a + fs * 1.4, sl.mark, xm - fs * 3.2, a);
    c.text(xm - fs * 2, a + fs * 1.15, `coupe ${fmtNumber(sl.lengthMm)}`, { cls: 'sk-dim-text', anchor: 'start', size: fs * 0.7 });
  }
  if (plinth) {
    const pt = partOf(guardrail, 'PT');
    const yp = plinth.bottomMm + plinth.heightMm / 2;
    c.bubble(xm - fs * 3.2, yp, pt.mark);
    c.text(xm - fs * 2, yp - fs * 0.25, `coupe ${fmtNumber(pt.lengthMm)}`, { cls: 'sk-dim-text', anchor: 'start', size: fs * 0.7 });
  }
  c.bubble(-fs * 2.3, g.plate.thicknessMm + fs * 1.2, 'PL1', P / 2 - g.plate.lengthMm / 2, g.plate.thicknessMm / 2);
  if (g.corner === 'elbow') {
    const R = g.elbowRadiusMm;
    const cx = P / 2 + R;
    const cy = H - P / 2 - R;
    const mx = cx - R * Math.SQRT1_2;
    const my = cy + R * Math.SQRT1_2;
    c.bubble(mx - fs * 1.6, my + fs * 1.6, 'CD1', mx, my);
    c.text(mx + fs * 0.8, my - fs * 0.9, `R ${fmtNumber(R)}`, { cls: 'sk-dim-text', anchor: 'start', size: fs * 0.75 });
  }
  return c.svg('Travée type cotée');
}

function balustersDetail(guardrail) {
  const g = guardrail.geometry;
  const H = g.heightMm;
  const P = g.post.widthMm;
  const ax1 = g.postAxesMm[1];
  const last = g.postAxesMm.length === 2;
  const cutAt = last ? g.lengthMm : ax1 + P / 2 + 120;
  const fs = Math.max(cutAt, 900) / 17;
  const c = canvas({ x0: -fs * 3.2, x1: cutAt + fs * 4, y0: -fs * 6.4, y1: H + fs * 2.6, fs });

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
    c.vdim(levels[i], levels[i + 1], xc, fmtNumber(levels[i + 1] - levels[i]), { size: fs * 0.75 });
  }
  c.vdim(0, H, xc + fs * 2, `H = ${fmtNumber(H)}`, { size: fs * 0.85, force: true });
  const p1 = partOf(guardrail, 'P1');
  c.vdim(g.plate.thicknessMm, g.plate.thicknessMm + g.post.lengthMm, -fs * 1.1, `P1 ${fmtNumber(p1.lengthMm)}`, { size: fs * 0.8, force: true });

  // Sous le sol : entraxe, lisse basse (= longueur libre), traçage des barreaux depuis le nu du poteau.
  const nu0 = P;
  c.hdim(P / 2, ax1, -fs * 1.3, `entraxe ${fmt1(g.spacingMm)}`, { size: fs * 0.8, force: true });
  c.hdim(nu0, nu0 + br.lengthMm, -fs * 2.7, `LB1 ${fmtNumber(br.lengthMm)}`, { cls: 'sk-dim-soft', size: fs * 0.8, force: true });
  const yt = -fs * 3.6;
  c.line(nu0, yt, nu0 + br.lengthMm, yt, 'sk-dim-soft');
  c.tick(nu0, yt, 'sk-dim-soft');
  for (const m of b.marksMm) {
    c.tick(nu0 + m, yt, 'sk-dim-soft');
    c.text(nu0 + m + fs * 0.22, yt - fs * 0.3, fmtNumber(m), { cls: 'sk-dim-text', anchor: 'end', size: fs * 0.6, rotate: true });
  }
  c.text(nu0, -fs * 6, `traçage depuis le nu du poteau · vide ${fmtNumber(b.gapMm, 1)}`, { cls: 'sk-gap', anchor: 'start', size: fs * 0.65 });

  const xm = nu0 + br.lengthMm / 2;
  c.bubble(nu0 + fs * 1.3, H * 0.3, 'P1', nu0, H * 0.3);
  c.bubble(xm, H + fs * 1.4, partOf(guardrail, 'MC').mark, xm, H);
  c.bubble(xm + fs * 2, yb + fs * 1.6, 'LB1', xm + fs * 2, yb);
  if (b.perSpan > 0) {
    const xb = nu0 + b.marksMm[Math.floor(b.perSpan / 2)] + b.widthMm / 2;
    c.bubble(xb, yb + b.lengthMm * 0.55, 'B1');
    c.text(xb, yb + b.lengthMm * 0.55 - fs * 1.7, fmtNumber(partOf(guardrail, 'B1').lengthMm), { cls: 'sk-dim-text', size: fs * 0.7 });
  }
  c.bubble(-fs * 2.3, g.plate.thicknessMm + fs * 1.2, 'PL1', P / 2 - g.plate.lengthMm / 2, g.plate.thicknessMm / 2);
  return c.svg('Travée type cotée');
}

/** Ancienne entrée (v0.1) : la vue d'ensemble. */
export const guardrailSketch = guardrailOverview;

// Cote au dixième, sans « ,0 » inutile : 10 ; 429,9 ; 60,3.
function fmt1(x) {
  return fmtNumber(Math.round(x * 10) / 10);
}

// Coordonnées arrondies au dixième : texte SVG plus court, sans perte visible.
function r1(x) {
  return Math.round(x * 10) / 10;
}
