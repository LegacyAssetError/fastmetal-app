// Croquis cotés des menuiseries : cadre, portillon, porte. Élévation vue de face.
//
// Code pur : la géométrie et les repères viennent du gabarit, aucune cote n'est
// recalculée. Comme pour le garde-corps, deux vues :
//   - le vantail (ou le cadre) à grande échelle, pour le fabriquer : chaîne des
//     hauteurs à droite, des largeurs en dessous, une bulle par pièce avec sa
//     longueur de coupe, traçage des barreaux ou des lisses ;
//   - la vue d'ensemble, pour la pose : passage ou baie, jeux, poteaux, dormant,
//     quincaillerie.

import { canvas, fmt1, fitFs } from './sketch-kit.js';

const findPart = (result, mark) => result.parts.find((p) => p.mark === mark);

// Pose des bulles sans chevauchement : chaque bulle (et sa longueur écrite à
// droite) occupe une boîte ; si la place voulue est prise, on cherche la plus
// proche place libre en décalant à droite, à gauche, en bas puis en haut. Le
// trait de repère part toujours vers la pièce.
function placer(c) {
  const boxes = [];
  const fs = c.fs;
  const hits = (b) => boxes.some((o) => b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1);
  return {
    // Réserve une zone déjà dessinée (bulle posée à la main).
    reserve(x, y, mark, textW = 0) {
      const r = fs * (mark.length > 2 ? 0.95 : 0.8);
      boxes.push({ x0: x - r, x1: x + r + textW, y0: y - r, y1: y + r });
    },
    put(x, y, mark, toX, toY, { text = null, size = fs * 0.85, xMin = -Infinity, xMax = Infinity, yMin = -Infinity, yMax = Infinity } = {}) {
      const r = fs * (mark.length > 2 ? 0.95 : 0.8);
      const gap = fs * (mark.length > 2 ? 1.25 : 1.1);
      const tw = text ? gap - r + c.width(text, size) : 0;
      const box = (px, py) => ({ x0: px - r * 1.1, x1: px + r * 1.1 + tw, y0: py - r * 1.1, y1: py + r * 1.1 });
      const d = fs * 0.6;
      let best = [x, y];
      outer: for (let k = 0; k <= 12; k++) {
        const tries = k === 0 ? [[0, 0]] : [[k * d, 0], [-k * d, 0], [0, -k * d], [0, k * d]];
        for (const [dx, dy] of tries) {
          const px = x + dx;
          const py = y + dy;
          if (px < xMin || px + tw > xMax || py < yMin || py > yMax) continue;
          if (!hits(box(px, py))) {
            best = [px, py];
            break outer;
          }
        }
      }
      const [px, py] = best;
      boxes.push(box(px, py));
      const moved = px !== x || py !== y;
      c.bubble(px, py, mark, toX ?? (moved ? x : null), toY ?? (moved ? y : null));
      if (text) c.text(px + gap, py - fs * 0.25, text, { cls: 'sk-dim-text', anchor: 'start', size });
    },
  };
}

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
  // Les épaisseurs de profil (w) trop courtes pour être écrites ne sont pas cotées :
  // la chaîne donne les ouvertures, le profil est dans la liste sous le croquis.
  const small = (v) => Math.abs(v - w) < 0.5 && c.width(fmt1(v), c.fs * 0.85) > v;
  for (let i = 0; i < levels.length - 1; i++) {
    const v = levels[i + 1] - levels[i];
    if (small(v)) continue;
    c.vdim(levels[i], levels[i + 1], xc, fmt1(v), { size: c.fs * 0.85, ext: ox + W + c.fs * 0.15 });
  }
  const xs = [...new Set([ox, ox + w, ...g.frame.stileXsMm.flatMap((x) => [ox + x, ox + x + w]), ox + W - w, ox + W])].sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) {
    const v = xs[i + 1] - xs[i];
    if (small(v)) continue;
    c.hdim(xs[i], xs[i + 1], yc, fmt1(v), { size: c.fs * 0.85, ext: oy - c.fs * 0.15 });
  }
}


// Bulles du cadre et de son remplissage, avec la longueur de coupe.
// prefix : « S » pour le semi-fixe d'une porte (repères SM1, ST1…).
// colX : cadre étroit, les bulles se rangent en colonne à gauche du cadre (x = colX),
// longueur écrite sous la bulle, trait jusqu'à la pièce.
function frameBubbles(c, result, g, W, H, prefix = '', colX = null, rowY = null) {
  const w = g.faceMm;
  const fs = c.fs;
  // Cadre large et bas (vantail de portail) : la bulle M1 descend pour ne pas toucher T1.
  const wide = W > 0.8 * H && H * 0.2 < w + fs * 3;
  // Avec une traverse intermédiaire, M1 va au milieu de l'ouverture du bas, loin de TI1.
  const o0 = g.frame.openings[0];
  const my = !wide ? H * 0.8 : g.frame.railYsMm.length ? o0.y + o0.h * 0.5 : H * 0.55;
  // Avec des montants intermédiaires, T1 et TI1 vont au milieu d'une ouverture,
  // loin des montants : T1 dans la dernière colonne, TI1 dans la première.
  const cols = [...new Set(g.frame.openings.map((o) => o.x))].sort((p, q) => p - q);
  const half = g.frame.openings[0].w / 2;
  const tx = cols.length > 1 ? cols[cols.length - 1] + half * 0.7 : W * 0.62;
  const tix = cols.length > 1 ? cols[0] + half * 0.7 : W * 0.55;
  // { mark, x, y (position de la bulle dans le cadre), tx, ty (pièce visée), text }
  const items = [];
  const add = (mark, x, y, toX, toY, text = null) => {
    const p = findPart(result, mark);
    if (p) items.push({ mark, x, y, toX, toY, text: text ?? fmt1(p.lengthMm) });
  };
  add(`${prefix}M1`, w + fs * 1.4, my, w / 2, my);
  add(`${prefix}T1`, tx, H - w - fs * 1.4, tx, H - w / 2);
  if (g.frame.railYsMm.length) {
    const y = g.frame.railYsMm[0];
    add(`${prefix}TI1`, tix, y + w + fs * 1.3, tix, y + w / 2);
  }
  if (g.frame.stileXsMm.length) {
    const x = g.frame.stileXsMm[0];
    add(`${prefix}MI1`, x + w + fs * 1.4, H * 0.35, x + w / 2, H * 0.35);
  }
  if (g.bars && g.bars.count > 0) {
    const o = g.frame.openings[0];
    const mid = g.bars.xsMm[Math.floor(g.bars.count / 2)] + g.bars.widthMm / 2;
    if (g.bars.orientation === 'h') {
      const yl = wide ? g.bars.xsMm[Math.floor(g.bars.count * 0.3)] + g.bars.widthMm / 2 : mid;
      add(g.bars.mark, o.x + o.w * (wide ? 0.55 : 0.42), o.y + yl, null, null);
    } else {
      add(g.bars.mark, o.x + mid, o.y + o.h * 0.45, null, null);
    }
  }
  const to = result.sheets.find((s) => s.mark === `${prefix}TO1`);
  const toText = to ? `${fmt1(to.widthMm)} × ${fmt1(to.heightMm)} · ép. ${fmt1(to.thicknessMm)}` : '';

  if (rowY !== null) {
    // Cadre très plat : bulles en ligne au-dessus, de gauche à droite, trait vers la pièce.
    if (to) items.push({ mark: to.mark, x: W * 0.5, y: H * 0.5, toX: W * 0.5, toY: H * 0.5, text: toText });
    items.sort((p, q) => p.x - q.x);
    let next = -Infinity;
    for (const it of items) {
      const r = fs * (it.mark.length > 2 ? 0.95 : 0.8);
      const x = Math.max(it.x, next + r);
      const gap = fs * (it.mark.length > 2 ? 1.25 : 1.1);
      c.bubble(x, rowY, it.mark, it.toX ?? it.x, it.toY ?? it.y);
      c.text(x + gap, rowY - fs * 0.25, it.text, { cls: 'sk-dim-text', anchor: 'start', size: fs * 0.85 });
      next = x + gap + c.width(it.text, fs * 0.85) + fs * 0.5;
    }
    c.rowRight = next;
    return;
  }
  if (colX === null) {
    const pl = placer(c);
    // Cotes de la tôle d'abord : écrites sous sa bulle, elles occupent la place.
    if (to) {
      c.bubble(W * 0.5, H * 0.25, to.mark);
      c.text(W * 0.5, H * 0.25 - fs * 1.7, toText, { cls: 'sk-dim-text', size: fs * 0.62 });
      pl.reserve(W * 0.5, H * 0.25, to.mark);
      const tw = c.width(toText, fs * 0.62);
      pl.reserve(W * 0.5 - tw / 2, H * 0.25 - fs * 1.9, 'xx', tw);
    }
    for (const it of items) pl.put(it.x, it.y, it.mark, it.toX, it.toY, { text: it.text, xMin: w * 0.5, xMax: W + fs * 1.2, yMin: fs * 0.3, yMax: H + fs * 0.3 });
    return;
  }
  // Colonne : de haut en bas, au moins 2,8 fs entre deux bulles (bulle + longueur dessous).
  if (to) items.push({ mark: to.mark, x: W * 0.5, y: H * 0.25, toX: W * 0.5, toY: H * 0.25, text: toText, sheet: true });
  items.sort((p, q) => q.y - p.y);
  let last = Infinity;
  const ys = items.map((it) => (last = Math.min(it.y, last - fs * 2.8)));
  // Petit cadre : la colonne remonte (jusqu'au-dessus du cadre) pour ne pas descendre dans les cotes.
  const floor = -fs * 0.6;
  const lift = Math.min(Math.max(0, floor - ys[ys.length - 1]), Math.max(0, H + fs * 0.2 - ys[0]));
  items.forEach((it, i) => {
    const y = ys[i] + lift;
    c.bubble(colX, y, it.mark, it.toX ?? it.x, it.toY ?? it.y);
    if (it.sheet) {
      // Cotes de la tôle : sous la bulle, sur deux lignes.
      c.text(colX, y - fs * 1.6, `${fmt1(to.widthMm)} × ${fmt1(to.heightMm)}`, { cls: 'sk-dim-text', size: fs * 0.6 });
      c.text(colX, y - fs * 2.3, `ép. ${fmt1(to.thicknessMm)}`, { cls: 'sk-dim-text', size: fs * 0.6 });
    } else {
      c.text(colX, y - fs * 1.65, it.text, { cls: 'sk-dim-text', size: fs * 0.8 });
    }
  });
}

// Traçage des barreaux (sous le cadre) ou des lisses (à gauche), comme pour le
// garde-corps : position du bord de chaque barreau depuis le nu du montant, ou
// du dessous de chaque lisse depuis le nu de la traverse basse. Même traçage
// dans chaque ouverture.
function tracing(c, g, yt, xt) {
  const b = g.bars;
  const o = g.frame.openings[0];
  const fs = c.fs;
  const step = b.gapMm + b.widthMm;
  const written = step > fs * 0.9; // sinon les chiffres se chevauchent : traits seuls
  const what = b.orientation === 'h' ? 'lisses' : 'barreaux';
  const lines = [
    `${b.count} ${what} · vide ${fmt1(b.gapMm)} · entraxe ${fmt1(step)}`,
    `traçage depuis le nu ${b.orientation === 'h' ? 'de la traverse basse' : 'du montant'}`,
  ];
  if (g.frame.openings.length > 1) lines.push('même traçage dans chaque ouverture');
  if (b.orientation === 'h') {
    c.line(xt, o.y, xt, o.y + o.h, 'sk-dim-soft', c.sw * 0.7);
    c.tick(xt, o.y, 'sk-dim-soft');
    for (const m of b.xsMm) {
      c.tick(xt, o.y + m, 'sk-dim-soft');
      if (written) c.text(xt - fs * 0.35, o.y + m - fs * 0.25, fmt1(m), { cls: 'sk-dim-text', anchor: 'end', size: fs * 0.7 });
    }
  } else {
    c.line(o.x, yt, o.x + o.w, yt, 'sk-dim-soft', c.sw * 0.7);
    c.tick(o.x, yt, 'sk-dim-soft');
    for (const m of b.xsMm) {
      c.tick(o.x + m, yt, 'sk-dim-soft');
      if (written) c.text(o.x + m + fs * 0.25, yt - fs * 0.3, fmt1(m), { cls: 'sk-dim-text', anchor: 'end', size: fs * 0.7, rotate: true });
    }
  }
  return lines;
}

/**
 * Vantail, ouvrant ou cadre seul à grande échelle : tout ce qu'il faut pour le fabriquer.
 * lf : { widthMm, heightMm, frame, bars, sheet, faceMm }
 */
function leafDetail(result, lf, opts) {
  // Premier tracé pour mesurer les petites cotes écrites à plat dans la chaîne,
  // second tracé avec « H = » juste après elles.
  const probe = leafDetailDraw(result, lf, opts, 0);
  const W = lf.widthMm;
  const need = Math.max(probe.flatRight, probe.rowRight) + probe.fs * 0.9 - (W + probe.fs * 3.9);
  return need > 0 ? leafDetailDraw(result, lf, opts, need).svg : probe.svg;
}

function leafDetailDraw(result, lf, { prefix = '', label }, dx) {
  const W = lf.widthMm;
  const H = lf.heightMm;
  const fs = fitFs({ w: Math.max(W, 500), h: Math.max(H, 500), mx: 6.5, my: 6.5 });
  const b = lf.bars && lf.bars.count > 0 ? lf.bars : null;
  const vBars = b && b.orientation !== 'h';
  const hBars = b && b.orientation === 'h';
  // Cadre étroit (semi-fixe, petit vantail) : bulles en colonne à gauche.
  const narrow = W < fs * 7.5;
  // Cadre très plat (traverse de 4 m sur 300) : bulles en ligne au-dessus.
  const flat = !narrow && H < fs * 7;
  const rowY = flat ? H + fs * 2.8 : null; // au-dessus des petites cotes empilées de la chaîne
  const colX = narrow ? (hBars ? -fs * 5.2 : -fs * 1.8) : null;
  const left = narrow ? -colX + fs * 2.1 : hBars ? fs * 4.2 : fs * 1.2;
  const notes = b ? (lf.frame.openings.length > 1 ? 3 : 2) : 0;
  const bottom = (vBars ? fs * 6.6 : b ? fs * 3.6 : fs * 3.2) + notes * fs * 0.9 + (narrow ? fs * 1.2 : 0);
  const c = canvas({ x0: -left, x1: W + fs * 5 + dx + (flat ? fs * 9 : 0), y0: -bottom, y1: H + fs * (flat ? 4 : 1.2), fs });
  c.outside = true;
  drawFrame(c, lf, 0, 0, W, H);
  frameChains(c, lf, 0, 0, W, H, W + fs * 1.4, -fs * 1.3);
  c.vdim(0, H, W + fs * 3.9 + dx, `H = ${fmt1(H)}`, { size: fs * 0.85, force: true });
  c.hdim(0, W, -fs * 2.6, `L = ${fmt1(W)}`, { size: fs * 0.85, force: true });
  frameBubbles(c, result, lf, W, H, prefix, colX, rowY);
  if (b) {
    const lines = tracing(c, lf, -fs * 3.6, -fs * 1.1);
    const y = vBars ? -fs * 7.2 : -fs * 4;
    // Notes réduites si la vue est étroite, pour rester dans le dessin.
    const room = W + fs * 4.6 + left - fs * 0.4;
    const size = Math.min(fs * 0.72, ...lines.map((t) => room / (t.length * 0.56)));
    lines.forEach((t, i) => c.text(-left + fs * 0.2, y - i * fs * 0.9, t, { cls: 'sk-gap', anchor: 'start', size }));
  }
  return { svg: c.svg(label), flatRight: c.flatRight, rowRight: c.rowRight ?? -Infinity, fs };
}

/** Vue d'ensemble d'un portillon ou d'un portail à deux vantaux, entre ses poteaux. */
function gateOverview(result) {
  const g = result.geometry;
  const pw = g.posts ? g.posts.widthMm : 0;
  const O = g.openingMm;
  const H = g.heightMm;
  const gg = g.groundGapMm;
  const top = gg + H;
  const L = g.leafWidthMm;
  const double = g.leaves === 2;
  const fs = fitFs({ w: Math.max(O + 2 * pw, 700), h: top, mx: 8.1, my: 4.6 });
  const c = canvas({ x0: -pw - fs * 3.3, x1: O + pw + fs * 5.6, y0: -fs * 3.2, y1: top + fs * 1.4, fs });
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

  // Hauteurs : garde au sol, vantail, dessus.
  const xc = O + pw + fs * 1.4;
  c.vdim(0, gg, xc, fmt1(gg), { size: fs * 0.85, ext: O + pw + fs * 0.15 });
  c.vdim(gg, top, xc, fmt1(H), { size: fs * 0.85, ext: O + pw + fs * 0.15 });
  c.vdim(0, top, O + pw + fs * 4.2, `hors tout ${fmt1(top)}`, { cls: 'sk-dim-aux', size: fs * 0.8, force: true });
  // Largeurs : passage, puis jeux et vantaux.
  c.hdim(0, O, -fs * 1.4, `passage ${fmt1(O)}`, { size: fs * 0.85, force: true });
  const yj = -fs * 2.6;
  // Vantail étroit : la largeur seule, sans le mot, pour ne pas toucher les jeux.
  const leafText = c.width(`vantail ${fmt1(L)}`, fs * 0.8) < L - fs * 1.5 ? `vantail ${fmt1(L)}` : fmt1(L);
  c.hdim(0, ox, yj, fmt1(g.hingeGapMm), { cls: 'sk-dim-aux', size: fs * 0.8 });
  if (double) {
    c.hdim(ox + L, ox2, yj, fmt1(g.centerGapMm), { cls: 'sk-dim-aux', size: fs * 0.8 });
    c.hdim(ox2 + L, O, yj, fmt1(g.hingeGapMm), { cls: 'sk-dim-aux', size: fs * 0.8 });
    c.text(ox + L / 2, yj + fs * 0.2, leafText, { cls: 'sk-aux-text', size: fs * 0.8 });
    c.text(ox2 + L / 2, yj + fs * 0.2, leafText, { cls: 'sk-aux-text', size: fs * 0.8 });
  } else {
    c.hdim(ox + L, O, yj, fmt1(g.latchGapMm), { cls: 'sk-dim-aux', size: fs * 0.8 });
    c.text(O / 2, yj + fs * 0.2, leafText, { cls: 'sk-aux-text', size: fs * 0.8 });
  }
  if (g.posts) {
    const p1 = findPart(result, 'P1');
    c.vdim(g.posts.plate.thicknessMm, g.posts.plate.thicknessMm + g.posts.lengthMm, -pw - fs * 1.1, `P1 ${fmt1(p1.lengthMm)}`, { size: fs * 0.8, force: true });
  }
  const pl = placer(c);
  if (g.posts) {
    c.bubble(-pw - fs * 2.2, -fs * 1.0, 'PL1', -pw / 2 - g.posts.plate.lengthMm / 2, g.posts.plate.thicknessMm / 2);
    pl.reserve(-pw - fs * 2.2, -fs * 1.0, 'PL1');
    pl.put(-pw / 2, top * 0.7, 'P1', -pw / 2, top * 0.7, { xMax: O });
  }
  pl.put(ox + w + fs * 1.4, gg + H * 0.15 + fs * 1.3, 'GO1', ox, gg + H * 0.15);
  pl.put(ox + L - w - fs * 1.4, gg + H * 0.55 + fs * 1.6, 'SE1', ox + L - w, gg + H * 0.55);
  if (double) pl.put(ox2 + w + fs * 1.6, gg + H * 0.12, 'VE1', ox2 + w * 0.5, gg * 0.5 + H * 0.12);
  const what = double ? `Portail 2 vantaux, passage ${fmt1(O)}, vantaux ${fmt1(L)} × ${fmt1(H)}` : `Portillon, passage ${fmt1(O)}, vantail ${fmt1(L)} × ${fmt1(H)}`;
  return c.svg(what);
}

/** Vue d'ensemble d'une porte : maçonnerie, dormant en cornière, un ou deux ouvrants. */
function doorOverview(result) {
  const g = result.geometry;
  const BW = g.bayWidthMm;
  const BH = g.bayHeightMm;
  const lay = g.layingGapMm;
  const a = g.dormant.faceMm;
  const dW = g.dormant.widthMm;
  const dH = g.dormant.heightMm;
  const LH = g.leafHeightMm;
  const double = g.leaves === 2;
  const fs = fitFs({ w: Math.max(BW, 700), h: BH, mx: 8.6, my: 8 });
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

  // Hauteurs : jeu bas, ouvrant, jusqu'au dormant, jeu de pose ; puis la baie.
  const xc = BW + fs * 2;
  const levels = [0, oy, oy + LH, dH, BH];
  for (let i = 0; i < levels.length - 1; i++) c.vdim(levels[i], levels[i + 1], xc, fmt1(levels[i + 1] - levels[i]), { size: fs * 0.85, ext: BW + fs * 1.35 });
  c.vdim(0, BH, BW + fs * 4.1, `baie ${fmt1(BH)}`, { size: fs * 0.8, force: true });
  // Largeurs : ouvrants, dormant, baie, jeu de pose.
  c.hdim(ox, ox + m.widthMm, -fs * 1.4, fmt1(m.widthMm), { cls: 'sk-dim-aux', size: fs * 0.85, force: true });
  if (double) c.hdim(s2.x, s2.x + s2.widthMm, -fs * 1.4, fmt1(s2.widthMm), { cls: 'sk-dim-aux', size: fs * 0.85, force: true });
  c.hdim(lay, lay + dW, -fs * 2.8, `dormant ${fmt1(dW)}`, { cls: 'sk-dim-aux', size: fs * 0.8, force: true });
  c.hdim(0, BW, -fs * 4.2, `baie ${fmt1(BW)}`, { size: fs * 0.8, force: true });
  c.hdim(0, lay, -fs * 5.3, `jeu de pose ${fmt1(lay)}`, { cls: 'sk-dim-aux', size: fs * 0.7 });
  c.vdim(0, dH, -fs * 1.8, `D1 ${fmt1(findPart(result, 'D1').lengthMm)}`, { size: fs * 0.8, force: true });

  c.bubble(lay + dW * 0.62, dH + fs * 1.3, 'D2', lay + dW * 0.62, dH - a / 2);
  c.text(lay + dW * 0.62 + fs * 1.1, dH + fs * 1.05, fmt1(findPart(result, 'D2').lengthMm), { cls: 'sk-dim-text', anchor: 'start', size: fs * 0.85 });
  const pl = placer(c);
  pl.reserve(lay + dW * 0.62, dH + fs * 1.3, 'D2', c.width(fmt1(findPart(result, 'D2').lengthMm), fs * 0.7) + fs * 0.4);
  pl.put(lay + a / 2, dH * 0.5, 'D1', lay + a / 2, dH * 0.5);
  pl.put(ox + w + fs * 1.4, oy + LH * hingeYs[0] + fs * 1.3, 'PA1', ox, oy + LH * hingeYs[0]);
  pl.put(ox + m.widthMm - w - fs * 1.4, lockY - fs * 1.9, 'SE1', ox + m.widthMm - w, lockY);
  if (double) {
    pl.put(ox + m.widthMm - fs * 1.2, oy + LH * 0.72, 'BT1', ox + m.widthMm + 5, oy + LH * 0.72);
    pl.put(s2.x + w + fs * 1.3, oy + LH - 130, 'VE1', s2.x + w * 0.5, oy + LH - 130);
  }
  const what = double
    ? `Porte 2 vantaux, baie ${fmt1(BW)} × ${fmt1(BH)}, ouvrants ${fmt1(m.widthMm)} et ${fmt1(s2.widthMm)} × ${fmt1(LH)}`
    : `Porte, baie ${fmt1(BW)} × ${fmt1(BH)}, ouvrant ${fmt1(m.widthMm)} × ${fmt1(LH)}`;
  return c.svg(what);
}

/**
 * Vues cotées d'un cadre, d'un portillon ou portail, d'une porte.
 * @param {object} result résultat d'un gabarit cadre, portillon ou porte
 * @returns {{ title: string|null, svg: string }[]} de la plus détaillée à la vue d'ensemble
 */
export function menuiserieViews(result) {
  const g = result.geometry;
  if (result.type === 'gate') {
    const lf = { widthMm: g.leafWidthMm, heightMm: g.heightMm, frame: g.frame, bars: g.bars, sheet: g.sheet, faceMm: g.faceMm };
    const two = g.leaves === 2;
    return [
      { title: two ? 'Vantail (les deux sont identiques)' : 'Vantail', svg: leafDetail(result, lf, { label: `Vantail ${fmt1(lf.widthMm)} × ${fmt1(lf.heightMm)}` }) },
      { title: "Vue d'ensemble", svg: gateOverview(result) },
    ];
  }
  if (result.type === 'door') {
    const [m, s2] = g.leavesGeo;
    const LH = g.leafHeightMm;
    const views = [{
      title: g.leaves === 1 ? 'Ouvrant' : g.equalLeaves ? 'Ouvrants (les deux sont identiques)' : 'Ouvrant principal',
      svg: leafDetail(result, { ...m, heightMm: LH }, { label: `Ouvrant ${fmt1(m.widthMm)} × ${fmt1(LH)}` }),
    }];
    if (g.leaves === 2 && !g.equalLeaves) {
      views.push({ title: 'Semi-fixe', svg: leafDetail(result, { ...s2, heightMm: LH }, { prefix: 'S', label: `Semi-fixe ${fmt1(s2.widthMm)} × ${fmt1(LH)}` }) });
    }
    views.push({ title: "Vue d'ensemble", svg: doorOverview(result) });
    return views;
  }
  return [{ title: null, svg: leafDetail(result, g, { label: `Cadre ${fmt1(g.widthMm)} × ${fmt1(g.heightMm)}, ${g.jointLabel}` }) }];
}

/** Toutes les vues à la suite (tests, ancienne entrée). */
export function menuiserieSketch(result) {
  return menuiserieViews(result).map((v) => v.svg).join('');
}
